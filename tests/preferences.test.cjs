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
const rawDoc = page => page.evaluate(k => localStorage.getItem(k), docKey);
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
  const ctx = await browser.newContext({viewport: {width, height}});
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
