const test = require('node:test');
const assert = require('node:assert/strict');
for (const name of ['document', 'art', 'examples', 'scene', 'native', 'export']) require(`../src/${name}.js`);
const PB = globalThis.PB;
const FORMATS = ['html', 'react', 'wpf', 'avalonia'];
const node = (type, id, props = {}) => PB.newNode(type, id, props);
const XAML_NS = /xmlns(?::x)?="(?:http:\/\/schemas\.microsoft\.com\/winfx\/2006\/xaml(?:\/presentation)?|https:\/\/github\.com\/avaloniaui)"/g;
const NET_RE = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|@import|<script[^>]+src=|<link\b|<img\b|<iframe\b|url\(\s*['"]?(?:https?:|\/\/)/i;
const STORAGE_RE = /\b(?:action|formaction)\s*=|javascript:|window\.location|document\.cookie|localStorage|sessionStorage|postMessage/i;
const TRICKY = `{Binding x} 'a' <b> & "c" </script> Café 日本語`;
const TRICKY_ALT = `{Muted} 'ok' </script>`;
const DOC_NAME = `Audio 'Kit' <v1> </script> Café`;

function fixtureDoc() {
  const doc = PB.frame(DOC_NAME, 720, 536, 'iris');
  doc.nodes.push(
    node('panel', 'pVis', {x: 40, y: 40, w: 320, h: 420, name: 'Visible panel'}),
    node('text', 'tVis', {parent: 'pVis', x: 60, y: 60, w: 260, text: TRICKY}),
    node('text', 'tHid', {parent: 'pVis', x: 60, y: 110, w: 200, hidden: true, text: 'HIDDEN_CHILD_MARK'}),
    node('button', 'bLock', {parent: 'pVis', x: 60, y: 160, w: 200, locked: true, on: true, text: 'Mute', altText: TRICKY_ALT}),
    node('switch', 'sw', {parent: 'pVis', x: 60, y: 230, w: 220, locked: true, on: false, text: 'Monitor'}),
    node('slider', 'sl', {parent: 'pVis', x: 60, y: 290, w: 240, value: 73, text: 'Gain'}),
    node('input', 'inp', {parent: 'pVis', x: 60, y: 370, w: 240, text: 'Demo', altText: `Enter 'name' <here>`}),
    node('panel', 'pLock', {x: 400, y: 40, w: 280, h: 160, locked: true, name: 'Locked panel'}),
    node('button', 'bInLock', {parent: 'pLock', x: 420, y: 80, w: 200, on: false, altText: '', text: 'LockedGroupBtn'}),
    node('panel', 'pHid', {x: 400, y: 220, w: 260, h: 140, hidden: true, name: 'Hidden panel'}),
    node('text', 'tInHid', {parent: 'pHid', x: 420, y: 250, w: 220, hidden: false, text: 'HIDDEN_GROUP_CHILD'}),
    node('button', 'bHid', {x: 400, y: 390, w: 180, hidden: true, text: 'HIDDEN_BTN'})
  );
  return PB.validate(doc);
}

test('deterministic pure output across all formats and samples', () => {
  const docs = [fixtureDoc(), PB.samples.studio(), PB.samples.focus(), PB.samples.light(), PB.samples.blank()];
  for (const doc of docs) {
    const before = PB.clone(doc);
    for (const fmt of FORMATS) {
      const out = PB.generate(doc, fmt);
      assert.ok(typeof out === 'string' && out.length > 0);
      assert.equal(out, PB.generate(doc, fmt));
      assert.deepEqual(doc, before);
    }
  }
  assert.throws(() => PB.generate(fixtureDoc(), 'svg'));
});

test('hidden layers and hidden group children are omitted while locked layers stay interactive', () => {
  const doc = fixtureDoc();
  for (const fmt of FORMATS) {
    const out = PB.generate(doc, fmt);
    for (const gone of ['pHid', 'tInHid', 'bHid', 'tHid', 'HIDDEN_GROUP_CHILD', 'HIDDEN_CHILD_MARK', 'HIDDEN_BTN']) assert.equal(out.includes(gone), false, `${fmt} leaked ${gone}`);
    const idAttr = (fmt === 'html' || fmt === 'react') ? id => `data-pb-id="${id}"` : id => `x:Name="${id}`;
    for (const kept of ['pVis', 'tVis', 'bLock', 'sw', 'sl', 'inp', 'pLock', 'bInLock']) assert.ok(out.includes(idAttr(kept)), `${fmt} missing ${kept}`);
    assert.ok(out.includes('LockedGroupBtn'), `${fmt} missing LockedGroupBtn`);
    if (fmt === 'html' || fmt === 'react') assert.doesNotMatch(out, /\b(?:disabled|readonly)\b/i);
    else assert.doesNotMatch(out, /<(?:ToggleButton|Button|CheckBox|ToggleSwitch|Slider|TextBox)\b[^>]*\b(?:IsEnabled="False"|IsReadOnly="True")/i);
  }
});

test('editable controls expose semantics and initial bound values', () => {
  const doc = fixtureDoc();
  const html = PB.generate(doc, 'html');
  assert.match(html, /<button\b[^>]*data-pb-id="bLock"[^>]*aria-pressed="true"/);
  assert.match(html, /<button\b[^>]*data-pb-id="sw"[^>]*role="switch"[^>]*aria-checked="false"/);
  assert.match(html, /<label\b[^>]*data-pb-id="sl"[\s\S]*?<output\b[^>]*>73%<\/output>[\s\S]*?<input\b[^>]*type="range"[^>]*min="0"[^>]*max="100"[^>]*value="73"/);
  assert.match(html, /<input\b[^>]*type="text"[^>]*value="Demo"[^>]*placeholder="Enter &#39;name&#39; &lt;here&gt;"/);
  const react = PB.generate(doc, 'react');
  const state = react.match(/useState\((\{[\s\S]*?\})\)/);
  assert.ok(state, 'react missing useState initial object');
  assert.deepEqual(JSON.parse(state[1]), {bLock: true, sw: false, sl: 73, inp: 'Demo', bInLock: false});
  assert.match(react, /onValueChange\?\.\(id, value\)/);
  assert.match(react, /<button\b[^>]*data-pb-id="bLock"[^>]*aria-pressed=\{values\["bLock"\]\}[^>]*onClick=/);
  assert.match(react, /<button\b[^>]*data-pb-id="sw"[^>]*role="switch"[^>]*aria-checked=\{values\["sw"\]\}[^>]*onClick=/);
  assert.match(react, /<input\b[^>]*type="range"[^>]*value=\{values\["sl"\]\}[^>]*onChange=/);
  assert.match(react, /<input\b[^>]*type="text"[^>]*value=\{values\["inp"\]\}[^>]*onChange=/);
  for (const [fmt, swTag, phRe] of [
    ['wpf', 'CheckBox', /<DataTrigger\b[^>]*Binding="\{Binding Text, ElementName=inp\}"[^>]*Value=""/],
    ['avalonia', 'ToggleSwitch', /<TextBox\b[^>]*x:Name="inp"[^>]*PlaceholderText="Enter &apos;name&apos; &lt;here&gt;"/]
  ]) {
    const xaml = PB.generate(doc, fmt);
    assert.match(xaml, /<ToggleButton\b[^>]*x:Name="bLock"[^>]*IsChecked="True"/);
    assert.match(xaml, new RegExp(`<${swTag}\\b[^>]*x:Name="sw"[^>]*IsChecked="False"`));
    assert.match(xaml, /<Slider\b[^>]*x:Name="sl_slider"[^>]*Minimum="0"[^>]*Maximum="100"[^>]*Value="73"/);
    assert.match(xaml, /\{Binding Value, ElementName=sl_slider\b/);
    assert.match(xaml, /<TextBox\b[^>]*x:Name="inp"[^>]*Text="Demo"/);
    assert.match(xaml, phRe);
  }
});

test('literal text escapes braces, apostrophes, angle brackets, Unicode, and script-like labels', () => {
  const doc = fixtureDoc();
  doc.nodes.push(node('text', 'tSp', {x: 400, y: 400, w: 220, text: ' {x:Static Foo}'}));
  for (const fmt of FORMATS) {
    const out = PB.generate(doc, fmt);
    assert.equal((out.match(/<\/script>/gi) || []).length, fmt === 'html' ? 1 : 0, `${fmt} unexpected </script>`);
    for (const raw of ['<b>', '<v1>', '<here>']) assert.equal(out.includes(raw), false, `${fmt} left raw ${raw}`);
    assert.ok(out.includes('Café') && out.includes('日本語'), `${fmt} lost Unicode`);
  }
  const html = PB.generate(doc, 'html');
  for (const s of [DOC_NAME, TRICKY, TRICKY_ALT]) assert.ok(html.includes(PB.esc(s)));
  const react = PB.generate(doc, 'react');
  for (const s of [DOC_NAME, TRICKY, TRICKY_ALT]) assert.ok(react.includes(PB.quote(s)));
  for (const fmt of ['wpf', 'avalonia']) {
    const xaml = PB.generate(doc, fmt);
    assert.ok(xaml.includes('Text="{}{Binding x} &apos;a&apos; &lt;b&gt; &amp; &quot;c&quot; &lt;/script&gt; Café 日本語"'));
    assert.ok(xaml.includes('Text="{}{Muted} &apos;ok&apos; &lt;/script&gt;"'));
    assert.ok(xaml.includes('Text="{} {x:Static Foo}"'));
  }
});

test('exports contain no network resources', () => {
  for (const doc of [fixtureDoc(), PB.samples.studio(), PB.samples.focus(), PB.samples.light()]) {
    for (const fmt of FORMATS) {
      const out = PB.generate(doc, fmt);
      assert.doesNotMatch(out, NET_RE, `${fmt} included network pattern`);
      const scrubbed = (fmt === 'wpf' || fmt === 'avalonia') ? out.replace(XAML_NS, '') : out;
      assert.doesNotMatch(scrubbed, /https?:\/\//i, `${fmt} included unexpected URL`);
    }
  }
});

test('validation rejects bad colors for every export format', () => {
  for (const field of ['fill', 'color', 'borderColor']) {
    for (const bad of ['#fff', 'red', '#GGGGGG', '#123456;color:red', 'url(#x)', '#123456"', 0xffffff]) {
      const doc = fixtureDoc();
      PB.find(doc, 'bLock')[field] = bad;
      for (const fmt of FORMATS) assert.throws(() => PB.generate(doc, fmt), `${fmt} accepted ${field}=${bad}`);
    }
  }
});

test('empty button labels use the layer name without losing toggle behavior', () => {
  const doc = PB.frame('Single');
  doc.nodes.push(node('button', 'sample', {text:'', altText:'', name:'Preview'}));
  for (const format of ['wpf','avalonia']) {
    const code=PB.generate(doc,format);
    assert.match(code, /<ToggleButton [^>]*IsChecked="False"/);
    assert.match(code, /Text="Preview"/);
  }
});

test('generated events stay local with no app backend targets', () => {
  const doc = fixtureDoc();
  const html = PB.generate(doc, 'html');
  assert.ok(html.includes('panebloom:change'));
  assert.doesNotMatch(html, STORAGE_RE);
  assert.doesNotMatch(html, /\bon(?:click|change|input|submit|error|load)\s*=/i);
  const react = PB.generate(doc, 'react');
  assert.doesNotMatch(react, STORAGE_RE);
  assert.doesNotMatch(react, /dangerouslySetInnerHTML/);
  for (const fmt of ['wpf', 'avalonia']) {
    const xaml = PB.generate(doc, fmt);
    assert.doesNotMatch(xaml, /\bx:Class\s*=|\s(?:Click|Checked|Unchecked|TextChanged|ValueChanged|Toggled|Loaded)\s*=/);
    for (const m of xaml.matchAll(/\bCommand="([^"]*)"/g)) assert.match(m[1], /^\{x:Static Slider\.(?:Decrease|Increase)Large\}$/);
  }
});

const XML_ENT = {lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'};
function decodeXml(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return XML_ENT[e.toLowerCase()] ?? m;
  });
}

function xmlTags(xaml, tag) {
  const clean = xaml.replace(/<!--[\s\S]*?-->/g, '');
  const re = new RegExp(`<${tag}(?=[\\s/>])([^>]*)>`, 'g');
  return [...clean.matchAll(re)].map(([, raw]) => {
    const attrs = {};
    for (const [, k, v] of raw.matchAll(/([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*"([^"]*)"/g)) {
      attrs[k] = decodeXml(v);
    }
    return attrs;
  });
}

test('narrow WPF and Avalonia labels trim with ellipsis without wrapping or losing semantics', () => {
  const m = {
    title: 'Recording devices and monitoring preferences',
    iconTitle: 'Master volume and input device',
    slider: 'Microphone input gain & balance',
    sw: 'Reduce background noise automatically',
    btnOff: 'Start recording on the selected device',
    btnOn: 'Stop recording on the selected device',
    btnSingle: 'Apply changes to all channels'
  };
  const doc = PB.frame('Narrow labels', 240, 392, 'midnight');
  doc.nodes.push(
    node('text', 'title', {name: 'Title', x: 16, y: 16, w: 208, h: 34, size: 22, weight: 600, icon: 'none', text: m.title}),
    node('text', 'iconTitle', {name: 'Icon title', x: 16, y: 60, w: 208, h: 30, size: 16, weight: 600, icon: 'mixer', text: m.iconTitle}),
    node('slider', 'sl', {name: 'Gain', x: 16, y: 102, w: 208, h: 56, value: 100, icon: 'volume', text: m.slider}),
    node('switch', 'sw', {name: 'Monitor', x: 16, y: 172, w: 108, h: 40, size: 24, on: true, icon: 'mic', text: m.sw}),
    node('button', 'btnAlt', {name: 'Action', x: 16, y: 224, w: 96, h: 44, on: false, icon: 'play', text: m.btnOff, altText: m.btnOn}),
    node('button', 'btnSingle', {name: 'Single action', x: 16, y: 280, w: 208, h: 40, on: true, icon: 'none', text: m.btnSingle, altText: ''})
  );
  const validated = PB.validate(doc);
  for (const [fmt, swTag] of [['wpf', 'CheckBox'], ['avalonia', 'ToggleSwitch']]) {
    const xaml = PB.generate(validated, fmt);
    const textBlocks = xmlTags(xaml, 'TextBlock');
    const byText = {};
    for (const [key, expected] of Object.entries(m)) {
      const hits = textBlocks.filter(t => t.Text === expected);
      assert.equal(hits.length, 1, `${fmt} expected one TextBlock for ${key}`);
      const tb = hits[0];
      assert.equal(tb.TextTrimming, 'CharacterEllipsis', `${fmt} ${key} missing CharacterEllipsis`);
      assert.ok(tb.TextWrapping === undefined || tb.TextWrapping === 'NoWrap', `${fmt} ${key} must not wrap`);
      byText[key] = tb;
    }
    assert.equal(byText.title['x:Name'], 'title', `${fmt} lost title x:Name`);
    assert.equal(byText.iconTitle['x:Name'], 'iconTitle', `${fmt} lost iconTitle x:Name`);
    if (fmt === 'wpf') {
      assert.equal(byText.btnOn.Visibility, 'Collapsed', 'wpf alternate button label should start collapsed');
      assert.match(xaml, /<Trigger\b[^>]*Property="IsChecked"[^>]*Value="True"/, 'wpf missing IsChecked trigger');
    } else {
      assert.equal(byText.btnOff.Classes, 'offLabel', 'avalonia missing offLabel class');
      assert.equal(byText.btnOn.Classes, 'onLabel', 'avalonia missing onLabel class');
      assert.match(xaml, /ToggleButton:checked\b/, 'avalonia missing checked selector');
    }
    const slider = xmlTags(xaml, 'Slider').find(s => s['x:Name'] === 'sl_slider');
    assert.ok(slider, `${fmt} missing slider`);
    assert.equal(slider.Minimum, '0');
    assert.equal(slider.Maximum, '100');
    assert.equal(slider.Value, '100');
    assert.equal(slider['AutomationProperties.Name'], m.slider);
    assert.ok(textBlocks.some(t => /^\{Binding Value, ElementName=sl_slider\b/.test(t.Text || '')), `${fmt} missing slider value binding`);
    const sw = xmlTags(xaml, swTag).find(c => c['x:Name'] === 'sw');
    assert.ok(sw, `${fmt} missing switch`);
    assert.equal(sw.IsChecked, 'True');
    assert.equal(sw['AutomationProperties.Name'], m.sw);
    const toggles = xmlTags(xaml, 'ToggleButton');
    const btnAlt = toggles.find(b => b['x:Name'] === 'btnAlt');
    assert.ok(btnAlt, `${fmt} missing btnAlt`);
    assert.equal(btnAlt.IsChecked, 'False');
    assert.equal(btnAlt['AutomationProperties.Name'], m.btnOff);
    const btnSingle = toggles.find(b => b['x:Name'] === 'btnSingle');
    assert.ok(btnSingle, `${fmt} missing btnSingle`);
    assert.equal(btnSingle.IsChecked, 'True');
    assert.equal(btnSingle['AutomationProperties.Name'], m.btnSingle);
  }
});

test('input icons survive a design round trip without changing the rendered field', () => {
  const doc = PB.frame('Input and button', 500, 320, 'midnight');
  doc.nodes.push(
    node('input', 'field', {x: 16, y: 16, w: 240, h: 44, icon: 'none', text: '', altText: 'Search'}),
    node('button', 'accept', {x: 16, y: 78, w: 160, h: 44, icon: 'mic', text: 'Apply'})
  );
  const plain = PB.parse(JSON.stringify(doc));
  for (const icon of ['mic', 'record']) {
    PB.find(doc, 'field').icon = icon;
    const restored = PB.parse(JSON.stringify(doc));
    assert.equal(PB.find(restored, 'field').icon, icon);
    for (const format of FORMATS) {
      assert.equal(PB.generate(restored, format), PB.generate(plain, format), format + ' shifted the input');
    }
  }
});
