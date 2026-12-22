const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/document.js');
require('../src/drafts.js');
const P = globalThis.PB;
const design = name => P.frame(name, 720, 536, 'iris');
const raw = name => JSON.stringify(design(name));
const key = 'panebloom.studio.document.v1';

function memory(value = null) {
  return {
    value, writes: 0,
    getItem(k) {
      assert.equal(k, key);
      if (this.blocked) throw new Error('Storage denied');
      return this.value;
    },
    setItem(k, next) {
      assert.equal(k, key);
      if (this.full) throw new Error('Quota exceeded');
      this.writes++;
      this.value = next;
    },
  };
}

// Control when each tab enters the critical section, without timing guesses.
function queue() {
  const pending = [];
  return {
    request(name, callback) {
      assert.equal(name, key);
      return new Promise(resolve => pending.push(() => resolve(callback())));
    },
    async grant() {
      if (!pending.length) await new Promise(resolve => setImmediate(resolve));
      assert.ok(pending.length, 'a tab requested the lock');
      pending.shift()();
    },
  };
}

test('a valid formatted draft keeps its original text until the first edit', async () => {
  const original = '\uFEFF' + JSON.stringify({...design('Old'), extra: 'preserve'}, null, 2);
  const disk = memory(original);
  const store = P.createDraftStore(() => disk, () => null);
  assert.deepEqual(store.initial, design('Old'));
  assert.deepEqual(await store.save(store.initial), {kind:'saved', raw:original});
  assert.equal(disk.writes, 0);
  assert.equal(disk.value, original);
});

test('missing, invalid, future and inaccessible drafts have different recovery paths', async () => {
  for (const value of ['', '{bad json', JSON.stringify({...design('New'), version:2})]) {
    const disk = memory(value);
    const store = P.createDraftStore(() => disk, () => null);
    assert.equal(store.initial, null);
    const snapshot = store.inspect(design('Local'));
    assert.deepEqual(snapshot, {kind:'unreadable', raw:value});
    assert.equal(store.restore(snapshot), null);
    assert.deepEqual(await store.save(design('Local')), snapshot);
    assert.equal(disk.writes, 0);
  }
  const disk = memory();
  const store = P.createDraftStore(() => disk, () => null);
  assert.equal(store.inspect(design('Local')).kind, 'pending');
  assert.equal((await store.save(design('Local'))).kind, 'saved');
  disk.blocked = true;
  assert.equal((await store.save(design('More edits'))).kind, 'blocked');
  assert.equal(disk.value, raw('Local'));
  const denied = P.createDraftStore(() => { throw new Error('Unavailable'); }, () => null);
  assert.equal(denied.inspect(design('Local')).kind, 'blocked');
});

test('external edits and deletions need an explicit decision', async () => {
  const disk = memory(raw('First'));
  const store = P.createDraftStore(() => disk, () => null);
  disk.value = raw('Second');
  const changed = await store.save(design('First'));
  assert.equal(changed.kind, 'changed');
  assert.deepEqual(store.restore(changed), design('Second'));
  assert.equal(disk.writes, 0);
  disk.value = null;
  const removed = await store.save(design('Third'));
  assert.deepEqual(removed, {kind:'changed', raw:null});
  assert.equal(disk.writes, 0);
  await store.save(design('Third'), removed);
  assert.equal(disk.value, raw('Third'));
});

test('a quota error preserves the stored copy and allows retry', async () => {
  const disk = memory(raw('First'));
  const store = P.createDraftStore(() => disk, () => null);
  disk.full = true;
  assert.equal((await store.save(design('New'))).kind, 'failed');
  assert.equal(disk.value, raw('First'));
  disk.full = false;
  assert.equal((await store.save(design('New'))).kind, 'saved');
  assert.equal(disk.value, raw('New'));
});

test('concurrent tabs reread the draft after acquiring the lock', async () => {
  const disk = memory(raw('First')), locks = queue();
  const a = P.createDraftStore(() => disk, () => locks);
  const b = P.createDraftStore(() => disk, () => locks);
  const edit = design('From A');
  const saveA = a.save(edit), saveB = b.save(design('From B'));
  edit.name = 'Not committed';
  assert.equal(disk.writes, 0);
  await locks.grant();
  await locks.grant();
  assert.equal((await saveA).kind, 'saved');
  assert.equal((await saveB).kind, 'changed');
  assert.equal(disk.value, raw('From A'));
  assert.equal(disk.writes, 1);
});

test('turning off autosave cancels pending writes without blocking future ones', async () => {
  const disk = memory(), locks = queue();
  const store = P.createDraftStore(() => disk, () => locks);
  const canceled = store.save(design('Previous'));
  store.cancel();
  const latest = store.save(design('Latest'));
  await locks.grant();
  await locks.grant();
  assert.equal(await canceled, null);
  assert.equal((await latest).kind, 'saved');
  assert.equal(disk.value, raw('Latest'));
  assert.equal(disk.writes, 1);
});

test('an old confirmation cannot replace a newer draft', async () => {
  const disk = memory('invalid'), locks = queue();
  const store = P.createDraftStore(() => disk, () => locks);
  const snapshot = store.inspect(design('New'));
  const save = store.save(design('New'), snapshot);
  disk.value = raw('Second tab');
  await locks.grant();
  assert.equal((await save).kind, 'stale');
  assert.equal(store.restore(snapshot), null);
  assert.equal(disk.writes, 0);
  assert.equal(disk.value, raw('Second tab'));
});

test('a renderer with an outdated storage cache cannot advance an old revision', async () => {
  let revision = 0, committed = raw('Initial');
  const counter = () => ({
    read: () => Promise.resolve(revision),
    async write(seen, previous, body, apply) {
      if (seen !== revision) return {kind:'changed'};
      if (committed !== previous) return {kind:'outdated'};
      const result = apply();
      if (result?.kind === 'saved') { revision++; committed = body; }
      return result;
    },
  });
  const first = memory(raw('Initial')), stale = memory(raw('Initial'));
  const a = P.createDraftStore(() => first, () => null, counter);
  const b = P.createDraftStore(() => stale, () => null, counter);
  const old = b.review(design('Before'));
  assert.equal((await a.save(design('From A'))).kind, 'saved');
  // The tabs have not received each other's storage events yet.
  assert.equal((await b.save(design('From B'))).kind, 'changed');
  assert.equal((await b.save(design('From B'), old)).kind, 'stale');
  assert.equal(stale.writes, 0);
  assert.equal(revision, 1);
  const seenAgain = b.review(design('From B'));
  assert.equal((await b.save(design('From B'), seenAgain)).kind, 'outdated');
  const c = P.createDraftStore(() => stale, () => null, counter);
  assert.equal((await c.save(design('From C'))).kind, 'outdated');
  assert.equal(stale.writes, 0);
  stale.value = first.value;
  const current = b.review(design('From B'));
  assert.equal((await b.save(design('From B'), current)).kind, 'saved');
  assert.equal(stale.value, raw('From B'));
  assert.equal(revision, 2);
});
