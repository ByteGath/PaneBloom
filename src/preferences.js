// Device preferences are intentionally kept out of design files and exports.
(() => {
  'use strict';
  const P=globalThis.PB;
  const $=id=>document.getElementById(id);
  const key='panebloom.studio.display.v1';
  const defaults={
    scale:null, canvas:'native', autosave:true, start:'blank', tips:true,
    confirmReplace:false, confirmDelete:false,
    theme:'graphite', accent:'iris', reduceMotion:false, dots:true, spacing:19,
    dimensions:true, snap:true, tolerance:6, reverseWheel:false,
    highlight:true, visibleActions:false, autoGroup:true, jump:10,
    format:'html', remember:false, wrap:false
  };
  const accents={iris:'#c0adff',sky:'#93c9ff',mint:'#7bdcca',gold:'#fac485',rose:'#ffa9cd'};
  const tabs={
    general:['General','slider'], appearance:['Appearance','palette'], keys:['Keybindings','keyboard'],
    canvas:['Canvas','frame','Editor'], layers:['Layers','layers'], export:['Code export','code'],
    about:['About','info','PaneBloom']
  };
  const automatic=()=>window.innerWidth>=2200?85:window.innerWidth>=1600?90:100;
  const rows=[
    ['general','Display','auto','Automatic sizing','Keep tools compact on large screens. Use 90% from 1,600 px and 85% from 2,200 px.','switch'],
    ['general','Display','scale','Interface size','Adjust the toolbar and side panels. Drag to set a fixed size.',['range',75,125,5,'%']],
    ['general','Display','canvas','Canvas on open','Choose how the artboard fits. Exported dimensions stay the same.',{native:'Actual size · shrink to fit',fit:'Fill available workspace'}],
    ['general','Designs','start','New design','Choose what opens when you select New design.',{blank:'Blank artboard',studio:'Studio mixer',focus:'Focus mode',light:'Daylight'}],
    ['general','Designs','autosave','Save a local draft','Keep your last edit in this browser. Turning this off pauses saves in open tabs and keeps the stored copy.','switch'],
    ['general','Designs','tips','Editor tips','Show brief messages when changing tools or replacing the canvas.','switch'],
    ['general','Confirmations','confirmReplace','Replace design','Ask before opening a file or template over a nonempty artboard.','switch'],
    ['general','Confirmations','confirmDelete','Delete panel','Ask before deleting a panel with children. Locked children always require confirmation.','switch'],

    ['appearance','Editor colors','theme','Theme','Update the editor and Settings together. Your design keeps its own colors.',{graphite:'Graphite',harbor:'Harbor',ink:'Ink'}],
    ['appearance','Editor colors','accent','Accent','Use the same accent for selections, controls and primary actions.','swatches'],
    ['appearance','Canvas background','dots','Show dot grid','Display a grid around the artboard. It never appears in your export.','switch'],
    ['appearance','Canvas background','spacing','Grid spacing','Change the distance between dots.',['range',12,36,1,' px']],
    ['appearance','Motion','reduceMotion','Reduce motion','Disable hover and press animations in the editor and preview. Your system preference still applies.','switch'],

    ['canvas','Snapping','snap','Snap to edges and centers','Align items to the artboard and other layers. Hold Alt while dragging to bypass.','switch'],
    ['canvas','Snapping','tolerance','Snap distance','Set how close an edge must be to snap, in screen pixels.',['range',2,14,1,' px']],
    ['canvas','Navigation','reverseWheel','Reverse scroll zoom','Change the direction of mouse wheel zoom.','switch'],
    ['canvas','Navigation','jump','Large nudge','Move a selection by this many design pixels with Shift and an arrow key.',{5:'5 px',8:'8 px',10:'10 px',16:'16 px',20:'20 px'}],
    ['canvas','Selection','dimensions','Selection dimensions','Show the width and height badge next to a selected layer.','switch'],
    ['canvas','Selection','highlight','Highlight on hover','Outline the layer under your pointer in Design mode.','switch'],

    ['layers','Panel groups','autoGroup','Group new controls','When a control lands inside a panel, move it with the panel. Change the parent later in Properties.','switch'],
    ['layers','Layer list','visibleActions','Always show layer actions','Keep the lock and visibility controls visible without hovering.','switch'],

    ['export','Output','format','Default code format','Choose the first format in Export code.',{html:'HTML',react:'React',wpf:'WPF',avalonia:'Avalonia'}],
    ['export','Output','remember','Remember last format','Update the default whenever you switch export tabs.','switch'],
    ['export','Code preview','wrap','Wrap long lines','Wrap code inside the preview without altering the downloaded file.','switch']
  ];
  const shortcuts=[
    ['Navigation','Select tool','V'],['Navigation','Pan tool','H'],['Navigation','Pan temporarily','Space + drag'],
    ['Navigation','Find layers','L'],['Navigation','Zoom to selection','2'],
    ['Navigation','Fit artboard','0'],['Navigation','Actual size','1'],['Navigation','Zoom','+ / − or scroll'],
    ['Editing','Toggle preview','P'],['Editing','Exit preview or cancel drag','Esc'],
    ['Editing','Move selection','Arrow keys'],['Editing','Large nudge','Shift + arrow'],
    ['Editing','Cancel a held move','Esc'],
    ['Editing','Toggle snapping','S'],['Editing','Bypass snapping','Alt + drag'],
    ['Editing','Move backward or forward','[ / ]'],['Editing','Duplicate','Ctrl + D'],['Editing','Delete','Del'],
    ['Editing','Copy style','Ctrl + Alt + C'],['Editing','Paste style','Ctrl + Alt + V'],
    ['Editing','Undo / redo','Ctrl + Z / Ctrl + Shift + Z'],['Design files','Open / save','Ctrl + O / Ctrl + S'],
    ['Design files','Export code','Ctrl + Shift + E'],['Settings','Open settings','Ctrl + ,'],
    ['Settings','Search settings','/'],['Settings','Show keybindings','?']
  ];
  for (const [group,title,binding] of shortcuts) rows.push(['keys',group,'',title,'',{key:binding}]);
  rows.push(
    ['about','PaneBloom','', 'Version','Offline editor · MIT license · ByteGath',{key:'0.1.7'}],
    ['about','Your data','', 'Offline by design','The editor makes no network requests. Your draft and preferences stay in this browser. Save a design file before clearing site data.','note'],
    ['about','Your data','', 'Preview','Controls change local values. No recording, device access or background services are started.','note'],
    ['about','Exports','', 'Web and desktop','HTML and React render the glass effect in a browser. WPF and Avalonia use native controls and tinted vector surfaces. Connect the generated views to your own application logic.','note']
  );
  const synonyms={
    auto:'ui scaling automatic resolution display screen',
    scale:'ui scale scaling display text size zoom control density percentage',
    autosave:'auto save persist files restore recovery',
    canvas:'zoom startup zooming 100% default',
    dimensions:'width height size indicator',
    accent:'color palette '+Object.keys(accents).join(' '),
    confirmDelete:'remove protection delete',confirmReplace:'import open replace',
    dots:'grid pattern',visibleActions:'icons visibility',reduceMotion:'animations transitions'
  };
  const names={auto:'use-auto',scale:'interface-size',canvas:'start-zoom'};
  const prefId=k=>names[k]||'pref-'+k;
  function valid(k,value) {
    if (k==='scale' && value===null) return true;
    const type=rows.find(r=>r[2]===k)?.[5];
    if (type==='switch') return typeof value==='boolean';
    if (type==='swatches') return typeof value==='string' && Object.hasOwn(accents,value);
    if (Array.isArray(type)) return Number.isInteger(value) && value>=type[1] && value<=type[2] && (value-type[1])%type[3]===0;
    return type && typeof value===typeof defaults[k] && Object.hasOwn(type,value);
  }

  P.createSettings=onChange=>{
    const prefs={...defaults};
    const modal=$('preferences');
    const app=$('app');
    let category='general', storable=true;
    try {
      const existing=JSON.parse(localStorage.getItem(key));
      if (existing) for (const k of Object.keys(defaults)) if (valid(k,existing[k])) prefs[k]=existing[k];
    } catch {storable=false;}
    function apply(resizePage=true) {
      const scale=(prefs.scale??automatic())/100;
      const accent=accents[prefs.accent];
      app.style.setProperty('--ui-scale',scale);
      app.classList.toggle('roomy',innerWidth>930 && innerWidth/scale<885);
      // Dialogs are siblings of the editor, so share one palette above both.
      const root=document.documentElement;
      root.dataset.theme=prefs.theme;
      root.style.setProperty('--accent',accent);
      app.style.setProperty('--grid-step',prefs.spacing+'px');
      app.classList.toggle('no-dots',!prefs.dots);
      app.classList.toggle('no-motion',prefs.reduceMotion);
      app.classList.toggle('no-size',!prefs.dimensions);
      app.classList.toggle('no-highlight',!prefs.highlight);
      app.classList.toggle('show-actions',prefs.visibleActions);
      if (resizePage) modal.style.setProperty('--prefs-scale',scale);
      $('dialog').classList.toggle('wrap-code',prefs.wrap);
      sync();
    }
    function sync() {
      if (!modal.open) return;
      for(const target of modal.querySelectorAll('[data-pref]')) {
        const k=target.dataset.pref;
        if (k==='auto') target.checked=prefs.scale===null;
        else if (target.type==='checkbox') target.checked=prefs[k];
        else if (k==='accent') target.setAttribute('aria-pressed',String(prefs.accent===target.dataset.chip));
        else if (target.type==='range') {
          const v=prefs[k]??automatic();
          target.value=v;
          target.nextElementSibling.textContent=v+target.dataset.unit;
          target.style.setProperty('--amount',100*(v-target.min)/(target.max-target.min)+'%');
        } else target.value=prefs[k];
        target.disabled=(k==='spacing'&&!prefs.dots)||(k==='tolerance'&&!prefs.snap);
      }
      $('pref-status').textContent=storable?'Saved on this device':'This session only';
    }
    function update(k,v,resizePage=true) {
      if (k==='auto') {k='scale';v=v?null:automatic();}
      if (k==='reset') Object.assign(prefs,defaults);
      else if (Object.hasOwn(defaults,k) && valid(k,v)) prefs[k]=v;
      else return;
      try {localStorage.setItem(key,JSON.stringify(prefs));storable=true;}
      catch {storable=false;}
      apply(resizePage);
      onChange(k);
    }
    // Turning off autosave protects the draft in already-open editor tabs too.
    window.addEventListener('storage',event=>{
      if (event.key!==key && event.key!==null) return;
      try {
        const value=JSON.parse(localStorage.getItem(key))?.autosave??defaults.autosave;
        if (valid('autosave',value) && prefs.autosave!==value) {
          prefs.autosave=value;
          sync();
          onChange('autosave');
        }
      } catch { /* Keep this tab's setting if storage is unavailable. */ }
    });

    function control(k,label,kind) {
      const id=prefId(k);
      const attrs=`id="${id}" data-pref="${k}" aria-label="${label}"`;
      if (kind==='note') return '';
      if (kind==='switch') return `<input type="checkbox" role="switch" ${attrs}>`;
      if (kind==='swatches') {
        return `<div class="ps-swatches">${Object.entries(accents).map(([key,c])=>
          `<button data-pref="accent" data-chip="${key}" aria-label="${key} accent" title="${key}" style="--tone:${c}"></button>`).join('')}</div>`;
      }
      if (kind.key) return `<kbd>${kind.key}</kbd>`;
      if (Array.isArray(kind)) return `<div class="ps-range"><input type="range" ${attrs} min="${kind[1]}" max="${kind[2]}" step="${kind[3]}" data-unit="${kind[4]}"><output for="${id}"></output></div>`;
      return `<select ${attrs}>${Object.entries(kind).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select>`;
    }
    function render() {
      const q=$('pref-search').value.trim().toLowerCase();
      $('pref-title').textContent=q?'Search results':tabs[category][0];
      const groups=new Map();
      for (const [area,group,k,label,help,kind] of rows) {
        const options=typeof kind==='object' && !Array.isArray(kind)?Object.values(kind):[];
        const words=[tabs[area][0],group,k,synonyms[k],label,help,...options].join(' ').toLowerCase();
        if (q?!q.split(/\s+/).every(w=>words.includes(w)):category!==area) continue;
        const head=q?tabs[area][0]+' · '+group:group;
        if (!groups.has(head)) groups.set(head,[]);
        groups.get(head).push(`<div class="ps-row"><div><strong>${label}</strong>${help?`<p>${help}</p>`:''}</div>${control(k,label,kind)}</div>`);
      }
      const panel=$('pref-page');
      panel.innerHTML=Array.from(groups,([title,list])=>`<section><h3>${title}</h3><div class="ps-group">${list.join('')}</div></section>`).join('')||
        '<div class="ps-empty"><h3>No matching settings</h3><button id="pref-clear">Clear search</button></div>';
      modal.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-current',!q && b.dataset.category===category?'page':'false'));
      $('pref-scroll').scrollTop=0;
      sync();
    }
    modal.innerHTML=`<div class="ps-shell">
      <aside class="ps-rail" aria-label="Settings sections">
        <div class="ps-search">${P.icon('search')}<input id="pref-search" type="text" autocomplete="off" spellcheck="false" placeholder="Search" aria-label="Search settings"><kbd>/</kbd></div>
        <nav>${Object.entries(tabs).map(([id,[title,key,area]])=>
          `${area?`<h4>${area}</h4>`:''}<button data-category="${id}">${P.icon(key)}${title}</button>`).join('')}</nav>
        <div class="ps-bottom">${P.icon('check',15)}<span id="pref-status"></span></div>
      </aside>
      <div class="ps-main">
        <header><span>Settings</span><span>/</span><strong id="pref-title">General</strong>
          <button id="display-defaults" title="Restore device defaults" aria-label="Restore device defaults">${P.icon('restore',16)}<span>Restore device defaults</span></button>
          <button id="close-preferences" title="Close settings (Esc)" aria-label="Close settings">${P.icon('cross',17)}</button>
        </header>
        <div id="pref-scroll"><div id="pref-page"></div></div>
      </div>
    </div>`;
    $('pref-search').addEventListener('input',render);
    modal.addEventListener('click',e=>{
      const btn=e.target.closest('button');
      if (e.target===modal) {
        const r=modal.getBoundingClientRect();
        if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close();
      } else if (btn?.id==='close-preferences') modal.close();
      else if(btn?.id==='display-defaults') {
        update('reset');render();
        $('pref-status').textContent=storable?'Defaults restored':'This session only';
      } else if(btn?.dataset.chip) update('accent',btn.dataset.chip);
      else if(btn?.dataset.category || btn?.id==='pref-clear') {
        category=btn.dataset.category||category;
        $('pref-search').value='';
        render();
      }
    });
    modal.addEventListener('input',e=>{
      const el=e.target, k=el.dataset.pref;
      if (!k) return;
      const v=el.type==='checkbox'?el.checked:el.type==='range'||k==='jump'?Number(el.value):el.value;
      update(k,v,k!=='scale');
    });
    modal.addEventListener('change',e=>{if(e.target.id==='interface-size') apply()});
    modal.addEventListener('cancel',e=>{
      if ($('pref-search').value) {
        e.preventDefault();$('pref-search').value='';render();
      }
    });
    modal.addEventListener('keydown',e=>{
      if (e.key==='/' && e.target.id!=='pref-search') {e.preventDefault();$('pref-search').focus();}
    });
    function open(id='general') {
      category=id;
      $('pref-search').value='';
      modal.showModal();
      render();apply();
      if (innerWidth<760) $('close-preferences').focus({preventScroll:true});
      else $('pref-search').focus({preventScroll:true});
    }
    window.addEventListener('resize',()=>apply());
    apply();
    return {prefs,open,update};
  };
})();
