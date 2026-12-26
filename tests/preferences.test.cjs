// No real browser profiles or external network requests are used.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

const root = path.resolve(__dirname, '..');
const target = pathToFileURL(process.env.PANEBLOOM_ENTRY || path.join(root, 'dist', 'PaneBloom.html')).href;
const executablePath = process.env.PANEBLOOM_BROWSER;
const docKey = 'panebloom.studio.document.v1';
const rawDoc = async page => {
  await page.locator('#draft-options[aria-busy="true"]').waitFor({state:'detached'});
  return page.evaluate(k => localStorage.getItem(k), docKey);
};
const sleepFrame = page => page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res(true)))));
async function uiScale(page) {
  const raw = await page.locator('#app').evaluate(el => getComputedStyle(el).getPropertyValue('--ui-scale').trim());
  assert.ok(raw !== '', '--ui-scale should be defined on #app');
  return Number(raw);
}
async function launch(t) {
  assert(executablePath, 'Set PANEBLOOM_BROWSER to the Chrome for Testing or Chromium executable.');
  const browser = await chromium.launch({executablePath, headless: true, args: ['--disable-background-networking', '--disable-sync', '--no-first-run']});
  t.after(() => browser.close());
  return browser;
}
async function pageFor(t, browser, width = 1330, height = 810) {
  const ctx = await browser.newContext({viewport: {width, height}, acceptDownloads: true});
  const errors = [];
  await ctx.route(/^https?:/, route => { errors.push('network: ' + route.request().url()); return route.abort(); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 260)); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, []); });
  await page.goto(target);
  await page.waitForSelector('#scene .pb-panel');
  await sleepFrame(page);
  return page;
}
const openPrefs = async page => { await page.click('#settings'); await page.waitForSelector('dialog#preferences[open]'); await sleepFrame(page); };
async function readDownload(page, trigger) {
  const [file] = await Promise.all([page.waitForEvent('download'), trigger()]);
  const stream = await file.createReadStream();
  assert.ok(stream, 'download stream should be available');
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return {body: Buffer.concat(chunks).toString('utf8'), suggested: file.suggestedFilename()};
}

test('searchable preferences dialog and display scaling', {timeout: 60000}, async t => {
  const browser = await launch(t);
  await t.test('dialog navigation, search filtering, and Escape order', async t => {
    const page = await pageFor(t, browser);
    const before = await rawDoc(page);
    assert.ok(before, 'default Studio document should be stored');
    assert.equal(await page.locator('dialog#preferences').isVisible(), false);
    assert.equal(await page.locator('#zoom').isVisible(), true);
    await openPrefs(page);
    for (const sel of ['[data-category="appearance"]', '[data-category="general"]']) assert.equal(await page.locator(sel).isVisible(), true);
    await page.click('[data-category="about"]');
    await page.locator('#preferences').getByText(require('../package.json').version, {exact:true}).waitFor();
    await page.click('[data-category="general"]');
    assert.equal(await page.locator('#use-auto').isChecked(), true);
    const size = page.locator('#interface-size');
    assert.equal(await size.isVisible(), true);
    assert.deepEqual([await size.getAttribute('min'), await size.getAttribute('max')], ['75', '125']);
    assert.deepEqual([await page.locator('#start-zoom').inputValue(), await page.locator('#start-zoom option[value="fit"]').count()], ['native', 1]);
    await page.click('[data-category="appearance"]');
    const search = page.locator('#pref-search');
    await search.fill('Interface size');
    assert.equal(await size.isVisible(), true);
    assert.equal(await page.locator('#start-zoom').isVisible(), false);
    for (const [word,selector] of [['UI scale','#interface-size'],['autosave','#pref-autosave'],['WPF','#pref-format'],['Harbor','#pref-theme'],['mint','[data-chip=mint]']]) {
      await search.fill(word);
      assert.ok(await page.locator(selector).isVisible(),word+' should find '+selector);
    }
    await search.press('Escape');
    assert.equal(await search.inputValue(), '');
    assert.equal(await page.locator('dialog#preferences').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog#preferences').isVisible(), false);
    await openPrefs(page);
    await page.click('#close-preferences');
    assert.equal(await page.locator('dialog#preferences').isVisible(), false);
    assert.equal(await rawDoc(page), before);
  });
  await t.test('auto scale breakpoints, board cap, custom persistence, and reset', async t => {
    const page = await pageFor(t, browser, 1920, 1080);
    const before = await rawDoc(page);
    for (const [w, h, scale] of [[1599, 900, 1], [1600, 900, 0.9], [1920, 1080, 0.9], [2200, 1200, 0.85], [3840, 2160, 0.85]]) {
      await page.setViewportSize({width: w, height: h});
      await sleepFrame(page);
      assert.equal(await uiScale(page), scale, 'scale at ' + w + 'px');
      if (w === 1920 || w === 3840) {
        const box = await page.locator('#board').boundingBox();
        assert.ok(box && box.width <= 720.5, 'board width at ' + w + 'px');
        assert.equal(await page.locator('#zoom').isVisible(), true);
      }
    }
    await page.setViewportSize({width: 1920, height: 1080}); await sleepFrame(page);
    const native1920 = await page.locator('#board').boundingBox();
    await openPrefs(page); await page.click('[data-category="general"]');
    await page.locator('#use-auto').uncheck();
    await page.locator('#interface-size').fill('110');
    await page.locator('#start-zoom').selectOption('fit');
    await sleepFrame(page);
    assert.equal(await uiScale(page), 1.1);
    assert.equal(await rawDoc(page), before);
    await page.reload(); await page.waitForSelector('#scene .pb-panel'); await sleepFrame(page);
    assert.equal(await uiScale(page), 1.1);
    const fit1920 = await page.locator('#board').boundingBox();
    assert.ok(fit1920 && fit1920.width > native1920.width);
    await page.setViewportSize({width: 3840, height: 2160}); await sleepFrame(page);
    assert.equal(await uiScale(page), 1.1);
    await openPrefs(page); await page.click('[data-category="general"]');
    assert.deepEqual([await page.locator('#use-auto').isChecked(), await page.locator('#interface-size').inputValue(), await page.locator('#start-zoom').inputValue()], [false, '110', 'fit']);
    await page.click('#display-defaults'); await sleepFrame(page);
    assert.deepEqual([await page.locator('#use-auto').isChecked(), await page.locator('#start-zoom').inputValue(), await uiScale(page)], [true, 'native', 0.85]);
    await page.click('#close-preferences');
    assert.equal(await rawDoc(page), before);
  });
  await t.test('appearance, snap controls, nudging and output preference are connected',async t=>{
    const p=await pageFor(t,browser);
    await p.keyboard.press('Control+,');
    await p.click('[data-category="appearance"]');
    await p.selectOption('#pref-theme','harbor');
    await p.click('[data-chip="mint"]');
    await p.uncheck('#pref-dots');
    assert.ok(await p.locator('#pref-spacing').isDisabled());
    await p.click('[data-category="canvas"]');
    await p.uncheck('#pref-snap');
    assert.ok(await p.locator('#pref-tolerance').isDisabled());
    await p.uncheck('#pref-dimensions');
    await p.selectOption('#pref-jump','16');
    await p.click('[data-category="layers"]');
    await p.uncheck('#pref-autoGroup');
    await p.check('#pref-visibleActions');
    await p.click('[data-category="export"]');
    await p.selectOption('#pref-format','avalonia');
    await p.check('#pref-remember');
    await p.check('#pref-wrap');
    await p.click('#close-preferences');
    assert.equal(await p.getAttribute('html','data-theme'),'harbor');
    assert.equal(await p.locator('#workspace').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
    assert.equal(await p.getAttribute('#snap','aria-pressed'),'false');
    assert.ok(await p.locator('#measure').isHidden());
    await p.click('[data-add="text"]');
    const x=JSON.parse(await rawDoc(p)).nodes.at(-1);
    assert.equal(x.parent,'');
    await p.keyboard.press('Shift+ArrowRight');
    assert.equal(JSON.parse(await rawDoc(p)).nodes.at(-1).x,x.x+16);
    await p.click('#export');
    assert.equal(await p.getAttribute('[data-format="avalonia"]','aria-pressed'),'true');
    await p.click('[data-format="react"]');
    assert.equal(await p.locator('#source').evaluate(el=>getComputedStyle(el).whiteSpace),'pre-wrap');
    await p.keyboard.press('Escape');
    await p.reload();await p.click('#export');
    assert.equal(await p.getAttribute('[data-format="react"]','aria-pressed'),'true');
  });
  await t.test('confirmation prompts and local draft switch protect the saved file',async t=>{
    const p=await pageFor(t,browser);
    const before=await rawDoc(p);
    await openPrefs(p);
    await p.selectOption('#pref-start','light');
    await p.check('#pref-confirmReplace');
    await p.check('#pref-confirmDelete');
    await p.uncheck('#pref-autosave');
    await p.click('#close-preferences');
    await p.click('#remove');
    assert.equal(await p.textContent('#dialog-title'),'Delete panel?');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#scene [data-pb-id]').count(),6);
    await p.click('#file-button');
    await p.click('[data-do=blank]');
    assert.equal(await p.textContent('#dialog-title'),'Replace design?');
    await p.click('#proceed');
    assert.equal(await p.textContent('#project-title'),'Daylight');
    assert.equal(await rawDoc(p),before);
    await openPrefs(p);
    await p.click('#display-defaults');
    await p.click('#close-preferences');
    assert.equal(await p.textContent('#project-title'),'Daylight');
    assert.equal(await rawDoc(p),before,'Resetting editor preferences must never overwrite the last draft');
    await p.reload();
    assert.equal(await p.textContent('#project-title'),'Studio mixer');
  });
  await t.test('resetting settings does not overwrite an unreadable draft',async t=>{
    const p=await pageFor(t,browser);
    await p.evaluate(key=>localStorage.setItem(key,'not a valid design'),docKey);
    await p.reload();
    await openPrefs(p);
    await p.click('#display-defaults');
    assert.equal(await rawDoc(p),'not a valid design');
  });
  await t.test('editor and Settings share every palette without recoloring the design',async t=>{
    const p=await pageFor(t,browser);
    const before=await rawDoc(p);
    const art=()=>p.evaluate(()=>['.pb-panel','.pb-btn'].map(selector=>{
      const style=getComputedStyle(document.querySelector('#scene '+selector));
      return [style.backgroundColor,style.borderColor,style.color];
    }));
    const originalArt=await art();
    const settled=()=>p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
    async function check(theme,accent) {
      await settled();
      const actual=await p.evaluate(()=>{
        const bg=s=>getComputedStyle(document.querySelector(s)).backgroundColor;
        return {
          editor:bg('.top'), settings:bg('#preferences'), button:bg('#export'),
          selected:bg('.ps-rail [aria-current="page"]'), layer:bg('.layer.selected'),
          toggle:bg('#preferences input[type="checkbox"]:checked')
        };
      });
      assert.equal(actual.editor,theme);
      assert.equal(actual.settings,theme);
      assert.equal(actual.button,accent);
      assert.equal(actual.toggle,accent);
      assert.equal(actual.selected,actual.layer);
      assert.deepEqual(await art(),originalArt);
      return actual.selected;
    }
    const graphite='rgb(27, 28, 32)',iris='rgb(192, 173, 255)';
    await openPrefs(p);
    const initialSelection=await check(graphite,iris);
    await p.click('[data-category=appearance]');
    await p.focus('#pref-theme');
    await p.keyboard.press('Tab');
    const focused=await p.locator('.ps-swatches :focus-visible').evaluate(el=>{
      const css=getComputedStyle(el);
      return {chip:el.dataset.chip,background:css.backgroundColor,outline:css.outlineColor,style:css.outlineStyle};
    });
    assert.equal(focused.chip,'iris');
    assert.notEqual(focused.style,'none');
    assert.notEqual(focused.outline,focused.background);
    for(const [theme,tone] of Object.entries({graphite,harbor:'rgb(27, 41, 54)',ink:'rgb(14, 15, 18)'})) {
      await p.selectOption('#pref-theme',theme);
      for(const chip of ['iris','sky','gold','rose','mint']) {
        const swatch=p.locator('[data-chip="'+chip+'"]');
        await swatch.click();
        const accent=await swatch.evaluate(n=>getComputedStyle(n).backgroundColor);
        const selection=await check(tone,accent);
        if(chip!=='iris') assert.notEqual(selection,initialSelection);
      }
    }
    await p.reload();await openPrefs(p);
    await check('rgb(14, 15, 18)','rgb(123, 220, 202)');
    await p.click('#close-preferences');
    const hoverColor=async selector=>{
      await p.hover(selector);
      await settled();
      return p.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor);
    };
    const primary=await hoverColor('#export');
    await p.click('#export');
    assert.equal(await hoverColor('[data-do=download]'),primary);
    await p.keyboard.press('Escape');
    await openPrefs(p);
    await p.click('#display-defaults');
    await check(graphite,iris);
    assert.equal(await rawDoc(p),before);
  });
  await t.test('mobile 390 view keeps scale 1 and fits dialog without overflow', async t => {
    const page = await pageFor(t, browser, 390, 844);
    assert.equal(await uiScale(page), 1);
    await openPrefs(page);
    assert.equal(await page.locator('dialog#preferences').evaluate(n => n.scrollWidth <= n.clientWidth), true);
    await page.click('[data-category="general"]');
    for (const sel of ['#use-auto', '#interface-size', '#start-zoom']) assert.equal(await page.locator(sel).isVisible(), true);
    await page.click('#close-preferences');
    assert.equal(await page.locator('dialog#preferences').isVisible(), false);
  });
});

test('draft safety and locked panel deletion', {timeout: 60000}, async t => {
  const browser = await launch(t);
  const unsupported = JSON.stringify({
    format: 'panebloom', version: 2, name: 'Future draft',
    width: 720, height: 536, background: 'iris', nodes: []
  });
  for (const [label, raw] of [['malformed', 'not a valid design'], ['unsupported', unsupported]]) {
    await t.test(`${label} draft stays untouched across edits, settings, and Ctrl+S`, async t => {
      const p = await pageFor(t, browser);
      await p.evaluate(([key, value]) => localStorage.setItem(key, value), [docKey, raw]);
      await p.reload();
      await p.waitForSelector('#scene .pb-panel');
      await sleepFrame(p);
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on open`);
      assert.match(await p.textContent('#saved'), /paused|unreadable/i);
      await p.click('[data-pick="panel"]');
      await p.keyboard.press('ArrowRight');
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on nudge`);
      await p.click('#layers [data-lock="game"]');
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on lock`);
      await openPrefs(p);
      await p.click('#display-defaults');
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on settings reset`);
      await p.uncheck('#pref-autosave');
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on autosave off`);
      await p.check('#pref-autosave');
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on autosave on`);
      await p.click('#close-preferences');
      assert.match(await p.textContent('#saved'), /paused|unreadable/i);
      const saved = await readDownload(p, () => p.keyboard.press('Control+s'));
      assert.equal(await rawDoc(p), raw, `${label} draft preserved on Ctrl+S`);
      assert.match(saved.suggested, /\.panebloom\.json$/);
      const parsed = JSON.parse(saved.body);
      assert.equal(parsed.format, 'panebloom');
      assert.equal(parsed.version, 1);
      assert.equal(parsed.name, 'Studio mixer');
      assert.equal(parsed.nodes.find(n => n.id === 'panel').x, 167);
      assert.equal(parsed.nodes.find(n => n.id === 'game').locked, true);
    });
  }
  await t.test('editing after another tab saves a different draft does not overwrite it', async t => {
    const p = await pageFor(t, browser);
    const otherDoc = JSON.parse(await rawDoc(p));
    otherDoc.name = 'Second tab draft';
    otherDoc.nodes.find(n => n.id === 'title').text = 'Saved in tab B';
    const otherRaw = JSON.stringify(otherDoc);
    await p.evaluate(([key, value]) => localStorage.setItem(key, value), [docKey, otherRaw]);
    await p.click('[data-pick="panel"]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await rawDoc(p), otherRaw);
    assert.match(await p.textContent('#saved'), /paused|unreadable/i);
    const saved = await readDownload(p, () => p.keyboard.press('Control+s'));
    assert.match(saved.suggested, /\.panebloom\.json$/);
    const currentDoc = JSON.parse(saved.body);
    assert.equal(currentDoc.name, 'Studio mixer');
    assert.equal(currentDoc.nodes.find(n => n.id === 'panel').x, 167);
    assert.equal(await rawDoc(p), otherRaw);
  });
  await t.test('explicitly replacing an unreadable legacy draft persists the current design', async t => {
    const raw = 'not a valid design';
    const ctx = await browser.newContext();
    t.after(()=>ctx.close());
    await ctx.route(/^https?:/,route=>route.abort());
    const p = await ctx.newPage();
    p.setDefaultTimeout(4000);
    await p.addInitScript(([key, value]) => {
      if (location.protocol === 'file:' && localStorage.getItem(key) === null) localStorage.setItem(key,value);
    }, [docKey, raw]);
    await p.goto(target);
    await p.waitForSelector('#scene .pb-panel');
    await sleepFrame(p);
    await p.click('[data-pick="panel"]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await rawDoc(p), raw);
    await p.click('#draft-options');
    await p.click('#replace-draft');
    await p.click('#proceed');
    const replaced = JSON.parse(await rawDoc(p));
    assert.equal(replaced.format, 'panebloom');
    assert.equal(replaced.version, 1);
    assert.equal(replaced.nodes.find(n => n.id === 'panel').x, 167);
    await p.reload();
    await p.waitForSelector('#scene .pb-panel');
    assert.equal(JSON.parse(await rawDoc(p)).nodes.find(n => n.id === 'panel').x, 167);
  });
  await t.test('an out-of-sync preview cannot replace a newer browser revision', async t=>{
    const p=await pageFor(t,browser);
    const original=await rawDoc(p);
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    const latest=await rawDoc(p);
    assert.notEqual(latest,original);
    // Simulate an old storage cache alongside the newer committed revision.
    await p.evaluate(([k,v])=>localStorage.setItem(k,v),[docKey,original]);
    await p.reload();
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowDown');
    assert.equal(await rawDoc(p),original);
    assert.match(await p.textContent('#saved'),/paused/i);
    await p.click('#draft-options');
    assert.equal(await p.locator('#replace-draft').count(),0);
    const stored=await readDownload(p,()=>p.click('#save-stored'));
    assert.equal(stored.body,original);
    await p.keyboard.press('Escape');
    // Once the cache catches up, the new copy can be reviewed and opened.
    await p.evaluate(([k,v])=>localStorage.setItem(k,v),[docKey,latest]);
    await p.click('#draft-options');
    await p.click('#open-stored');
    await p.click('#proceed');
    assert.equal(await p.inputValue('#inspector [data-prop=x]'),'167');
    assert.equal(await rawDoc(p),latest);
  });

  await t.test('a save queued in another tab rechecks under the shared draft lock',async t=>{
    const first=await pageFor(t,browser);
    const second=await first.context().newPage();
    await second.goto(target);
    await second.waitForSelector('#scene .pb-panel');
    await rawDoc(second);
    // Hold both writes behind the same lock, then let them run in request order.
    await first.evaluate(key=>new Promise(resolve=>{
      navigator.locks.request(key,()=>new Promise(done=>{
        window.releaseDraft=done;
        resolve();
      }));
    }),docKey);
    try {
      await first.click('[data-pick=panel]');
      await first.keyboard.press('ArrowRight');
      await second.click('[data-pick=panel]');
      await second.keyboard.press('ArrowLeft');
      for(const p of [first,second]) assert.equal(await p.getAttribute('#draft-options','aria-busy'),'true');
    } finally {
      await first.evaluate(()=>window.releaseDraft());
    }
    const committed=JSON.parse(await rawDoc(first));
    assert.equal(committed.nodes[0].x,167);
    assert.deepEqual(JSON.parse(await rawDoc(second)),committed);
    assert.match(await second.textContent('#saved'),/paused/i);
    await second.click('#file-button');
    await second.click('#file-menu [data-do=drafts]');
    await second.click('#open-stored');
    assert.ok(await second.locator('.modal-actions [data-do=close]').evaluate(el=>el===document.activeElement));
    await second.click('#proceed');
    await second.waitForSelector('#dialog',{state:'hidden'});
    assert.equal(await second.inputValue('#inspector [data-prop=x]'),'167');
    assert.ok(await second.locator('#file-button').evaluate(el=>el===document.activeElement));
  });

  const warnsOnClose = p => p.evaluate(() => !dispatchEvent(new Event('beforeunload', {cancelable:true})));

  await t.test('closing a tab checks the live draft even before a storage event', async t => {
    const p = await pageFor(t, browser);
    await rawDoc(p);
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    const saved = await rawDoc(p);
    assert.equal(await warnsOnClose(p), false);
    await p.evaluate(k => localStorage.removeItem(k), docKey);
    assert.equal(await warnsOnClose(p), true);
    await p.evaluate(([k, raw]) => localStorage.setItem(k, raw), [docKey, saved]);
    assert.equal(await warnsOnClose(p), false);
  });

  await t.test('undo to a draft overwritten by a second tab still warns until downloaded', async t => {
    const first = await pageFor(t, browser);
    await rawDoc(first);
    await first.click('[data-pick=panel]');
    await first.keyboard.press('ArrowRight');
    const original = await rawDoc(first);
    const other = await first.context().newPage();
    await other.goto(target);
    await other.click('[data-pick=panel]');
    await other.keyboard.press('ArrowDown');
    const replacement = await rawDoc(other);
    assert.notEqual(original, replacement);
    assert.equal(await warnsOnClose(other), false);
    assert.equal(await warnsOnClose(first), true);
    await first.click('[data-pick=panel]');
    await first.keyboard.press('ArrowRight');
    await first.click('#undo');
    assert.equal(await rawDoc(first), replacement);
    assert.equal(await warnsOnClose(first), true);
    const saved = await readDownload(first, () => first.keyboard.press('Control+s'));
    assert.deepEqual(JSON.parse(saved.body), JSON.parse(original));
    assert.equal(await warnsOnClose(first), false);
  });

  await t.test('edits made while local drafts are off stay protected until saved', async t => {
    const p = await pageFor(t, browser);
    const original = await rawDoc(p);
    await openPrefs(p);
    await p.uncheck('#pref-autosave');
    await p.click('#close-preferences');
    assert.equal(await warnsOnClose(p), false);
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await rawDoc(p), original);
    assert.equal(await warnsOnClose(p), true);
    await p.click('#undo');
    assert.equal(await warnsOnClose(p), false);
  });

  await t.test('an opened design has a file copy until edited with drafts off', async t => {
    const p = await pageFor(t, browser);
    const original = await rawDoc(p);
    const imported = JSON.parse(original);
    imported.name = 'Imported layout';
    await openPrefs(p);
    await p.uncheck('#pref-autosave');
    await p.click('#close-preferences');
    await p.setInputFiles('#open-file', {
      name: 'layout.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imported))
    });
    await p.locator('#project-title', {hasText: 'Imported layout'}).waitFor();
    assert.equal(await warnsOnClose(p), false);
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await warnsOnClose(p), true);
    await p.click('#undo');
    assert.equal(await warnsOnClose(p), false);
    assert.equal(await rawDoc(p), original);
  });

  await t.test('identical edits saved by another tab do not need an exit warning', async t => {
    const p = await pageFor(t, browser);
    await rawDoc(p);
    const other = await p.context().newPage();
    await other.goto(target);
    await rawDoc(other);
    for (const tab of [other, p]) {
      await tab.click('[data-pick=panel]');
      await tab.keyboard.press('ArrowRight');
      await rawDoc(tab);
      assert.equal(await warnsOnClose(tab), false);
    }
    await p.keyboard.press('ArrowDown');
    await rawDoc(p);
    assert.equal(await warnsOnClose(p), true);
  });

  await t.test('a queued edit and immediate undo warn before navigating away',async t=>{
    const p=await pageFor(t,browser);
    const old=await rawDoc(p);
    await p.evaluate(key=>new Promise(resolve=>{
      navigator.locks.request(key,()=>new Promise(done=>{
        window.finishWrite=done;
        resolve();
      }));
    }),docKey);
    try {
      await p.click('[data-pick=panel]');
      await p.keyboard.press('ArrowRight');
      await p.click('#undo');
      assert.equal(await p.getAttribute('#draft-options','aria-busy'),'true');
      assert.equal(await p.evaluate(()=>!dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
    } finally {
      await p.evaluate(()=>window.finishWrite());
    }
    assert.equal(await rawDoc(p),old);
    assert.equal(await p.evaluate(()=>dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
  });

  await t.test('stored backup, stale confirmation and cross-tab autosave switch',async t=>{
    const p=await pageFor(t,browser);
    const original=await rawDoc(p);
    const other=await p.context().newPage();
    await other.goto(target);
    await other.waitForSelector('#scene .pb-panel');
    await rawDoc(other);
    await openPrefs(other);
    await other.uncheck('#pref-autosave');
    await p.getByText('Local draft off',{exact:true}).waitFor({state:'attached'});
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await rawDoc(p),original);
    await other.check('#pref-autosave');
    await other.click('#close-preferences');
    await other.click('[data-pick=panel]');
    await other.keyboard.press('ArrowDown');
    const remote=await rawDoc(other);
    await p.getByText('Autosave paused',{exact:true}).waitFor({state:'attached'});
    await p.click('#draft-options');
    assert.equal(await p.locator('.draft-preview[inert]').count(),2);
    const copy=await readDownload(p,()=>p.click('#save-stored'));
    assert.equal(copy.body,remote);
    await p.click('#replace-draft');
    await other.keyboard.press('ArrowDown');
    const newRemote=await rawDoc(other);
    assert.notEqual(remote,newRemote);
    await p.click('#proceed');
    await p.getByRole('alert').waitFor();
    assert.equal(await rawDoc(p),newRemote);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#dialog').isVisible(),false);
  });

  await t.test('an unreadable draft can be downloaded without running its contents',async t=>{
    const p=await pageFor(t,browser,320,640);
    await rawDoc(p);
    for (const raw of ['<img src="https://example.invalid/never">','partial \uD800 text']) {
      await p.evaluate(([k,v])=>localStorage.setItem(k,v),[docKey,raw]);
      await p.reload();
      await p.click('#file-button');
      await p.click('#file-menu [data-do=drafts]');
      assert.equal(await p.locator('#dialog img').count(),0);
      assert.ok(await p.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
      const copy=await readDownload(p,()=>p.click('#save-stored'));
      assert.equal(copy.suggested.endsWith('.json')?JSON.parse(copy.body):copy.body,raw);
      assert.equal(await rawDoc(p),raw);
    }
  });

  await t.test('when local storage is denied the current canvas can still be saved',async t=>{
    const p=await pageFor(t,browser);
    await p.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Disabled','SecurityError');}});
    });
    await p.reload();
    await p.getByText('Storage unavailable',{exact:true}).waitFor();
    await p.click('[data-pick="panel"]');
    await p.keyboard.press('ArrowRight');
    await p.click('#draft-options');
    assert.equal(await p.locator('#replace-draft').count(),0);
    const file=await readDownload(p,()=>p.click('#save-current'));
    assert.equal(JSON.parse(file.body).nodes[0].x,167);
  });

  await t.test('repair reconciles an older editor without overwriting its saved draft',async t=>{
    const p=await pageFor(t,browser);
    const legacy=JSON.parse(await rawDoc(p));
    legacy.name='Saved by a previous version';
    const raw=JSON.stringify(legacy);
    await p.evaluate(([k,v])=>localStorage.setItem(k,v),[docKey,raw]);
    await p.reload();
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowDown');
    assert.equal(await rawDoc(p),raw);
    await p.click('#draft-options');
    assert.equal(await p.locator('#open-stored, #replace-draft').count(),0);
    await p.click('#repair-draft');
    await p.click('#proceed');
    await p.getByRole('alert').waitFor();
    assert.equal(await rawDoc(p),raw,'repair must not write a design');
    await p.click('#open-stored');
    await p.click('#proceed');
    assert.equal((await rawDoc(p)),raw);
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    const edited=JSON.parse(await rawDoc(p));
    assert.equal(edited.name,legacy.name);
    assert.equal(edited.nodes[0].x,167);
    assert.equal(edited.nodes[0].y,70);
  });

  await t.test('a late revision failure preserves access to the previous and current designs',async t=>{
    const p=await pageFor(t,browser);
    const original=await rawDoc(p);
    await p.evaluate(k=>{
      const put=IDBObjectStore.prototype.put;
      const write=Storage.prototype.setItem;
      let tx;
      IDBObjectStore.prototype.put=function(...args){
        if (this.name==='revisions') tx=this.transaction;
        return put.apply(this,args);
      };
      Storage.prototype.setItem=function(key,value){
        write.call(this,key,value);
        if (key===k && tx) tx.abort();
      };
    },docKey);
    await p.click('[data-pick=panel]');
    await p.keyboard.press('ArrowRight');
    await p.getByText('Save not verified',{exact:true}).waitFor();
    assert.equal(await p.evaluate(()=>!dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
    await p.click('#draft-options');
    assert.equal(await p.locator('#open-stored, #replace-draft').count(),0);
    const before=await readDownload(p,()=>p.click('#save-stored'));
    const current=await readDownload(p,()=>p.click('#save-current'));
    assert.equal(before.body,original);
    assert.equal(JSON.parse(current.body).nodes[0].x,167);
    assert.equal(await p.evaluate(()=>dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
  });

  await t.test('deleting a panel with a locked child confirms at default preferences', async t => {
    const p = await pageFor(t, browser);
    await p.click('#layers [data-lock="game"]');
    assert.equal(JSON.parse(await rawDoc(p)).nodes.find(n => n.id === 'game').locked, true);
    await p.click('[data-pick="panel"]');
    await p.click('#remove');
    await p.waitForSelector('dialog#dialog[open]');
    assert.match(await p.textContent('dialog#dialog'), /\b1\b.*locked|locked.*\b1\b/i);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('dialog#dialog').isVisible(), false);
    assert.equal(await p.locator('#scene [data-pb-id]').count(), 6);
    const intact = JSON.parse(await rawDoc(p));
    assert.equal(intact.nodes.length, 6);
    assert.equal(intact.nodes.find(n => n.id === 'game').locked, true);
    await p.click('#remove');
    await p.waitForSelector('dialog#dialog[open]');
    await p.click('#proceed');
    assert.equal(await p.locator('#scene [data-pb-id]').count(), 0);
    assert.equal(JSON.parse(await rawDoc(p)).nodes.length, 0);
    await p.click('#undo');
    assert.equal(await p.locator('#scene [data-pb-id]').count(), 6);
    const restored = JSON.parse(await rawDoc(p));
    assert.equal(restored.nodes.length, 6);
    assert.equal(restored.nodes.find(n => n.id === 'game').locked, true);
    assert.match(await p.getAttribute('#layers [data-lock="game"]', 'aria-label'), /^Unlock /);
  });
});
