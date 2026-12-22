const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/document.js');
const PB = globalThis.PB;

const node = (type, id, props = {}) => PB.newNode(type, id, props);
const layout = doc => doc.nodes.map(n => `${n.id}:${n.parent}`);
const withMutated = fn => { const d = sampleDoc(); fn(d); return d; };

function sampleDoc() {
  const doc = PB.frame('Panel Doc', 720, 536, 'iris');
  doc.nodes.push(
    node('panel', 'p1', {x: 80, y: 60, w: 300, h: 220, name: 'Main panel'}),
    node('text', 't1', {parent: 'p1', x: 100, y: 84, text: 'Title'}),
    node('button', 'b1', {parent: 'p1', x: 100, y: 140, fill: '#a1b2c3'}),
    node('switch', 'sw1', {x: 420, y: 90, on: true})
  );
  return doc;
}

test('layer search preserves stacking order and keeps the panel for context', () => {
  const doc = sampleDoc();
  Object.assign(PB.find(doc, 't1'), {hidden: true, text: 'Órbita nova'});
  Object.assign(PB.find(doc, 'b1'), {locked: true, altText: 'Play again'});
  const before = PB.clone(doc);
  const list = query => PB.layerList(doc, query).map(({node, match}) => [node.id, match]);
  assert.deepEqual(list(' '), [['sw1', true], ['p1', true], ['b1', true], ['t1', true]]);
  assert.deepEqual(list('  NOVA   órbita text '), [['p1', false], ['t1', true]]);
  assert.deepEqual(list('again button'), [['p1', false], ['b1', true]]);
  assert.deepEqual(list('main panel'), [['p1', true]]);
  assert.deepEqual(list('again nova'), []);
  assert.deepEqual(list('.*'), []);
  assert.deepEqual(doc, before);
});

test('zoom bounds include visible outlying controls and respect inherited visibility', () => {
  const doc = sampleDoc();
  Object.assign(PB.find(doc, 't1'), {x: 12, y: 300, locked: true});
  Object.assign(PB.find(doc, 'b1'), {x: 430, hidden: true});
  const before = PB.clone(doc);
  assert.deepEqual(PB.selectionBounds(doc, 'p1'), {x: 12, y: 60, w: 368, h: 278});
  assert.deepEqual(PB.selectionBounds(doc, 't1'), {x: 12, y: 300, w: 208, h: 38});
  assert.equal(PB.selectionBounds(doc, 'b1'), null);
  assert.equal(PB.selectionBounds(doc, ''), null);
  assert.equal(PB.selectionBounds(doc, 'missing'), null);
  assert.deepEqual(doc, before);
  PB.find(doc, 'p1').hidden = true;
  assert.equal(PB.selectionBounds(doc, 'p1'), null);
  assert.equal(PB.selectionBounds(doc, 't1'), null);
});

test('small controls fit type without replacing the requested size', () => {
  for (const type of ['slider','switch','text','button','input']) {
    const [w,h] = PB.mins[type];
    const n = node(type, 'example', {w,h,icon: type==='input'?'none':'mic',size: 40});
    const original = PB.clone(n);
    const fit = PB.controlMetrics(n);
    assert.ok(fit.size>=10 && fit.size<40);
    assert.deepEqual(n, original);
    n.w=360;
    n.h=110;
    assert.equal(PB.controlMetrics(n).size, 40);
  }
});

test('icon-only layers keep their size without reserving room for a missing label', () => {
  const icon = node('text','audio',{text:'',icon:'mic',size:24,w:40,h:60});
  assert.equal(PB.controlMetrics(icon).size,24);
  assert.equal(PB.controlMetrics(icon).iconSpace,40);
  icon.text='Microphone';
  assert.ok(PB.controlMetrics(icon).size<24);
});

test('button sizing covers the active label and the layer-name fallback', () => {
  const n = node('button','act',{w:80,h:48,size:32,text:'Go',altText:'OK'});
  assert.equal(PB.controlMetrics(n).size,32);
  for (const label of ['🎛 Monitor','✅ Ready','⚠️ Warning','❤️ Love']) {
    n.altText=label;
    assert.equal(PB.controlMetrics(n).size,25);
  }
  n.altText=n.text='';
  n.name='🎛 Monitor';
  assert.equal(PB.controlMetrics(n).size,25);
});

test('valid round trip strips BOM, normalizes hex, and drops unknown fields', () => {
  const raw = sampleDoc();
  raw.extra = {nested: true};
  raw.nodes[1].injected = 'nope';
  const parsed = PB.parse('\uFEFF' + JSON.stringify(raw));
  assert.equal('extra' in parsed, false);
  assert.equal('injected' in PB.find(parsed, 't1'), false);
  assert.equal(PB.find(parsed, 'b1').fill, '#A1B2C3');
  assert.deepEqual(parsed, PB.validate(PB.clone(parsed)));
  assert.deepEqual(layout(parsed), ['p1:', 't1:p1', 'b1:p1', 'sw1:']);
});

test('validate rejects bad headers, JSON, IDs, booleans, and parent links', () => {
  assert.throws(() => PB.parse('{not-json'));
  const badHeaders = [{version: 2}, {format: 'other'}, {background: 'sunset'}];
  for (const h of badHeaders) assert.throws(() => PB.validate({...sampleDoc(), ...h}));
  for (const id of ['', '1abc', 'a-b', 'a'.repeat(41), 'p1']) {
    assert.throws(() => PB.validate(withMutated(d => { d.nodes[3].id = id; })));
  }
  for (const [k, v] of [['on', 'true'], ['on', 1], ['hidden', 0], ['locked', null]]) {
    assert.throws(() => PB.validate(withMutated(d => { d.nodes[3][k] = v; })));
  }
  const badParents = [
    d => d.nodes.push(node('panel', 'p2', {parent: 'p1'})),
    d => { d.nodes[3].parent = 'missing'; },
    d => { d.nodes = [d.nodes[0], d.nodes[3], d.nodes[1]]; },
    d => { d.nodes[1].parent = 'sw1'; }
  ];
  for (const fn of badParents) assert.throws(() => PB.validate(withMutated(fn)));
});

test('validate rejects color escapes, bad text, and over-limit data', () => {
  for (const [k, v] of [['fill', '#FFFFFF;color:red'], ['color', 'url(#x)'], ['borderColor', '#fff'], ['fill', 0xffffff]]) {
    assert.throws(() => PB.validate(withMutated(d => { d.nodes[2][k] = v; })));
  }
  for (const [k, v] of [['name', '   '], ['name', 'x'.repeat(65)], ['text', 'a\nb'], ['altText', 'x'.repeat(257)], ['text', 'bad\ud800']]) {
    assert.throws(() => PB.validate(withMutated(d => { d.nodes[1][k] = v; })));
  }
  assert.throws(() => PB.parse(' '.repeat(PB.limits.maxFile + 1)));
  assert.throws(() => PB.parse(JSON.stringify({...sampleDoc(), note:'é'.repeat(270000)})), /512 KB/);
  const tooMany = PB.frame('Full');
  for (let i = 0; i <= PB.limits.maxNodes; i++) tooMany.nodes.push(node('text', `n${i}`));
  assert.throws(() => PB.validate(tooMany));
  assert.throws(() => PB.validate({...PB.frame('Small'), width: 239}));
  assert.throws(() => PB.validate({...PB.frame('Huge'), height: 2401}));
  for (const fn of [
    n => { n.x = 720 - n.w + 1; }, n => { n.w = PB.mins.button[0] - 1; },
    n => { n.blur = 49; }, n => { n.border = 5; }, n => { n.opacity = 101; },
    n => { n.radius = 241; }, n => { n.size = 9; }, n => { n.value = -1; }
  ]) assert.throws(() => PB.validate(withMutated(d => fn(PB.find(d, 'b1')))));
});

test('insert keeps new panels visible and skips hidden or locked panels', () => {
  const doc = sampleDoc();
  const p2 = PB.insert(doc, 'panel', 500, 300);
  assert.equal(doc.nodes.at(-1).id, p2);
  const inside = PB.insert(doc, 'text', 120, 120);
  assert.equal(PB.find(doc, inside).parent, 'p1');
  assert.equal(doc.nodes.indexOf(PB.find(doc, inside)), doc.nodes.indexOf(PB.find(doc, 'b1')) + 1);
  for (const flag of ['hidden', 'locked']) {
    const d = withMutated(x => { PB.find(x, 'p1')[flag] = true; });
    const added = PB.insert(d, 'button', 120, 120);
    assert.deepEqual([PB.find(d, added).parent, d.nodes.at(-1).id], ['', added]);
  }
  assert.doesNotThrow(() => PB.validate(doc));
});

test('reorder and regroup preserve contiguous child order', () => {
  const doc = sampleDoc();
  doc.nodes.push(node('panel', 'p2', {x: 420, y: 200, w: 200, h: 160}), node('text', 't2', {parent: 'p2', x: 436, y: 220}));
  const initial = layout(doc);
  PB.reorder(doc, 'p1', 0);
  PB.regroup(doc, 't1', null);
  assert.deepEqual(layout(doc), initial);
  PB.reorder(doc, 'p1', 1);
  assert.deepEqual(layout(doc), ['sw1:', 'p1:', 't1:p1', 'b1:p1', 'p2:', 't2:p2']);
  PB.reorder(doc, 'p1', 1);
  PB.reorder(doc, 't1', 1);
  PB.reorder(doc, 'sw1', -1);
  PB.reorder(doc, 't1', 1);
  assert.deepEqual(layout(doc), ['sw1:', 'p2:', 't2:p2', 'p1:', 'b1:p1', 't1:p1']);
  PB.regroup(doc, 'sw1', 'p2');
  PB.regroup(doc, 'b1', '');
  PB.regroup(doc, 'p1', 'p2');
  PB.regroup(doc, 't1', 'b1');
  PB.regroup(doc, 't1', 'missing');
  assert.deepEqual(layout(doc), ['p2:', 't2:p2', 'sw1:p2', 'p1:', 't1:p1', 'b1:']);
  assert.doesNotThrow(() => PB.validate(doc));
});

test('duplicate clones groups, enforces cap, and remove drops descendants', () => {
  const doc = withMutated(d => { PB.find(d, 'p1').name = 'A'.repeat(64); });
  const copyId = PB.duplicate(doc, 'p1');
  const copy = PB.find(doc, copyId);
  const copyGroup = PB.group(doc, copyId);
  assert.ok(copy.name.endsWith(' copy') && copy.name.length <= 64);
  assert.deepEqual([copy.x, copy.y, copyGroup.length, doc.nodes.indexOf(copy)], [98, 78, 3, 3]);
  assert.ok(copyGroup.slice(1).every(n => n.parent === copyId));
  const childCopy = PB.duplicate(doc, 't1');
  assert.equal(PB.find(doc, childCopy).parent, 'p1');
  PB.remove(doc, childCopy);
  PB.remove(doc, 'p1');
  assert.deepEqual(layout(doc).slice(0, 3), [`${copyId}:`, `${copyGroup[1].id}:${copyId}`, `${copyGroup[2].id}:${copyId}`]);
  assert.doesNotThrow(() => PB.validate(doc));
  const full = PB.frame('Cap');
  for (let i = 0; i < PB.limits.maxNodes; i++) full.nodes.push(node('text', `c${i}`));
  assert.throws(() => PB.duplicate(full, 'c0'));
});

test('hidden and locked flags propagate and exportable omits hidden panels', () => {
  const doc = withMutated(d => { Object.assign(PB.find(d, 'p1'), {hidden: true, locked: true}); });
  assert.deepEqual([PB.isHidden(doc, PB.find(doc, 't1')), PB.isLocked(doc, PB.find(doc, 'b1')), PB.isHidden(doc, PB.find(doc, 'sw1'))], [true, true, false]);
  assert.deepEqual(layout(PB.exportable(doc)), ['sw1:']);
  assert.equal(doc.nodes.length, 4);
  assert.throws(() => PB.exportable({...doc, version: 9}));
});

test('move clamps groups with unclipped children and resize clamps bounds', () => {
  const doc = PB.frame('Clamp', 720, 536);
  doc.nodes.push(
    node('panel', 'p1', {x: 100, y: 100, w: 200, h: 150}),
    node('text', 'cL', {parent: 'p1', x: 20, y: 60, w: 100, h: 40}),
    node('button', 'cR', {parent: 'p1', x: 260, y: 240, w: 120, h: 60})
  );
  PB.move(doc, 'p1', -500, -500);
  assert.deepEqual([PB.find(doc, 'p1').x, PB.find(doc, 'p1').y, PB.find(doc, 'cL').x, PB.find(doc, 'cL').y], [80, 40, 0, 0]);
  PB.move(doc, 'p1', 999, 999);
  assert.deepEqual([PB.find(doc, 'p1').x, PB.find(doc, 'p1').y, PB.find(doc, 'cR').x, PB.find(doc, 'cR').y], [440, 336, 600, 476]);
  const btn = PB.find(doc, 'cR');
  const [right, bottom] = [btn.x + btn.w, btn.y + btn.h];
  PB.resize(doc, btn, 'nw', 999, 999);
  assert.deepEqual([btn.w, btn.h, btn.x + btn.w, btn.y + btn.h], [...PB.mins.button, right, bottom]);
  PB.resize(doc, btn, 'se', 999, 999);
  assert.deepEqual([btn.x + btn.w, btn.y + btn.h], [720, 536]);
  const beforeChild = PB.clone(PB.find(doc, 'cL'));
  PB.resize(doc, PB.find(doc, 'p1'), 'se', -120, -80);
  assert.deepEqual(PB.find(doc, 'cL'), beforeChild);
  PB.positionFrame(doc, 100, 100);
  assert.deepEqual([doc.width, doc.height], [240, 240]);
  assert.doesNotThrow(() => PB.validate(doc));
});

test('resizing the artboard keeps group insets while they fit and avoids pixel drift', () => {
  const d=sampleDoc();
  PB.move(d,'p1',0,0);
  PB.positionFrame(d,500,440);
  assert.deepEqual([PB.find(d,'t1').x,PB.find(d,'t1').y],[20,24]);
  const before=PB.clone(d);
  PB.positionFrame(d,501,441);
  PB.positionFrame(d,500,440);
  assert.deepEqual(d,before);
});

test('duplicate preserves valid Unicode around the layer name limit', () => {
  for (const count of [54,58]) {
    const d=sampleDoc();
    PB.find(d,'p1').name='x'.repeat(count)+'🍟tail';
    const copy=PB.find(d,PB.duplicate(d,'p1'));
    assert.ok(copy.name.endsWith(' copy'));
    assert.doesNotThrow(()=>PB.validate(d));
  }
});

test('History handles undo, redo, no-op skip, redo invalidation, and cap', () => {
  const h = new PB.History(sampleDoc());
  assert.deepEqual([h.undo(), h.redo(), h.record(PB.clone(h.doc))], [false, false, false]);
  const b1 = PB.clone(h.doc);
  PB.find(h.doc, 'sw1').on = false;
  assert.equal(h.record(b1), true);
  assert.deepEqual([h.undo(), PB.find(h.doc, 'sw1').on, h.record(PB.clone(h.doc))], [true, true, false]);
  assert.deepEqual([h.redo(), h.undo()], [true, true]);
  const b2 = PB.clone(h.doc);
  PB.find(h.doc, 't1').text = 'Changed';
  assert.deepEqual([h.record(b2), h.redo()], [true, false]);
  assert.deepEqual([h.undo(), PB.find(h.doc, 't1').text, h.redo(), PB.find(h.doc, 't1').text], [true, 'Title', true, 'Changed']);
  for (let i = 0; i < 85; i++) {
    const prev = PB.clone(h.doc);
    PB.find(h.doc, 't1').text = `Edit ${i}`;
    h.record(prev);
  }
  let undos = 0;
  while (h.undo()) undos++;
  assert.equal(undos, 80);
});

test('alignLayer aligns top-level and nested layers on all six edges with repeat stability', () => {
  const doc = PB.frame('Align', 721, 537);
  doc.nodes.push(
    node('panel', 'p1', {x: 80, y: 60, w: 301, h: 221}),
    node('text', 't1', {parent: 'p1', x: 112, y: 97, w: 100, h: 38}),
    node('switch', 'sw1', {x: 413, y: 91, w: 200, h: 40})
  );
  const topCases = [
    ['left', 0, 91],
    ['center', 261, 91],
    ['right', 521, 91],
    ['top', 521, 0],
    ['middle', 521, 249],
    ['bottom', 521, 497]
  ];
  for (const [edge, ex, ey] of topCases) {
    PB.alignLayer(doc, 'sw1', edge);
    assert.deepEqual([PB.find(doc, 'sw1').x, PB.find(doc, 'sw1').y], [ex, ey], `top-level ${edge}`);
    PB.alignLayer(doc, 'sw1', edge);
    assert.deepEqual([PB.find(doc, 'sw1').x, PB.find(doc, 'sw1').y], [ex, ey], `top-level repeat ${edge}`);
  }
  const nestedCases = [
    ['left', 80, 97],
    ['center', 181, 97],
    ['right', 281, 97],
    ['top', 281, 60],
    ['middle', 281, 152],
    ['bottom', 281, 243]
  ];
  for (const [edge, ex, ey] of nestedCases) {
    PB.alignLayer(doc, 't1', edge);
    assert.deepEqual([PB.find(doc, 't1').x, PB.find(doc, 't1').y], [ex, ey], `nested ${edge}`);
    PB.alignLayer(doc, 't1', edge);
    assert.deepEqual([PB.find(doc, 't1').x, PB.find(doc, 't1').y], [ex, ey], `nested repeat ${edge}`);
  }
  assert.doesNotThrow(() => PB.validate(doc));
});

test('alignLayer rounds odd centers consistently and keeps panel groups clamped with offsets', () => {
  const doc = PB.frame('Group Align', 720, 536);
  doc.nodes.push(
    node('panel', 'p1', {x: 100, y: 100, w: 200, h: 150}),
    node('text', 'cL', {parent: 'p1', x: 20, y: 60, w: 100, h: 40}),
    node('button', 'cR', {parent: 'p1', x: 260, y: 240, w: 120, h: 60}),
    node('button', 'odd', {x: 10, y: 12, w: 101, h: 41})
  );
  // Odd center/middle: (720-101)/2 = 309.5 -> 310, (536-41)/2 = 247.5 -> 248.
  PB.alignLayer(doc, 'odd', 'center');
  assert.deepEqual([PB.find(doc, 'odd').x, PB.find(doc, 'odd').y], [310, 12]);
  PB.alignLayer(doc, 'odd', 'middle');
  assert.deepEqual([PB.find(doc, 'odd').x, PB.find(doc, 'odd').y], [310, 248]);
  PB.alignLayer(doc, 'odd', 'center');
  PB.alignLayer(doc, 'odd', 'middle');
  assert.deepEqual([PB.find(doc, 'odd').x, PB.find(doc, 'odd').y], [310, 248]);

  const offset = id => {
    const p = PB.find(doc, 'p1'), c = PB.find(doc, id);
    return [c.x - p.x, c.y - p.y];
  };
  const offL = offset('cL'), offR = offset('cR');
  for (const [edge, px, py, cLx, cLy, cRx, cRy] of [
    ['left', 80, 100, 0, 60, 240, 240],
    ['right', 440, 100, 360, 60, 600, 240],
    ['top', 440, 40, 360, 0, 600, 180],
    ['bottom', 440, 336, 360, 296, 600, 476],
    ['center', 260, 336, 180, 296, 420, 476],
    ['middle', 260, 193, 180, 153, 420, 333]
  ]) {
    PB.alignLayer(doc, 'p1', edge);
    assert.deepEqual(
      [PB.find(doc, 'p1').x, PB.find(doc, 'p1').y, PB.find(doc, 'cL').x, PB.find(doc, 'cL').y, PB.find(doc, 'cR').x, PB.find(doc, 'cR').y],
      [px, py, cLx, cLy, cRx, cRy],
      `group ${edge}`
    );
    assert.deepEqual([offset('cL'), offset('cR')], [offL, offR], `offsets ${edge}`);
    const after = PB.clone(doc);
    PB.alignLayer(doc, 'p1', edge);
    assert.deepEqual(doc, after, `group repeat ${edge}`);
  }
  assert.doesNotThrow(() => PB.validate(doc));
});

test('alignLayer ignores unknown ids, unknown edges, and direct or inherited locked/hidden layers', () => {
  const doc = sampleDoc();
  const initial = PB.clone(doc);
  for (const id of ['missing', '', null, undefined]) PB.alignLayer(doc, id, 'left');
  for (const edge of ['start', 'CENTER', 'toString', '', undefined]) PB.alignLayer(doc, 'sw1', edge);
  assert.deepEqual(doc, initial);

  for (const flag of ['locked', 'hidden']) {
    const direct = withMutated(d => { PB.find(d, 'sw1')[flag] = true; });
    const directBefore = PB.clone(direct);
    PB.alignLayer(direct, 'sw1', 'left');
    assert.deepEqual(direct, directBefore, `direct ${flag}`);

    const inherited = withMutated(d => { PB.find(d, 'p1')[flag] = true; });
    const inheritedBefore = PB.clone(inherited);
    PB.alignLayer(inherited, 'p1', 'left');
    PB.alignLayer(inherited, 't1', 'right');
    PB.alignLayer(inherited, 'b1', 'bottom');
    assert.deepEqual(inherited, inheritedBefore, `inherited ${flag}`);
  }
});

const styleRoles = {
  panel:  ['fill','opacity','radius','blur','border','borderColor','borderOpacity','shadow','lens'],
  text:   ['color','size','weight','align'],
  button: ['fill','opacity','radius','blur','border','borderColor','borderOpacity','shadow','color','size','weight','align'],
  input:  ['fill','opacity','radius','blur','border','borderColor','borderOpacity','shadow','color','size','weight','align'],
  slider: ['color','size','weight','fill','opacity'],
  switch: ['color','size','weight','fill','opacity']
};
const surfaceSet = new Set(['panel','button','input']);
const trackSet = new Set(['slider','switch']);
const typoSet = new Set(['text','button','input','slider','switch']);
const alignSet = new Set(['text','button','input']);

function expectedSharedFields(srcType, dstType) {
  const fields = new Set();
  if (surfaceSet.has(srcType) && surfaceSet.has(dstType)) {
    for (const k of ['fill','opacity','radius','blur','border','borderColor','borderOpacity','shadow']) fields.add(k);
  }
  if (srcType === 'panel' && dstType === 'panel') fields.add('lens');
  if (typoSet.has(srcType) && typoSet.has(dstType)) {
    for (const k of ['color','size','weight']) fields.add(k);
  }
  if (alignSet.has(srcType) && alignSet.has(dstType)) fields.add('align');
  if (trackSet.has(srcType) && trackSet.has(dstType)) {
    for (const k of ['fill','opacity']) fields.add(k);
  }
  return [...fields];
}

function styledNode(type, id, variant) {
  const src = variant === 'src';
  return node(type, id, {
    name: src ? 'Source Name' : 'Target Name',
    x: src ? 12 : 48,
    y: src ? 16 : 64,
    w: src ? 200 : 220,
    h: src ? 80 : 96,
    text: src ? 'Src label' : 'Dst label',
    altText: src ? 'Src alt' : 'Dst alt',
    icon: src ? 'mic' : 'star',
    motion: src ? 'glow' : 'press',
    on: src,
    value: src ? 22 : 77,
    fill: src ? '#112233' : '#445566',
    opacity: src ? 35 : 85,
    radius: src ? 18 : 6,
    blur: src ? 14 : 4,
    border: src ? 3 : 1,
    borderColor: src ? '#aabbcc' : '#DDEEFF',
    borderOpacity: src ? 25 : 75,
    shadow: src ? 60 : 12,
    lens: src ? 55 : 15,
    color: src ? '#123456' : '#FEDCBA',
    size: src ? 30 : 14,
    weight: src ? 700 : 400,
    align: src ? 'right' : 'left'
  });
}

test('copyStyle returns frozen normalized snapshots with exact fields and rejects invalid inputs', () => {
  for (const type of PB.types) {
    const n = styledNode(type, 'n1', 'src');
    n.extra = 'ignore';
    const snap = PB.copyStyle(n);
    assert.ok(snap && Object.isFrozen(snap), type);
    assert.deepEqual(Object.keys(snap).sort(), ['type', ...styleRoles[type]].sort(), type);
    assert.equal(snap.type, type);
    if ('fill' in snap) assert.equal(snap.fill, '#112233');
    if ('borderColor' in snap) assert.equal(snap.borderColor, '#AABBCC');
    if ('color' in snap) assert.equal(snap.color, '#123456');
    assert.throws(() => { 'use strict'; snap.type = 'panel'; }, TypeError);
    assert.throws(() => { 'use strict'; snap.extra = 1; }, TypeError);
  }
  for (const bad of [null, undefined, 'panel', 42, {}, {type: 'constructor'}, {type: 'toString'}, {type: '__proto__'}, {type: 'unknown'}]) {
    assert.equal(PB.copyStyle(bad), null);
  }
  const badFields = [
    ['panel', {fill: '#fff'}], ['panel', {borderColor: 'red'}], ['panel', {opacity: 101}],
    ['panel', {radius: -1}], ['panel', {blur: 49}], ['panel', {border: 5}],
    ['panel', {borderOpacity: 1.5}], ['panel', {shadow: NaN}], ['panel', {lens: 101}],
    ['text', {color: '#12345G'}], ['text', {size: 9}], ['text', {size: 81}],
    ['text', {weight: 450}], ['text', {align: 'justify'}],
    ['slider', {fill: undefined}], ['switch', {opacity: '50'}]
  ];
  for (const [type, patch] of badFields) {
    assert.equal(PB.copyStyle(node(type, 'bad', patch)), null, `${type} ${JSON.stringify(patch)}`);
  }
});

test('style role matrix transfers only shared roles, keeps surface and track separate, and preserves non-style fields', () => {
  for (const srcType of PB.types) {
    const snap = PB.copyStyle(styledNode(srcType, 'src', 'src'));
    for (const dstType of PB.types) {
      const doc = PB.frame('Matrix', 720, 536);
      const target = styledNode(dstType, 'dst', 'dst');
      doc.nodes.push(target);
      const before = PB.clone(target);
      const shared = expectedSharedFields(srcType, dstType);
      const expectCan = shared.length > 0;
      const label = `${srcType}->${dstType}`;
      assert.equal(PB.canPasteStyle(doc, 'dst', snap), expectCan, `can ${label}`);
      assert.equal(PB.pasteStyle(doc, 'dst', snap), expectCan, `paste ${label}`);
      const expected = PB.clone(before);
      for (const field of shared) expected[field] = snap[field];
      assert.deepEqual(target, expected, `fields ${label}`);
      assert.equal(PB.pasteStyle(doc, 'dst', snap), false, `repeat ${label}`);
      assert.doesNotThrow(() => PB.validate(doc), `validate ${label}`);
    }
  }
});

test('canPasteStyle and pasteStyle reject forged, missing, invalid-kind, hidden, and locked targets', () => {
  const doc = sampleDoc();
  const panelSnap = PB.copyStyle(styledNode('panel', 'sp', 'src'));
  const buttonSnap = PB.copyStyle(styledNode('button', 'sb', 'src'));
  const forged = PB.clone(buttonSnap);
  const spread = {...buttonSnap};
  const initial = PB.clone(doc);

  for (const badSnap of [null, undefined, 'button', 0, {}, forged, spread, {type: 'constructor'}, {type: 'toString'}]) {
    assert.equal(PB.canPasteStyle(doc, 'b1', badSnap), false);
    assert.equal(PB.pasteStyle(doc, 'b1', badSnap), false);
  }
  for (const badId of ['missing', '', null, undefined, 'constructor']) {
    assert.equal(PB.canPasteStyle(doc, badId, buttonSnap), false);
    assert.equal(PB.pasteStyle(doc, badId, buttonSnap), false);
  }
  assert.equal(PB.canPasteStyle(null, 'b1', buttonSnap), false);
  assert.equal(PB.pasteStyle(null, 'b1', buttonSnap), false);
  assert.equal(PB.canPasteStyle(doc, 'sw1', panelSnap), false);
  assert.equal(PB.pasteStyle(doc, 'sw1', panelSnap), false);
  assert.deepEqual(doc, initial);

  const badTargetDoc = sampleDoc();
  PB.find(badTargetDoc, 'b1').type = 'constructor';
  const badTargetBefore = PB.clone(badTargetDoc);
  assert.equal(PB.canPasteStyle(badTargetDoc, 'b1', buttonSnap), false);
  assert.equal(PB.pasteStyle(badTargetDoc, 'b1', buttonSnap), false);
  assert.deepEqual(badTargetDoc, badTargetBefore);

  for (const flag of ['locked', 'hidden']) {
    const direct = withMutated(d => { PB.find(d, 'b1')[flag] = true; });
    const directBefore = PB.clone(direct);
    assert.equal(PB.canPasteStyle(direct, 'b1', buttonSnap), false, `direct ${flag}`);
    assert.equal(PB.pasteStyle(direct, 'b1', buttonSnap), false, `direct paste ${flag}`);
    assert.deepEqual(direct, directBefore);

    const inherited = withMutated(d => { PB.find(d, 'p1')[flag] = true; });
    const inheritedBefore = PB.clone(inherited);
    assert.equal(PB.canPasteStyle(inherited, 'b1', buttonSnap), false, `inherited ${flag}`);
    assert.equal(PB.pasteStyle(inherited, 'b1', buttonSnap), false, `inherited paste ${flag}`);
    assert.deepEqual(inherited, inheritedBefore);

    // Copying from a hidden or locked source still succeeds.
    const srcSnap = PB.copyStyle(PB.find(inherited, 'b1'));
    assert.ok(srcSnap);
    assert.equal(PB.canPasteStyle(inherited, 'sw1', srcSnap), true);
  }
});
