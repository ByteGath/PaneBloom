// No real browser profiles or external network requests are used.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');
const esbuild = require('esbuild-wasm');

const root = path.resolve(__dirname,'..');
const tmp = path.join(root,'.local','verify');
const target = pathToFileURL(process.env.PANEBLOOM_ENTRY || path.join(root,'dist','PaneBloom.html')).href;
const executablePath = process.env.PANEBLOOM_BROWSER;
const fresh = async page => {
  await page.locator('#draft-options[aria-busy="true"]').waitFor({state:'detached'});
  return page.evaluate(()=>JSON.parse(localStorage.getItem('panebloom.studio.document.v1')));
};
const get = async (page,id) => (await fresh(page)).nodes.find(n=>n.id===id);
const layer = id=>'#scene [data-pb-id="'+id+'"]';
const prop = key=>'#inspector [data-prop="'+key+'"]';
const sleepFrame = page=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true)))));
async function launch(t) {
  assert(executablePath,'Set PANEBLOOM_BROWSER to the Chrome for Testing or Chromium executable.');
  const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run']});
  t.after(()=>browser.close());
  await fs.mkdir(tmp,{recursive:true});
  return browser;
}
async function pageFor(t,browser,width=1330,height=810) {
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true});
  const errors=[];
  await ctx.route(/^https?:/,route=>{errors.push('network: '+route.request().url());return route.abort()});
  const page=await ctx.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260))});
  t.after(async()=>{await ctx.close();assert.deepEqual(errors,[])});
  await page.goto(target);
  await page.waitForSelector('#scene .pb-panel');
  await sleepFrame(page);
  return page;
}
async function drag(page,x,y,dx,dy) {
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:8});
  await page.mouse.up();await sleepFrame(page);
}
async function fill(page,locator,text) {
  const field=page.locator(locator);
  await field.fill(String(text));await field.blur();
}
async function download(page,selector,name) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  const dest=path.join(tmp,name);
  await file.saveAs(dest);
  const body=await fs.readFile(dest,'utf8');
  assert.ok(body.length>200);
  return {body,suggested:file.suggestedFilename(),dest};
}

test('portable editor and independent exports', {timeout:120000}, async t=>{
  const browser=await launch(t);
  await t.test('keyboard edits, geometry, move group, resize, lock, history, visibility',async t=>{
    const page=await pageFor(t,browser);
    assert.equal((await fresh(page)).nodes.length,6);
    await page.click('#snap');
    const rect=await page.locator(layer('panel')).boundingBox();
    const x=rect.x+12,y=rect.y+12;
    await drag(page,x,y,rect.width/388*30,rect.height/396*22);
    assert.equal((await get(page,'panel')).x,196);
    assert.equal((await get(page,'game')).x,226);
    await page.keyboard.press('Control+z');
    assert.equal((await get(page,'panel')).x,166);
    await page.click('#redo');
    assert.equal((await get(page,'mic')).y,252);
    const grip=await page.locator('[data-edge="se"]').boundingBox();
    await drag(page,grip.x+4,grip.y+4,31,33);
    assert.ok((await get(page,'panel')).w>410);
    await page.click('[data-pick="game"]');
    await page.keyboard.press('Shift+ArrowLeft');
    assert.equal((await get(page,'game')).x,216);
    await fill(page,prop('w'),207);
    assert.equal((await get(page,'game')).w,207);
    await page.click('#layers [data-lock="panel"]');
    assert.equal(await page.locator('#duplicate').isDisabled(),true);
    await page.click('#layers [data-lock="panel"]');
    await page.click('[data-hide="panel"]');
    assert.equal(await page.locator('#scene .pb-control').count(),0);
    await page.click('[data-hide="panel"]');
    await page.click('#duplicate');
    assert.equal((await fresh(page)).nodes.length,7);
    await page.keyboard.press('Delete');
    assert.equal((await fresh(page)).nodes.length,6);
    await page.click('#undo');
    await page.reload();await page.waitForSelector('#scene .pb-panel');
    assert.equal((await fresh(page)).nodes.length,7);
  });
  await t.test('insert, drag, group, reorder, change materials and restore',async t=>{
    const page=await pageFor(t,browser);
    await page.click('[data-material="frost"]');
    assert.equal((await get(page,'panel')).fill,'#F1F0FF');
    await page.click('[data-bg="ember"]');
    await fill(page,'[data-prop=fill][data-hex]','32cc88');
    assert.equal((await get(page,'panel')).fill,'#32CC88');
    await fill(page,prop('blur')+'[type=number]',31);
    assert.equal((await get(page,'panel')).blur,31);
    const item=await page.locator('[data-add="text"]').boundingBox();
    const art=await page.locator('#board').boundingBox();
    await drag(page,item.x+15,item.y+14,art.x+art.width/2-item.x-15,art.y+art.height/2-item.y-14);
    assert.equal((await get(page,'n1')).parent,'panel');
    await page.click('#back');
    assert.equal((await fresh(page)).nodes.at(-2).id,'n1');
    await page.selectOption(prop('parent'),'');
    assert.equal((await get(page,'n1')).parent,'');
    await page.click('[data-add="input"]');
    assert.equal((await get(page,'n2')).type,'input');
    await page.click('#brand');
    await page.click('[data-sample="blank"]');
    assert.equal((await fresh(page)).nodes.length,0);
    await page.click('#undo');
    assert.equal((await fresh(page)).nodes.length,8);
    await page.click('#frame-name');
    await fill(page,prop('width'),840);
    assert.equal((await fresh(page)).width,840);
    await page.click('[data-do="zoom-in"]');
    assert.ok((await page.locator('#board').boundingBox()).width>art.width);
    await page.click('[data-do="fit"]');
    await page.click('#pan');
    const start=await page.locator('#board').boundingBox();
    await drag(page,start.x+45,start.y+32,21,-14);
    assert.equal(Math.round((await page.locator('#board').boundingBox()).x-start.x),21);
  });
  await t.test('hidden children cannot expose siblings and selection stays accurate', async t=>{
    const page=await pageFor(t,browser);
    await page.click('[data-hide="game"]');
    await page.click('[data-pick="game"]');
    assert.equal(await page.getAttribute('#layers .selected','data-row'),'game');
    assert.ok(await page.isHidden('#selection'));
    await page.click('[data-hide="panel"]');
    assert.ok(await page.isDisabled('[data-hide="game"]'));
    await page.click('[data-pick=""]');
    assert.equal(await page.getAttribute('#layers .selected','data-row'),'');
    assert.ok(await page.isDisabled('#remove'));
    await page.click('[data-hide="panel"]');
    assert.equal(await page.locator(layer('game')).count(),0);
    assert.equal(await page.locator(layer('mic')).count(),1);
    await page.click('[data-lock="panel"]');
    assert.ok(await page.isDisabled('[data-lock="mic"]'));
  });
  await t.test('sandbox preview interactions reset, and malformed files leave draft untouched',async t=>{
    const page=await pageFor(t,browser);
    await page.click('#preview');
    const track=page.locator(layer('game')+' input');
    await track.press('End');
    assert.equal(await page.textContent(layer('game')+' output'),'100%');
    await page.click(layer('record'));
    assert.equal(await page.getAttribute(layer('record'),'aria-pressed'),'true');
    await page.click(layer('monitor'));
    assert.equal(await page.getAttribute(layer('monitor'),'aria-checked'),'false');
    await page.click('[data-do="reset"]');
    assert.equal(await track.inputValue(),'76');
    await page.click('#design');
    const old=await fresh(page);
    const hostile=structuredClone(old);
    hostile.nodes[1].fill='url(https://example.invalid/t)';
    await page.setInputFiles('#open-file',{name:'oops.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(hostile))});
    await page.waitForSelector('#toast');
    assert.deepEqual(await fresh(page),old);
    await page.click('#brand');
    await page.click('[data-sample="focus"]');
    await page.click('#preview');
    await page.fill(layer('topic')+' input','Private preview');
    await page.click('#design');await page.click('#preview');
    assert.equal(await page.inputValue(layer('topic')+' input'),'');
  });
  await t.test('save, reopen, export HTML/React/XAML and run the rendered web controls', async t=>{
    const page=await pageFor(t,browser);
    await page.click('[data-pick="title"]');
    const literal='Mix <b> & {1} </script>';
    await fill(page,prop('text'),literal);
    await page.click('[data-place="right"]');
    await page.click('[data-place="top"]');
    const saved=await download(page,'.actions [data-do=save]','roundtrip.json');
    assert.match(saved.suggested,/\.panebloom\.json$/);
    await page.click('#file-button');await page.click('[data-do=blank]');
    await page.setInputFiles('#open-file',saved.dest);
    await page.waitForSelector(layer('title'));
    assert.deepEqual(await fresh(page),JSON.parse(saved.body));
    await page.click('#export');
    const docs={};
    for (const [kind,extension] of Object.entries({html:'html',react:'jsx',wpf:'xaml',avalonia:'axaml'})) {
      await page.click('[data-format='+kind+']');
      const f=await download(page,'[data-do=download]','export.'+extension);
      assert.ok(f.suggested.endsWith('.'+extension));
      assert.equal(await page.locator('#source').textContent(),f.body);
      if(kind==='wpf'||kind==='avalonia') {
        assert.match(f.body,/<Slider /);
        assert.ok(f.body.includes('Canvas.Left="226" Canvas.Top="70" Width="328" Height="38"'));
      }
      docs[kind]=f;
    }
    const entry=`import React from 'react';
      import {createRoot} from 'react-dom/client';
      import View from './export.jsx';
      createRoot(document.getElementById('root')).render(<View onValueChange={(id,value)=>{ window.last=[id,value] }} />);`;
    await esbuild.build({stdin:{contents:entry,resolveDir:tmp,loader:'jsx'},outfile:path.join(tmp,'app.js'),bundle:true,
      platform:'browser',define:{'process.env.NODE_ENV':'"production"'}});
    await fs.writeFile(path.join(tmp,'react.html'),'<div id="root" style="max-width:720px"></div><script src="app.js"></script>');
    for(const key of ['html','react']) {
      await page.goto(pathToFileURL(key==='html'?docs.html.dest:path.join(tmp,'react.html')).href);
      await page.waitForSelector('.pb-scene .pb-btn');
      await page.waitForSelector('.pb-panel canvas[data-drawn]');
      const board=await page.locator('.pb-scene').boundingBox();
      const title=await page.locator('[data-pb-id="title"]').boundingBox();
      assert.equal(Math.round((title.x-board.x)*720/board.width),226);
      assert.equal(Math.round((title.y-board.y)*536/board.height),70);
      const hasLens=await page.locator('.pb-panel canvas').first().evaluate(canvas=>{
        const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        return pixels.some((v,i)=>i%4===3 && v>0);
      });
      assert.ok(hasLens,key+' has an actual painted edge');
      assert.equal(await page.locator('.pb-text .pb-ink').textContent(),literal);
      assert.equal(await page.locator('.pb-control').count(),6);
      if (key==='html') await page.evaluate(()=>document.addEventListener('panebloom:change',e=>window.last=[e.detail.id,e.detail.value]));
      await page.click('.pb-btn');
      assert.deepEqual(await page.evaluate(()=>window.last),['record',true]);
      assert.equal(await page.locator('.pb-on').isVisible(),true);
      await page.click('.pb-switch');
      assert.deepEqual(await page.evaluate(()=>window.last),['monitor',false]);
      await page.locator('.pb-slider input').first().press('Home');
      assert.equal(await page.locator('.pb-value').first().textContent(),'0%');
      assert.deepEqual(await page.evaluate(()=>window.last),['game',0]);
    }
  });
  await t.test('compact layout opens both side panels and export at phone width',async t=>{
    const page=await pageFor(t,browser,390,844);
    await page.click('[data-do="left"]');
    await page.click('[data-pick="record"]');
    await page.click('[data-do="right"]');
    const alignment=page.locator('#inspector .placement');
    assert.ok(await alignment.evaluate(el=>el.scrollWidth<=el.clientWidth));
    await alignment.locator('[data-place=left]').click();
    assert.equal((await get(page,'record')).x,166);
    await fill(page,prop('text'),'Capture');
    assert.equal((await get(page,'record')).text,'Capture');
    await page.click('#shade',{position:{x:15,y:250}});
    await page.click('#export');
    assert.equal(await page.locator('#dialog').evaluate(n=>n.scrollWidth<=n.clientWidth),true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dialog').isVisible(),false);
  });
  await t.test('changing parent immediately updates the placement controls',async t=>{
    const page=await pageFor(t,browser);
    const parent=page.locator(prop('parent'));
    const right=page.locator('[data-place="right"]');
    await page.click('[data-pick="title"]');
    await parent.focus();
    await parent.selectOption('');
    assert.equal(await right.getAttribute('aria-label'),'Align right within artboard');
    assert.ok(await parent.evaluate(el=>el===document.activeElement));
    await right.click();
    assert.equal((await get(page,'title')).x,392);
    await parent.selectOption('panel');
    assert.equal(await right.getAttribute('aria-label'),'Align right within panel');
    await right.focus();
    await page.keyboard.press('Enter');
    assert.ok(await right.evaluate(el=>el===document.activeElement));
    assert.equal((await get(page,'title')).x,226);
    await page.click('[data-hide="panel"]');
    assert.equal(await right.count(),0);
    await parent.selectOption('');
    assert.equal(await right.getAttribute('title'),'Align right within artboard');
    assert.equal(await page.locator(layer('title')).isVisible(),true);
  });

  await t.test('layer placement aligns panel groups and children without drift',async t=>{
    const page=await pageFor(t,browser);
    const place=edge=>'#inspector [data-place="'+edge+'"]';
    await page.click('[data-pick="panel"]');
    for (const edge of ['left','center','right','top','middle','bottom']) {
      assert.equal(await page.locator(place(edge)).isEnabled(),true);
    }
    await page.click(place('left'));
    assert.equal((await get(page,'panel')).x,0);
    assert.equal((await get(page,'panel')).y,70);
    assert.equal((await get(page,'game')).x,30);
    assert.equal((await get(page,'title')).x,30);
    await page.click(place('left'));
    assert.equal((await get(page,'panel')).x,0);
    assert.equal((await get(page,'game')).x,30);
    await page.click('#undo');
    assert.equal((await get(page,'panel')).x,166);
    assert.equal((await get(page,'game')).x,196);
    await page.click('#redo');
    assert.equal((await get(page,'panel')).x,0);
    assert.equal((await get(page,'game')).x,30);

    await page.click('[data-pick="title"]');
    await fill(page,prop('w'),207);
    assert.equal((await get(page,'title')).w,207);
    await page.click(place('center'));
    assert.equal((await get(page,'title')).x,91);
    assert.equal((await get(page,'title')).align,'left');
    await page.click(place('center'));
    assert.equal((await get(page,'title')).x,91);
    await page.click('#undo');
    assert.equal((await get(page,'title')).x,30);
    await page.click('#redo');
    assert.equal((await get(page,'title')).x,91);

    await page.click(place('bottom'));
    assert.equal((await get(page,'title')).y,428);
    await page.click(place('bottom'));
    assert.equal((await get(page,'title')).y,428);
    await page.click(place('right'));
    assert.equal((await get(page,'title')).x,181);
    await page.click(place('middle'));
    assert.equal((await get(page,'title')).y,249);
    await page.click(place('top'));
    assert.equal((await get(page,'title')).y,70);
    assert.equal((await get(page,'panel')).x,0);
    assert.equal((await get(page,'panel')).y,70);

    await page.click('[data-align="right"]');
    assert.equal((await get(page,'title')).align,'right');
    assert.equal((await get(page,'title')).x,181);
    assert.equal((await get(page,'title')).y,70);

    const saved=await download(page,'.actions [data-do=save]','placed.json');
    const savedDoc=JSON.parse(saved.body);
    assert.deepEqual(
      savedDoc.nodes.filter(n=>n.id==='panel'||n.id==='title').map(({id,x,y,align})=>({id,x,y,align})),
      [{id:'panel',x:0,y:70,align:'left'},{id:'title',x:181,y:70,align:'right'}]
    );

    await page.click('[data-hide="title"]');
    assert.equal(await page.locator('#inspector [data-place]:enabled').count(),0);
    await page.click('[data-hide="title"]');
    await page.click('#layers [data-lock="title"]');
    assert.equal(await page.locator('#inspector [data-place]:enabled').count(),0);
    await page.click('#layers [data-lock="title"]');
    await page.click('[data-hide="panel"]');
    assert.equal(await page.locator('#inspector [data-place]:enabled').count(),0);
    await page.click('[data-hide="panel"]');
    await page.click('#layers [data-lock="panel"]');
    assert.equal(await page.locator('#inspector [data-place]:enabled').count(),0);
    await page.click('#layers [data-lock="panel"]');
    assert.equal(await page.locator('#inspector [data-place]:enabled').count(),6);
  });

  await t.test('copy and paste style transfers shared roles only and stays in memory',async t=>{
    const page=await pageFor(t,browser);
    const expectOnly=(actual,before,patch)=>assert.deepEqual(actual,{...before,...patch});
    await page.evaluate(()=>{
      window.__clipCalls=0;
      const unexpected=()=>{window.__clipCalls++;throw new Error('Unexpected clipboard access');};
      Object.defineProperty(navigator,'clipboard',{value:{
        read:unexpected,readText:unexpected,write:unexpected,writeText:unexpected
      }});
      document.execCommand=unexpected;
    });
    assert.equal(await page.locator('#copy-style').isEnabled(),true);
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    const storageKeys=await page.evaluate(()=>Object.keys(localStorage).sort());

    // Slider -> switch via shortcut paste, verifying snapshot isolation and undo/redo.
    await page.click('[data-pick="game"]');
    await fill(page,'[data-prop="fill"][data-hex]','12ab34');
    await fill(page,prop('opacity')+'[type=number]',64);
    await fill(page,'[data-prop="color"][data-hex]','f1e2d3');
    await fill(page,prop('size'),20);
    await page.selectOption(prop('weight'),'700');
    const rawAfterEdit=await fresh(page);
    await page.click('#copy-style');
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),storageKeys);
    assert.deepEqual(await fresh(page),rawAfterEdit);
    await fill(page,'[data-prop="fill"][data-hex]','aa2211');
    await fill(page,prop('size'),12);
    await page.click('[data-pick="record"]');
    // A slider and button share typography but their surface colors mean different things.
    const swatch=()=>page.locator('#paste-style').evaluate(el=>el.style.getPropertyValue('--sample'));
    assert.equal(await swatch(),'#F1E2D3');
    await page.click('[data-pick="monitor"]');
    assert.equal(await swatch(),'#12AB34');
    const monitorBefore=await get(page,'monitor');
    const sliderPatch={fill:'#12AB34',opacity:64,color:'#F1E2D3',size:20,weight:700};
    await page.keyboard.press('Control+Alt+v');
    expectOnly(await get(page,'monitor'),monitorBefore,sliderPatch);
    await page.click('#undo');
    assert.deepEqual(await get(page,'monitor'),monitorBefore);
    await page.click('#redo');
    expectOnly(await get(page,'monitor'),monitorBefore,sliderPatch);
    await page.click('#preview');
    await page.click(layer('monitor'));
    assert.equal(await page.getAttribute(layer('monitor'),'aria-checked'),'false');
    await page.click('#design');

    // Text -> button via click paste, preserving button surface and behavior.
    await page.click('[data-pick="title"]');
    await fill(page,'[data-prop="color"][data-hex]','223344');
    await fill(page,prop('size'),30);
    await page.selectOption(prop('weight'),'700');
    await page.click('[data-align="right"]');
    await page.click('#copy-style');
    await page.click('[data-pick="record"]');
    const recordBefore=await get(page,'record');
    assert.equal(await page.locator('#paste-style').evaluate(el=>el.style.getPropertyValue('--sample')),'#223344');
    await page.click('#paste-style');
    expectOnly(await get(page,'record'),recordBefore,{color:'#223344',size:30,weight:700,align:'right'});
    await page.click('#preview');
    await page.click(layer('record'));
    assert.equal(await page.getAttribute(layer('record'),'aria-pressed'),'true');
    assert.equal(await page.locator(layer('record')+' .pb-on').isVisible(),true);
    assert.equal(await page.textContent(layer('record')+' .pb-on'),'Stop recording');
    await page.click('#design');

    // Panel -> text is unsupported; panel -> button/input copies surface only (not lens).
    await page.click('[data-pick="panel"]');
    await fill(page,'[data-prop="borderColor"][data-hex]','aabbcc');
    await page.keyboard.press('Control+Alt+c');
    await page.click('[data-pick="title"]');
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    const titleBefore=await get(page,'title');
    await page.keyboard.press('Control+Alt+v');
    assert.deepEqual(await get(page,'title'),titleBefore);
    const panelSurface={fill:'#252343',opacity:43,radius:28,blur:23,border:1,borderColor:'#AABBCC',borderOpacity:38,shadow:52};
    await page.click('[data-pick="record"]');
    assert.equal(await page.locator('#paste-style').isEnabled(),true);
    const recordSurfBefore=await get(page,'record');
    await page.click('#paste-style');
    expectOnly(await get(page,'record'),recordSurfBefore,panelSurface);
    await page.click('[data-add="input"]');
    const inputBefore=await get(page,'n1');
    await page.keyboard.press('Control+Alt+v');
    expectOnly(await get(page,'n1'),inputBefore,panelSurface);

    assert.equal(await page.evaluate(()=>window.__clipCalls),0);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),storageKeys);
    await page.reload();await page.waitForSelector('#scene .pb-panel');await sleepFrame(page);
    await page.click('[data-pick="monitor"]');
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    const monitorReloaded=await get(page,'monitor');
    await page.keyboard.press('Control+Alt+v');
    assert.deepEqual(await get(page,'monitor'),monitorReloaded);
  });

  await t.test('paste style is disabled for locked and hidden targets',async t=>{
    const page=await pageFor(t,browser);
    await page.click('#copy-style');
    await page.click('[data-pick="record"]');
    const before=await get(page,'record');
    assert.equal(await page.locator('#paste-style').isEnabled(),true);

    await page.click('#layers [data-lock="record"]');
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    await page.keyboard.press('Control+Alt+v');
    assert.deepEqual(await get(page,'record'),{...before,locked:true});
    await page.click('#layers [data-lock="record"]');

    await page.click('[data-hide="record"]');
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    await page.keyboard.press('Control+Alt+v');
    assert.deepEqual(await get(page,'record'),{...before,hidden:true});
    await page.click('[data-hide="record"]');

    await page.click('#layers [data-lock="panel"]');
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    await page.keyboard.press('Control+Alt+v');
    assert.deepEqual(await get(page,'record'),before);
    await page.click('#layers [data-lock="panel"]');

    await page.click('[data-hide="panel"]');
    assert.equal(await page.locator('#paste-style').isDisabled(),true);
    await page.keyboard.press('Control+Alt+v');
    assert.deepEqual(await get(page,'record'),before);
    await page.click('[data-hide="panel"]');

    assert.equal(await page.locator('#paste-style').isEnabled(),true);
    await page.click('#layers [data-lock="panel"]');
    const unlock=page.locator('#inspector [data-lock="panel"]');
    await unlock.focus();
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('#inspector [data-lock="record"]').evaluate(el=>el.matches(':focus')));
  });

  await t.test('corners radius max updates on resize and controls keep keyboard focus',async t=>{
    const page=await pageFor(t,browser);
    const radiusRange=prop('radius')+'[type=range]';
    const radiusNum=prop('radius')+'[type=number]';
    const expectRadiusMax=async max=>{
      assert.equal(await page.getAttribute(radiusRange,'max'),String(max));
      assert.equal(await page.getAttribute(radiusNum,'max'),String(max));
    };
    await page.click('[data-pick="panel"]');
    await expectRadiusMax(194);
    await fill(page,radiusNum,50);
    await fill(page,prop('w'),121);
    await expectRadiusMax(60);
    await fill(page,prop('h'),80);
    await expectRadiusMax(50);
    await fill(page,prop('y'),0);
    await fill(page,prop('w'),500);
    await fill(page,prop('h'),490);
    await expectRadiusMax(240);

    const frost=page.locator('[data-material="frost"]');
    await frost.focus();
    await page.keyboard.press('Enter');
    assert.equal(await frost.getAttribute('aria-pressed'),'true');
    assert.ok(await frost.evaluate(el=>el===document.activeElement));

    const hide=page.locator('[data-hide="game"]');
    await hide.focus();
    await page.keyboard.press('Enter');
    assert.equal((await get(page,'game')).hidden,true);
    assert.ok(await hide.evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Enter');
    assert.equal((await get(page,'game')).hidden,false);
    assert.ok(await hide.evaluate(el=>el===document.activeElement));

    await page.click('[data-pick="title"]');
    const alignRight=page.locator('[data-align="right"]');
    await alignRight.focus();
    await page.keyboard.press('Enter');
    assert.equal((await get(page,'title')).align,'right');
    assert.equal(await alignRight.getAttribute('aria-pressed'),'true');
    assert.ok(await alignRight.evaluate(el=>el===document.activeElement));
    await page.click('[data-pick=record]');
    await fill(page,prop('h'),49);
    await expectRadiusMax(25);
    await fill(page,prop('h'),137);
    await fill(page,prop('w'),61);
    await expectRadiusMax(31);
  });

  const layerRows=page=>page.locator('#layers [data-row]').evaluateAll(rows=>rows.map(row=>row.dataset.row));
  const picked=page=>page.getAttribute('#layers .selected','data-row');
  const mixerLayers=['','panel','record','monitor','mic','game','title'];
  async function search(page,query) {
    await page.focus('#workspace');
    await page.keyboard.press('l');
    assert.equal(await page.getAttribute(':focus','id'),'layer-query');
    await page.fill('#layer-query',query);
  }
  async function unchanged(page,before) {
    assert.deepEqual(await fresh(page),before);
    assert.ok(await page.isDisabled('#undo') && await page.isDisabled('#redo'));
  }

  await t.test('layer search uses type, name and text and keeps the panel for context',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    assert.ok(await page.isHidden('#layer-search'));
    await page.click('#find-layers');
    assert.equal(await page.getAttribute(':focus','id'),'layer-query');
    for (const [query,ids] of [
      ['  SLIDER  ',['panel','mic','game']],['audio game',['panel','game']],['text mixer',['panel','title']],['.*',[]]
    ]) {
      await page.fill('#layer-query',query);
      assert.deepEqual(await layerRows(page),ids);
    }
    assert.match(await page.innerText('#layers'),/No matching layers/);
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#layer-query'),'.*');
    assert.equal(await page.inputValue(prop('name')),'Glass panel');
    await page.keyboard.press('Escape');
    assert.equal(await page.getAttribute(':focus','id'),'workspace');
    assert.deepEqual(await layerRows(page),mixerLayers);
    assert.equal(await picked(page),'panel');
    await unchanged(page,before);
    await page.click('[data-pick="title"]');
    await fill(page,prop('text'),'Cue talkback');
    await search(page,'talkback');
    assert.deepEqual(await layerRows(page),['panel','title']);
  });

  await t.test('Enter picks the first direct match and L ignores text inputs and preview',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    await search(page,'slider');
    await page.keyboard.press('Enter');
    assert.ok(await page.isHidden('#layer-search'));
    assert.deepEqual(await layerRows(page),mixerLayers);
    assert.equal(await picked(page),'mic');
    await unchanged(page,before);
    await page.click('#preview');
    await page.keyboard.press('l');
    await page.click('#design');
    assert.ok(await page.isHidden('#layer-search'));
    await page.click('[data-pick="title"]');
    await page.focus(prop('text'));
    await page.keyboard.press('End');
    await page.keyboard.press('l');
    assert.equal(await page.inputValue(prop('text')),'Audio mixerl');
    assert.ok(await page.isHidden('#layer-search'));
  });

  await t.test('arrow navigation cannot move or delete the underlying selection',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    await search(page,'slider');
    for (const key of ['Backspace','Delete','ArrowRight','Control+d']) {
      await page.focus('#layer-query');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.getAttribute(':focus','data-pick'),'mic');
      await page.keyboard.press(key);
      assert.equal(await picked(page),'panel');
      await unchanged(page,before);
    }
    await page.focus('#layer-query');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.getAttribute(':focus','id'),'layer-query');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.getAttribute(':focus','data-pick'),'game');
    await page.keyboard.press('Enter');
    assert.equal(await picked(page),'game');
    assert.ok(await page.isHidden('#layer-search'));
    await unchanged(page,before);
  });

  await t.test('search includes hidden and locked controls and clears on a new design',async t=>{
    const page=await pageFor(t,browser);
    await page.click('#layers [data-lock="mic"]');
    await page.click('#layers [data-hide="mic"]');
    const before=await fresh(page);
    await search(page,'mic');
    await page.keyboard.press('Enter');
    assert.equal(await picked(page),'mic');
    assert.ok(await page.isDisabled('#zoom-selection'));
    assert.ok(await page.isDisabled('#remove'));
    assert.deepEqual(await fresh(page),before);
    await search(page,'slider');
    await page.click('#file-button');
    await page.click('[data-do=blank]');
    assert.ok(await page.isHidden('#layer-search'));
    assert.deepEqual(await layerRows(page),['']);
    await page.click('#undo');
    assert.deepEqual(await layerRows(page),mixerLayers);
    assert.deepEqual(await fresh(page),before);
  });

  await t.test('narrow layout opens the Layers drawer and closes it on selection',async t=>{
    const page=await pageFor(t,browser,390,844),before=await fresh(page);
    await search(page,'slider');
    assert.ok(await page.isVisible('#left'));
    assert.deepEqual(await layerRows(page),['panel','mic','game']);
    await page.keyboard.press('Enter');
    assert.ok(await page.isHidden('#left'));
    assert.equal(await picked(page),'mic');
    await unchanged(page,before);
  });

  await t.test('zoom to selection keeps the label clear of the toolbar and 0 fits the artboard',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    const box=selector=>page.locator(selector).boundingBox();
    const zoomPct=async()=>parseInt(await page.innerText('#zoom'),10);
    const initial=await zoomPct(),work=await box('#workspace');
    function contained(rect) {
      assert.ok(rect.x>=work.x-1 && rect.x+rect.width<=work.x+work.width+1);
      assert.ok(rect.y>=work.y-1 && rect.y+rect.height<=work.y+work.height+1);
    }
    await search(page,'slider');
    await page.click('#zoom-selection');
    const measure=await box('#measure'),toolbar=await box('#canvas-tools');
    assert.ok(measure.y>=work.y && measure.y+measure.height<=toolbar.y);
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#layer-search'));
    assert.equal(await picked(page),'panel');
    for (const id of ['mic','record']) {
      await search(page,id);
      await page.keyboard.press('Enter');
      if (id==='mic') await page.click('#zoom-selection');
      else await page.keyboard.press('2');
      const rect=await box(layer(id)),zoom=await zoomPct();
      contained(rect);
      assert.ok(zoom>initial && zoom<=300);
      assert.ok(Math.abs(rect.x+rect.width/2-work.x-work.width/2)<=3);
      assert.ok(Math.abs(rect.y+rect.height/2-work.y-work.height/2+14)<=3);
    }
    await page.keyboard.press('0');
    contained(await box('#board'));
    await unchanged(page,before);
  });

  await t.test('Properties shows the fitted size and restores requested type as the layer grows',async t=>{
    const page=await pageFor(t,browser);
    await page.click('[data-pick="game"]');
    const note=page.locator('#font-fit');
    const size=()=>page.locator(layer('game')).evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
    assert.ok(await note.isHidden());
    await fill(page,prop('size'),32);
    assert.ok(await size()<32);
    assert.equal((await get(page,'game')).size,32);
    assert.match(await note.innerText(),new RegExp('Shown at '+Math.round(await size())+' px'));
    await fill(page,prop('h'),88);
    assert.ok(Math.abs(await size()-32)<0.1);
    assert.ok(await note.isHidden());
    await page.click('#undo');
    assert.ok(await note.isVisible());
    assert.equal(await page.inputValue(prop('size')),'32');
    await page.reload();
    await page.click('[data-pick="game"]');
    assert.ok(await note.isVisible());
    assert.equal((await get(page,'game')).size,32);

    await page.click('[data-pick=record]');
    await page.selectOption(prop('icon'),'none');
    await fill(page,prop('w'),80);
    await fill(page,prop('size'),32);
    assert.ok(await note.isHidden());
    await fill(page,prop('altText'),'🎛 Monitor');
    assert.match(await note.innerText(),/Shown at 25 px/);
    await fill(page,prop('text'),'');
    await fill(page,prop('altText'),'');
    assert.ok(await note.isHidden());
    await fill(page,prop('name'),'🎛 Monitor');
    assert.match(await note.innerText(),/Shown at 25 px/);
  });

  await t.test('minimum-size web controls keep inner parts inside at large font sizes',async t=>{
    const editor=await pageFor(t,browser);
    const sizes=[24,48,80];
    const {html,expected}=await editor.evaluate(sizes=>{
      const P=globalThis.PB;
      const doc=P.frame('Minimum controls',720,536,'midnight');
      const expected=[];
      for (const [i,size] of sizes.entries()) {
        const y=40+i*160, alt=i%2===1;
        const items=[
          ['switch',`sw${size}`,{x:40,y,w:86,h:30,size,icon:alt?'gamepad':'mic',on:!alt,text:'Reduce background noise automatically'}],
          ['slider',`sl${size}`,{x:200,y,w:108,h:40,size,icon:alt?'mic':'gamepad',value:100,text:'Microphone input gain and balance'}],
          ['button',`btn${size}`,{x:380,y,w:60,h:26,size,icon:alt?'gamepad':'mic',radius:13,on:false,text:'Start recording on device',altText:'Stop recording on device'}],
          ['text',`txt${size}`,{x:520,y,w:20,h:16,size,icon:alt?'mic':'gamepad',text:'Recording devices and monitoring'}]
        ];
        for (const [type,id,props] of items) {
          doc.nodes.push(P.newNode(type,id,props));
          expected.push({id,type,text:props.text});
        }
      }
      for (const [i,type] of ['switch','slider','text'].entries()) {
        const id='iconOnly'+type;
        doc.nodes.push(P.newNode(type,id,{x:40+i*150,y:452,w:P.mins[type][0],h:48,size:40,icon:'mic',text:''}));
        expected.push({id,type,text:''});
      }
      return {html:P.generate(doc,'html'),expected};
    },sizes);
    const page=await editor.context().newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    t.after(()=>assert.deepEqual(errors,[]));
    await page.setContent(html);
    await page.waitForSelector('.pb-scene .pb-control');
    for (const [width,height] of [[720,536],[360,640]]) {
      await page.setViewportSize({width,height});
      await sleepFrame(page);
      const {sceneW,problems}=await page.evaluate(list=>{
        const scene=document.querySelector('.pb-scene');
        const sr=scene.getBoundingClientRect();
        const inside=(r,o)=>r.left>=o.left-1&&r.right<=o.right+1&&r.top>=o.top-1&&r.bottom<=o.bottom+1;
        const shown=el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0?r:null;};
        const bad=[];
        for (const {id,type,text} of list) {
          const el=scene.querySelector(`[data-pb-id="${id}"]`),or=el&&shown(el);
          if (!or) {bad.push(`${id}: missing`);continue;}
          if (!inside(or,sr)) bad.push(`${id}: outside scene`);
          if (!(el.textContent||'').includes(text)) bad.push(`${id}: missing label`);
          if (!text&&el.querySelector('.pb-ink')) bad.push(`${id}: stray caption`);
          const icon=el.querySelector('.pb-glyph'),ir=icon&&shown(icon);
          if (!ir||!inside(ir,or)) bad.push(`${id}: icon`);
          for (const sel of type==='switch'?['.pb-pill']:type==='slider'?['.pb-value','input[type="range"]']:[]) {
            const part=el.querySelector(sel),pr=part&&shown(part);
            if (!pr) bad.push(`${id}: missing ${sel}`);
            else if (!inside(pr,or)) bad.push(`${id}: ${sel}`);
          }
        }
        return {sceneW:sr.width,problems:bad};
      },expected);
      assert.ok(Math.abs(sceneW-width)<=1,`${width}x${height} scene width ${sceneW}`);
      assert.deepEqual(problems,[],`${width}x${height}`);
    }
    await page.evaluate(()=>{window.__pbChanges=[];document.addEventListener('panebloom:change',e=>window.__pbChanges.push([e.detail.id,e.detail.value]));});
    const want=[];
    for (const size of sizes) {
      const sw=page.locator(`[data-pb-id="sw${size}"]`),was=await sw.getAttribute('aria-checked');
      await sw.click();
      assert.equal(await sw.getAttribute('aria-checked'),String(was!=='true'));
      const sl=page.locator(`[data-pb-id="sl${size}"]`);
      await sl.locator('input').press('Home');
      assert.equal(await sl.locator('output').textContent(),'0%');
      want.push([`sw${size}`,was!=='true'],[`sl${size}`,0]);
    }
    assert.deepEqual(await page.evaluate(()=>window.__pbChanges),want);
  });

  const countDrafts=page=>page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.__draftWrites=0;
    Storage.prototype.setItem=function(k,v){
      if (this===localStorage && k==='panebloom.studio.document.v1') window.__draftWrites++;
      return set.call(this,k,v);
    };
  });
  const shifted=(doc,dx)=>doc.nodes.map(n=>({...n,x:n.x+dx}));

  await t.test('held arrow moves the group in one undo step and saves once on release',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    await countDrafts(page);
    for (let i=1;i<=3;i++) {
      await page.keyboard.down('ArrowRight');
      assert.equal(await page.inputValue(prop('x')),String(before.nodes[0].x+i));
    }
    await page.keyboard.up('ArrowRight');
    const after=await fresh(page);
    assert.deepEqual(after.nodes,shifted(before,3));
    assert.equal(await page.getAttribute(prop('w'),'max'),String(after.width-after.nodes[0].x));
    assert.equal(await page.evaluate(()=>window.__draftWrites),1);
    await page.click('#undo'); assert.deepEqual(await fresh(page),before);
    await page.click('#redo'); assert.deepEqual(await fresh(page),after);
    await page.keyboard.press('ArrowRight');
    assert.deepEqual((await fresh(page)).nodes,shifted(before,4));
    await page.click('#undo'); assert.deepEqual(await fresh(page),after);
    await page.click('#undo'); assert.deepEqual(await fresh(page),before);
  });

  await t.test('Escape cancels a held arrow move and ignores repeats until release',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    await countDrafts(page);
    await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowRight');
    assert.equal(await page.inputValue(prop('x')),'168');
    await page.keyboard.down('Escape');
    await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    assert.equal(await picked(page),'panel');
    assert.equal(await page.inputValue(prop('x')),'166');
    await page.keyboard.down('ArrowRight');
    assert.equal(await page.inputValue(prop('x')),'166');
    await page.keyboard.up('ArrowRight');
    assert.deepEqual(await fresh(page),before);
    assert.equal(await page.evaluate(()=>window.__draftWrites),0);
    assert.ok(await page.isDisabled('#undo'));
    await page.keyboard.press('ArrowLeft');
    assert.deepEqual((await fresh(page)).nodes,shifted(before,-1));
    assert.equal(await page.evaluate(()=>window.__draftWrites),1);
  });

  await t.test('stale repeats leave another arrow active and blur finishes its move',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    await countDrafts(page);
    await page.keyboard.down('ArrowRight');
    await page.keyboard.press('Escape');
    await page.keyboard.down('ArrowDown');
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('ArrowDown');
    await page.keyboard.up('ArrowRight');
    assert.equal(await page.inputValue(prop('y')),String(before.nodes[0].y+2));
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.keyboard.down('ArrowDown');
    await page.keyboard.up('ArrowDown');
    assert.deepEqual((await fresh(page)).nodes,before.nodes.map(n=>({...n,y:n.y+2})));
    assert.equal(await page.evaluate(()=>window.__draftWrites),1);
    await page.click('#undo');
    assert.deepEqual(await fresh(page),before);
    assert.ok(await page.isDisabled('#undo'));
  });

  await t.test('held Shift+arrow moves by large steps and clamps cleanly in one undo step',async t=>{
    const page=await pageFor(t,browser),before=await fresh(page);
    await countDrafts(page);
    await page.keyboard.down('Shift');
    await page.keyboard.down('ArrowRight');
    assert.equal(await page.inputValue(prop('x')),'176');
    for (let i=0;i<16;i++) await page.keyboard.down('ArrowRight');
    assert.equal(await page.inputValue(prop('x')),'332');
    await page.keyboard.up('ArrowRight'); await page.keyboard.up('Shift');
    const after=await fresh(page);
    assert.deepEqual(after.nodes,shifted(before,166));
    assert.equal(await page.evaluate(()=>window.__draftWrites),1);
    await page.click('#undo'); assert.deepEqual(await fresh(page),before);
    await page.click('#redo'); assert.deepEqual(await fresh(page),after);
  });
});
