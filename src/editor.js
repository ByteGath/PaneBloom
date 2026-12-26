(() => {
  'use strict';
  const P=globalThis.PB;
  const $=id=>document.getElementById(id);
  const {icon,esc,clone,clamp}=P;
  const app=$('app'), work=$('workspace'), board=$('board'), scene=$('scene');
  const inspector=$('inspector'), layers=$('layers'), dialog=$('dialog');
  const frame=$('selection'), fileMenu=$('file-menu');
  const layerSearch=$('layer-search'),layerQuery=$('layer-query');
  const drafts=P.createDraftStore();
  const history=new P.History(drafts.initial||P.samples.studio());
  const doc=()=>history.doc;
  let selected=doc().nodes[0]?.id||'', preview=false, tool='select', space=false;
  let zoom=1, freeZoom=false, panX=0, panY=0, boardTop=0, toolsTop=0;
  let transaction=null, drag=null, format='html', timer=0;
  let copiedStyle=null;
  const current=()=>P.find(doc(),selected);

  const starter=drafts.initial?null:JSON.stringify(doc());
  let pendingSave=null, lastDownload='', lastImport='';
  const {prefs,open:openPrefs,update:updateSetting}=P.createSettings(key=>{
    if (key==='canvas'||key==='reset') zoomFit();
    if (key==='autosave'||key==='reset') {
      if (!prefs.autosave) {
        drafts.cancel();
        pendingSave=null;
        $('draft-options').removeAttribute('aria-busy');
      }
      draftStatus();
    }
    syncButtons();
  });
  let fitMode=prefs.canvas;
  function settings(){ fileOptions(false); drawer(''); openPrefs(); }
  function help(){ fileOptions(false); drawer(''); openPrefs('keys'); }

  $('scene-css').textContent=P.css;
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  document.querySelectorAll('button[title]').forEach(el=>{
    if (!el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label',el.title);
  });
  $('palette').innerHTML=P.types.map(t=>`<button class="tile" data-add="${t}" title="Add ${t} · drag onto the artboard">${icon(t)}${P.typeNames[t]}</button>`).join('');
  for (const dir of ['nw','n','ne','e','se','s','sw','w']) {
    const h=document.createElement('i');
    h.className='grip'; h.dataset.edge=dir;
    h.style.cssText=`left:${dir.includes('w')?0:dir.includes('e')?100:50}%;top:${dir.includes('n')?0:dir.includes('s')?100:50}%;cursor:${dir}-resize`;
    frame.append(h);
  }
  function message(text) {
    const el=$('toast');
    clearTimeout(timer);el.textContent=text;el.hidden=false;
    timer=setTimeout(()=>el.hidden=true,2700);
  }
  const draftLabels={
    saved:'Saved locally',uncertain:'Save not verified',pending:'Saves on next edit',saving:'Saving…',off:'Local draft off',
    outdated:'Autosave paused',changed:'Autosave paused',unreadable:'Autosave paused',blocked:'Storage unavailable',failed:'Save failed'
  };
  function draftStatus(state=drafts.inspect(doc())) {
    const kind=prefs.autosave?state.kind:'off';
    const button=$('draft-options');
    const paused=kind==='unreadable'||kind==='changed'||kind==='outdated';
    if (button.dataset.state!==kind) {
      button.dataset.state=kind;
      $('saved').textContent=draftLabels[kind];
      button.setAttribute('aria-label','Local draft · '+draftLabels[kind]);
      button.classList.toggle('unsaved',kind!=='saved');
      button.title=draftLabels[kind]+' · Review local draft';
      $('file-button').classList.toggle('draft-warning',paused||['blocked','failed','uncertain'].includes(kind));
      if (kind==='uncertain') message('Could not verify this save. Open Local draft to download both copies.');
      if (paused) message('Autosave paused. Open Local draft to review both copies.');
      if (kind==='failed'||kind==='blocked') message('Browser storage unavailable. Use Save design to keep a file.');
    }
  }
  async function storeDraft(confirmed) {
    const task=drafts.save(doc(),confirmed);
    pendingSave=task;
    $('draft-options').setAttribute('aria-busy','true');
    const spinner=setTimeout(()=>{
      if (pendingSave===task) draftStatus({kind:'saving'});
    },300);
    const result=await task;
    clearTimeout(spinner);
    if (pendingSave!==task) return null;
    pendingSave=null;
    $('draft-options').removeAttribute('aria-busy');
    if (result) draftStatus(result.kind==='stale'?undefined:result);
    return result;
  }
  function persist() {
    if (prefs.autosave) storeDraft();
    else draftStatus();
  }
  window.addEventListener('storage',e=>{
    if (e.key===null||e.key===drafts.key) draftStatus();
  });
  window.addEventListener('pageshow',()=>draftStatus());
  function syncButtons() {
    const n=current(), locked=n && P.isLocked(doc(),n);
    document.querySelectorAll('[data-do="undo"]').forEach(b=>b.disabled=preview||!history.past.length);
    document.querySelectorAll('[data-do="redo"]').forEach(b=>b.disabled=preview||!history.future.length);
    $('duplicate').disabled=!n||locked;
    $('remove').disabled=!n||locked;
    $('zoom-selection').disabled=preview||!n||P.isHidden(doc(),n);
    $('copy-style').disabled=preview||!n||P.isHidden(doc(),n);
    const paste=$('paste-style');
    const shared=P.pasteFields(doc(),selected,copiedStyle);
    paste.disabled=preview||!shared.length;
    paste.title=!copiedStyle?'Copy a layer style first':paste.disabled?
      'Select a visible, unlocked layer with matching properties':
      'Paste '+P.typeNames[copiedStyle.type].toLowerCase()+' style (Ctrl+Alt+V)';
    if (!paste.disabled) paste.style.setProperty('--sample',shared.includes('fill')?copiedStyle.fill:copiedStyle.color);
    const peers=n?doc().nodes.filter(o=>o.parent===n.parent):[];
    const pos=peers.indexOf(n);
    $('back').disabled=locked||pos<=0;
    $('forward').disabled=locked||pos<0||pos===peers.length-1;
    for (const id of ['select','pan','design','preview','snap']) {
      $(id).setAttribute('aria-pressed',String(id==='preview'?preview:id==='design'?!preview:id==='snap'?prefs.snap:id===tool));
    }
    work.classList.toggle('pan',tool==='pan'||space);
    $('project-title').textContent=doc().name;
    $('frame-size').textContent=doc().width+' × '+doc().height;
    document.title=doc().name+' · PaneBloom';
  }
  function saveChange(before) {
    try {P.validate(doc());}
    catch (error) {history.doc=before;message(error.message);render();return false;}
    if (history.record(before)) persist();
    syncButtons();
    return true;
  }
  function change(fn,selectAfter=true) {
    endEdit();
    const before=clone(doc()), prev=selected;
    try {
      const next=fn(doc(),current());
      if (selectAfter && typeof next==='string') selected=next;
    } catch (error) {
      history.doc=before;
      message(error.message);
    }
    saveChange(before);
    render(selected!==prev);
  }
  function confirmAction(title,detail,action,proceed) {
    modal(title,'<p>'+esc(detail)+'</p><div class="modal-actions"><button data-do="close">Cancel</button><button class="primary" id="proceed">'+action+'</button></div>');
    dialog.querySelector('.modal-actions [data-do="close"]').focus();
    $('proceed').onclick=()=>{dialog.close();proceed();};
  }
  function swapDocument(next,fromFile=false) {
    const open=()=>{
      openDocument(next);
      if (fromFile) lastImport=JSON.stringify(next);
    };
    if (prefs.confirmReplace && doc().nodes.length) {
      confirmAction('Replace design?', 'Open “'+next.name+'” in place of “'+doc().name+'”? You can undo this while the editor stays open.', 'Replace', open);
    } else open();
  }
  function openDocument(next) {
    setLayerSearch(false);
    if (preview) setMode(false);
    change(()=>{
      history.doc=P.validate(next);
      return next.nodes[0]?.id||'';
    });
    zoomFit();drawer('');
    if(prefs.tips) message('Design opened · Undo restores the previous design');
  }
  function undo(redo=false) {
    if (preview||drag) return;
    endEdit();
    const {width,height}=doc();
    if (redo?history.redo():history.undo()) {
      if (!current()) selected='';
      if (width!==doc().width||height!==doc().height) zoomFit();
      persist();render();
    }
  }

  function stageHTML(data) {
    return data.nodes.filter(n=>!P.isHidden(data,n)).map(n=>P.layer(n,data)).join('');
  }
  function sceneContent() {
    scene.innerHTML=stageHTML(doc());
    scene.style.background=P.wallpaper(doc().background);
    P.refract(scene,doc().width,doc().height);
    scene.toggleAttribute('data-edit',!preview);
    scene.querySelectorAll('[data-pb-id]').forEach(el=>{
      const n=P.find(doc(),el.dataset.pbId);
      el.toggleAttribute('data-locked',P.isLocked(doc(),n));
      if (!preview) {
        for (const control of [el,...el.querySelectorAll('input,button')]) {
          if (control.matches('input,button')) control.tabIndex=-1;
        }
      }
    });
  }
  function syncFrame() {
    const n=current();
    for (const row of layers.children) row.classList.toggle('selected',row.dataset.row===selected);
    frame.hidden=preview || !n || P.isHidden(doc(),n);
    layers.querySelectorAll("[data-pick]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.pick===selected)));
    if (frame.hidden) return;
    const locked=P.isLocked(doc(),n);
    frame.style.cssText=`left:${n.x*zoom}px;top:${n.y*zoom}px;width:${n.w*zoom}px;height:${n.h*zoom}px`;
    frame.classList.toggle('locked',locked);
    frame.querySelectorAll('.grip').forEach(el=>el.hidden=locked);
    $('measure').textContent=locked?'Locked':n.w+' × '+n.h;
    const top=boardTop+n.y*zoom,bottom=top+n.h*zoom;
    const flip=(doc().height-n.y-n.h)*zoom<33 || bottom+33>toolsTop;
    $('measure').style.top=flip && top>=33?'-31px':'';
  }
  function fitFactor(width=doc().width,height=doc().height,limit=fitMode==='native'?1:3) {
    const pad=work.clientWidth<=600?32:84;
    // Leave the lower handles above the toolbar even on short, scaled screens.
    const inset=work.clientHeight-toolsTop;
    const vertical=preview?108:Math.max(work.clientHeight<480?100:146,2*(inset+8-14));
    return Math.max(.07,Math.min(limit,(work.clientWidth-pad)/width,(work.clientHeight-vertical)/height));
  }
  function layout() {
    toolsTop=preview?work.clientHeight:$('canvas-tools').getBoundingClientRect().top-work.getBoundingClientRect().top;
    if (!freeZoom) zoom=fitFactor();
    const w=doc().width*zoom,h=doc().height*zoom;
    const x=(work.clientWidth-w)/2+panX,y=(work.clientHeight-h)/2+panY-(preview?19:14);
    boardTop=Math.round(y);
    board.style.cssText=`width:${w}px;height:${h}px;left:${Math.round(x)}px;top:${boardTop}px`;
    $('zoom').textContent=Math.round(zoom*100)+'%';
    syncFrame();
  }
  function zoomFit(mode=prefs.canvas) {fitMode=mode;freeZoom=false;panX=panY=0;layout();}
  function zoomTo(next,cx,cy) {
    if (preview||drag) return;
    const k=Math.max(.07,Math.min(3,next));
    const bounds=work.getBoundingClientRect();
    const dx=cx===undefined?0:cx-(bounds.left+bounds.width/2);
    const dy=cy===undefined?0:cy-(bounds.top+bounds.height/2-14);
    panX=dx-(dx-panX)*k/zoom;
    panY=dy-(dy-panY)*k/zoom;
    freeZoom=true;zoom=k;layout();
  }
  function zoomSelection() {
    if (preview||drag) return;
    const bounds=P.selectionBounds(doc(),selected);
    if (!bounds) return;
    const {x,y,w,h}=bounds;
    zoom=fitFactor(w,h,3);
    freeZoom=true;
    panX=((doc().width-w)/2-x)*zoom;
    panY=((doc().height-h)/2-y)*zoom;
    drawer('');
    layout();
    work.focus({preventScroll:true});
  }
  function setLayerSearch(open) {
    if (open) {
      fileOptions(false);
      drawer('left');
    } else if (layerSearch.hidden) return;
    layerSearch.hidden=!open;
    $('find-layers').setAttribute('aria-expanded',String(open));
    if (open) {
      layerQuery.focus();
      layerQuery.select();
    } else {
      layerQuery.value='';
      drawLayers();
    }
  }
  function exitSearch(id) {
    if (id!==undefined) choose(id);
    setLayerSearch(false);
    drawer('');
    work.focus({preventScroll:true});
    layers.querySelector('.selected')?.scrollIntoView({block:'nearest'});
  }
  layerQuery.addEventListener('input',drawLayers);
  function drawLayers() {
    const row=(id,type,name,child,n,match=false)=>{
      const parent=n?.parent?P.find(doc(),n.parent):null;
      const hidden=n && P.isHidden(doc(),n),locked=n && P.isLocked(doc(),n);
      const lockLabel=esc(parent?.locked?'Locked by '+parent.name:(locked?'Unlock ':'Lock ')+name);
      const showLabel=esc(parent?.hidden?'Hidden by '+parent.name:(hidden?'Show ':'Hide ')+name);
      return `<div class="layer ${child?'child':''} ${hidden?'layer-off':''} ${id===selected?'selected':''}" data-row="${id}">
        <button class="layer-label" data-pick="${id}" ${match?'data-match':''} aria-pressed="${id===selected}" title="${esc(name)}">${icon(type)}<span class="row-name">${esc(name)}</span></button>
        ${n?`<button class="layer-action ${locked?'set':''}" data-lock="${id}" title="${lockLabel}" aria-label="${lockLabel}" ${parent?.locked?"disabled":""}>${icon(locked?'lock':'unlock')}</button>
        <button class="layer-action ${hidden?'set':''}" data-hide="${id}" title="${showLabel}" aria-label="${showLabel}" ${parent?.hidden?"disabled":""}>${icon(hidden?'hidden':'eye')}</button>`:''}
      </div>`;
    };
    const term=layerQuery.value.trim(),rows=P.layerList(doc(),term);
    const count=rows.filter(r=>r.match).length;
    $('match-count').textContent=term?String(count):'';
    $('match-status').textContent=term?count+(count===1?' matching layer':' matching layers'):'';
    let s=term?'':row('','frame','Artboard',false);
    for (const {node:n,match} of rows) s+=row(n.id,n.type,n.name,Boolean(n.parent),n,match);
    if (!doc().nodes.length||!s) s+='<p class="empty-caption">'+(term?'No matching layers':'Add a component above to begin.')+'</p>';
    layers.innerHTML=s;
  }
  function syncFontSize() {
    const note=$('font-fit'),n=current();
    if (!note||!n) return;
    const {size}=P.controlMetrics(n);
    const text=size<n.size?'Shown at '+size+' px. Enlarge the layer to use '+n.size+' px.':'';
    if (note.textContent!==text) note.textContent=text;
    note.hidden=!text;
  }
  function properties(reset=false) {
    const top=reset?0:inspector.scrollTop;
    inspector.innerHTML=P.inspector(doc(),selected);
    syncFontSize();
    inspector.scrollTop=top;
  }
  function choose(id) {
    endEdit();
    const diff=selected!==id;
    selected=id;
    syncFrame();syncButtons();
    if (diff) properties(true);
  }
  function render(reset=false) {
    const focused=document.activeElement;
    const root=layers.contains(focused)?layers:inspector.contains(focused)?inspector:null;
    const key=root && focused.matches('button:focus-visible') &&
      ['lock','hide','place','align','material','bg','pick'].find(k=>focused.dataset[k]!==undefined);
    if (!current()) selected='';
    drawLayers();properties(reset);sceneContent();layout();syncButtons();
    if (key) {
      const next=[...root.querySelectorAll('button:not(:disabled)')].find(b=>b.dataset[key]===focused.dataset[key]);
      const unlockParent=root===inspector && key==='lock';
      const fallback=unlockParent && inspector.querySelector('button[data-lock]');
      (next||fallback||work).focus({preventScroll:true});
    }
  }
  function setMode(test) {
    if (preview===test) return;
    finishDrag(true);endEdit(); drawer('');
    if (test) setLayerSearch(false);
    preview=test;
    app.classList.toggle('preview',preview);
    $('preview-note').hidden=!preview;
    tool='select';space=false;
    sceneContent();zoomFit();syncButtons();
    work.focus({preventScroll:true});
  }
  function drawer(which) {
    if (!matchMedia('(max-width:930px)').matches) which='';
    if (app.dataset.rail==='left' && which!=='left' && matchMedia('(max-width:930px)').matches) setLayerSearch(false);
    app.dataset.rail=which;
    $('shade').hidden=!which;
    document.querySelectorAll('.mobile button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.do===which)));
  }
  function toolMode(t) {tool=t;syncButtons();}
  function refreshLayerData(n) {
    if (!n) return;
    const el=scene.querySelector('[data-pb-id="'+n.id+'"]');
    if (!el) return;
    el.style.cssText=P.styleString(P.styleFor(n,doc().width));
    if (n.type==='panel') {
      el.querySelector('canvas').dataset.lens=P.lensSpec(n);
      P.refract(scene,doc().width,doc().height);
    }
  }
  function syncPaired(key,value,skip) {
    for(const el of inspector.querySelectorAll('[data-prop="'+key+'"]')) {
      if (el!==skip) {
        if (el.type==='checkbox') el.checked=value; else el.value=value;
      }
      if (el.type==='range') el.style.setProperty('--line-fill',100*(value-el.min)/(el.max-el.min)+'%');
    }
  }
  function syncGeometry() {
    const n=current();
    if (n) for(const key of ['x','y','w','h']) syncPaired(key,n[key]);
  }
  function syncLimits() {
    const n=current();
    if (!n) return;
    const limits={w:doc().width-n.x,h:doc().height-n.y,x:doc().width-n.w,y:doc().height-n.h};
    for (const [key,max] of Object.entries(limits)) {
      const field=inspector.querySelector('[data-prop="'+key+'"]');
      if (field) field.max=max;
    }
  }
  // A continuous drag, arrow hold or typing session takes one undo step.
  function endEdit(cancel=false) {
    if (!transaction) return;
    const t=transaction;transaction=null;
    if (cancel) {history.doc=t.before;render();return;}
    if (t.el?.isConnected) {
      const v=(current()||doc())[t.key];
      if (t.el.type==='checkbox') t.el.checked=v;
      else t.el.value=v;
    }
    if (t.arrow) syncLimits();
    saveChange(t.before);
  }
  function finishNudge() {
    if (transaction?.arrow) endEdit();
  }
  function nudge(n,key,event) {
    // A cancelled or interrupted hold must not restart on the next repeat.
    if (event.repeat && transaction?.arrow!==key) return;
    if (!event.repeat) {
      endEdit();
      transaction={arrow:key,before:clone(doc())};
    }
    const step=event.shiftKey?prefs.jump:1;
    const {x,y}=n;
    P.move(doc(),n.id,x+(key==='arrowright'?step:key==='arrowleft'?-step:0),
      y+(key==='arrowdown'?step:key==='arrowup'?-step:0));
    if (x===n.x && y===n.y) return;
    for (const layer of P.group(doc(),n.id)) refreshLayerData(layer);
    syncGeometry();syncFrame();
  }
  function edit(e) {
    const el=e.target,key=el.dataset.prop;
    if (!key||preview) return;
    if (transaction && transaction.el!==el) endEdit();
    const n=current();
    if (n && P.isLocked(doc(),n)) return;
    if (!transaction) transaction={el,key,before:clone(doc())};
    let value=el.type==='checkbox'?el.checked:el.value;
    if (el.hasAttribute('data-hex')) {
      if (!/^#?[\da-fA-F]{6}$/.test(value)) return;
      value='#'+value.replace('#','').toUpperCase();
    }
    if (el.type==='number'||el.type==='range') {
      if (el.value==='' || !Number.isFinite(el.valueAsNumber)) return;
      if (el.type==='number' && e.type==='input' && (el.valueAsNumber<+el.min||el.valueAsNumber>+el.max)) return;
      value=clamp(el.valueAsNumber,+el.min,+el.max);
    }
    if (el.type==='color') value=value.toUpperCase();
    if (key==='weight') value=Number(value);
    if (key==='name'&&!value.trim()) return;
    if (key==='parent') P.regroup(doc(),n.id,value);
    else if (key==='width'||key==='height') {
      history.doc=clone(transaction.before);
      P.positionFrame(doc(),key==='width'?value:doc().width,key==='height'?value:doc().height);
      zoomFit();
    } else if (key==='x'||key==='y') P.move(doc(),n.id,key==='x'?value:n.x,key==='y'?value:n.y);
    else (n||doc())[key]=value;
    syncPaired(key,(n||doc())[key],el);
    if (['size','icon','text','altText','name','w','h','border'].includes(key)) syncFontSize();
    if (key==='name'||key==='parent'||(!layerSearch.hidden && (key==='text'||key==='altText'))) drawLayers();
    if (n?.type==='panel') {
      const kind=P.materialKind(n);
      document.querySelectorAll('[data-material]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.material===kind)));
    }
    if (n && ['opacity','radius','blur','lens','border','borderOpacity','borderColor','color','fill','shadow','size','weight','value'].includes(key)) {
      refreshLayerData(n);
      if (key==='value') {
        const c=scene.querySelector('[data-pb-id="'+n.id+'"]');
        if(c) {c.querySelector('output').textContent=value+'%';c.querySelector('input').value=value;}
      }
    } else sceneContent();
    syncFrame();syncButtons();
  }
  inspector.addEventListener('input',edit);
  inspector.addEventListener('change',e=>{
    if (!e.target.dataset.prop) return;
    edit(e); endEdit();
    if (e.target.dataset.prop==='parent') {
      const refocus=document.activeElement===e.target;
      properties();
      if (refocus) inspector.querySelector('[data-prop="parent"]')?.focus({preventScroll:true});
      return;
    }
    if (current() && ['w','h','radius'].includes(e.target.dataset.prop)) {
      const n=current();
      for (const field of inspector.querySelectorAll('[data-prop="radius"]')) field.max=P.radiusLimit(n);
      syncPaired('radius',n.radius);
    }
    if (['width','height','w','h','x','y'].includes(e.target.dataset.prop)) syncLimits();
  });
  inspector.addEventListener('focusout',()=>endEdit());

  const point=e=>{
    const r=board.getBoundingClientRect();
    return {x:(e.clientX-r.left)/zoom,y:(e.clientY-r.top)/zoom};
  };
  function add(type,x,y) {
    if (preview) return;
    change(d=>P.insert(d,type,x??d.width/2,y??d.height/2,prefs.autoGroup));
    drawer('');
  }
  function startDrag(e,action) {
    drag={...action,pointer:e.pointerId,cx:e.clientX,cy:e.clientY};
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  work.addEventListener('pointerdown',e=>{
    if (drag||preview||e.button>1||e.target.closest('#canvas-tools,#framebar')) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    work.focus({preventScroll:true});
    if (tool==='pan'||space||e.button===1) {
      work.classList.add('panning');
      startDrag(e,{kind:'pan',x:panX,y:panY});
      return;
    }
    const edge=e.target.dataset.edge;
    const hit=e.target.closest('[data-pb-id]');
    const id=edge?selected:hit?.dataset.pbId||'';
    choose(id);
    const n=current();
    if (n && !P.isLocked(doc(),n)) {
      startDrag(e,{kind:edge?'resize':'move',id,edge,before:clone(doc()),node:clone(n)});
    }
  });
  $('palette').addEventListener('pointerdown',e=>{
    const tile=e.target.closest('[data-add]');
    if (!tile||e.button!==0||drag) return;
    document.activeElement?.blur();
    startDrag(e,{kind:'insert',type:tile.dataset.add});
  });
  $('palette').addEventListener('click',e=>{
    const tile=e.target.closest('[data-add]');
    if (tile && e.detail===0) add(tile.dataset.add);
  });
  work.addEventListener('pointerover',e=>{
    const h=e.target.closest('[data-pb-id]');
    if (h && !drag && !preview && h.dataset.pbId!==selected && tool==='select' && !space) h.dataset.over='';
  });
  work.addEventListener('pointerout',e=>{e.target.closest('[data-pb-id]')?.removeAttribute('data-over');});
  work.addEventListener('wheel',e=>{
    if (preview||drag || e.target.closest('.canvas-tools')) return;
    e.preventDefault();
    zoomTo(zoom*Math.exp((prefs.reverseWheel?1:-1)*e.deltaY*.0016),e.clientX,e.clientY);
  },{passive:false});
  function nearest(n,axis,delta) {
    const size=axis==='x'?'w':'h';
    const bound=axis==='x'?doc().width:doc().height;
    const candidates=[0,bound/2,bound];
    for (const other of doc().nodes) {
      if (other.id===n.id || other.parent===n.id || P.isHidden(doc(),other)) continue;
      for(const anchor of [0,.5,1]) candidates.push(other[axis]+other[size]*anchor);
    }
    const anchors=drag.kind==='move'?[0,.5,1]:[axis==='x'?Number(drag.edge.includes('e')):Number(drag.edge.includes('s'))];
    let best=prefs.tolerance/zoom,target=null,adjusted=delta;
    for(const anchor of anchors) {
      const pos=n[axis]+delta+n[size]*anchor;
      for(const stop of candidates) {
        if(Math.abs(stop-pos)<best) {
          target=stop;
          adjusted=delta+stop-pos;
          best=Math.abs(stop-pos);
        }
      }
    }
    if (target!==null) {
      const guide=axis==='x'?$('gx'):$('gy');
      guide.hidden=false;
      guide.style[axis==='x'?'left':'top']=target*zoom+'px';
    }
    return adjusted;
  }
  function dragMove(e) {
    if (!drag||e.pointerId!==drag.pointer) return;
    const dx=e.clientX-drag.cx,dy=e.clientY-drag.cy;
    if (Math.hypot(dx,dy)<3 && !drag.moved) return;
    drag.moved=true;
    if (drag.kind==='insert') {
      if (!drag.ghost) {
        const n=P.newNode(drag.type,'ghost');
        const g=document.createElement('div');
        g.id='ghost';g.textContent=P.typeNames[n.type];
        g.style.width=n.w*zoom+'px';g.style.height=n.h*zoom+'px';
        g.style.transform='translate(-50%,-50%)';
        document.body.append(g);
        drag.ghost=g;
      }
      const g=drag.ghost;g.style.left=e.clientX+'px';g.style.top=e.clientY+'px';
      return;
    }
    if (drag.kind==='pan') {
      panX=drag.x+dx;panY=drag.y+dy;
      layout();return;
    }
    const {node:n,id,edge,before}=drag;
    $('gx').hidden=$('gy').hidden=true;
    let mx=dx/zoom,my=dy/zoom;
    if (prefs.snap&&!e.altKey) {
      if (!edge || /[we]/.test(edge)) mx=nearest(n,'x',mx);
      if (!edge || /[ns]/.test(edge)) my=nearest(n,'y',my);
    }
    if (drag.kind==='move') {
      P.move(doc(),id,n.x+mx,n.y+my);
      for (const c of P.group(doc(),id)) refreshLayerData(c);
    } else {
      const now=P.find(doc(),id);
      Object.assign(now,P.find(before,id));
      P.resize(doc(),now,edge,mx,my);
      refreshLayerData(now);syncFontSize();
    }
    syncGeometry();syncFrame();
  }
  function finishDrag(cancel,e) {
    const action=drag;
    if (!action || (e && e.pointerId!==action.pointer)) return;
    drag=null;work.classList.remove('panning');
    $('gx').hidden=$('gy').hidden=true;
    if (action.kind==='insert') {
      action.ghost?.remove();
      if (!cancel) {
        const p=point(e);
        if (!action.moved) add(action.type);
        else if(p.x>=0 && p.x<=doc().width && p.y>=0 && p.y<=doc().height) add(action.type,p.x,p.y);
      }
    } else if (action.before) {
      if(cancel) {history.doc=action.before;render();}
      else if(action.moved) {saveChange(action.before);properties();}
    } else if (cancel) {panX=action.x;panY=action.y;layout();}
  }
  document.addEventListener('pointermove',dragMove);
  document.addEventListener('pointerup',e=>finishDrag(false,e));
  document.addEventListener('pointercancel',e=>finishDrag(true,e));
  document.addEventListener('lostpointercapture',e=>finishDrag(true,e));
  document.addEventListener('pointerdown',finishNudge,true);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) finishNudge();});
  window.addEventListener('blur',()=>{space=false;finishNudge();finishDrag(true);syncButtons();});
  function toggleFlag(id,key) {
    change(d=>{
      const n=P.find(d,id);
      if (n && !P.find(d,n.parent)?.[key]) n[key]=!n[key];
    });
  }
  function copyStyle() {
    if (preview || drag || !current() || P.isHidden(doc(),current())) return;
    endEdit();
    copiedStyle=P.copyStyle(current());
    syncButtons();
    if (copiedStyle && prefs.tips) message(P.typeNames[copiedStyle.type]+' style copied');
  }
  function pasteStyle() {
    if (preview || drag || !P.canPasteStyle(doc(),selected,copiedStyle)) return;
    let applied=false;
    change(doc=>{applied=P.pasteStyle(doc,selected,copiedStyle);});
    if (prefs.tips) message(applied?'Style applied · Undo to restore':'Style already matches');
  }
  function mutate(action) {
    const n=current();
    if (!n||preview||P.isLocked(doc(),n)) return;
    if (action==='duplicate') change(d=>P.duplicate(d,n.id));
    if (action==='forward'||action==='back') change(d=>P.reorder(d,n.id,action==='forward'?1:-1));
    if (action==='delete') {
      const erase=()=>{
        change(d=>{P.remove(d,n.id);return n.parent;});
        if(prefs.tips) message('Layer removed · Undo to restore');
      };
      const children=P.group(doc(),n.id).filter(item=>item.id!==n.id);
      const locked=children.filter(item=>item.locked).length;
      if(children.length && (prefs.confirmDelete || locked)) {
        const count=children.length;
        const detail='Remove “'+n.name+'” and '+count+' nested '+(count===1?'layer':'layers')+'? '+
          (locked?'This includes '+locked+' locked '+(locked===1?'layer. ':'layers. '):'')+
          'You can undo this action.';
        confirmAction('Delete panel?',detail,'Delete',erase);
      } else erase();
    }
  }

  function fileOptions(show) {
    fileMenu.hidden=!show;
    $('file-button').setAttribute('aria-expanded',String(show));
  }
  function modal(title,html,wide=false) {
    fileOptions(false);
    dialog.classList.toggle('large',wide);
    $('dialog-title').textContent=title;
    $('dialog-content').innerHTML=html;
    if (!dialog.open) dialog.showModal();
  }
  function rename() {
    modal('Rename design',`<input class="rename-field" id="rename" aria-label="Design name" maxlength="64" value="${esc(doc().name)}" autocomplete="off">
      <div class="modal-actions"><button data-do="close">Cancel</button><button class="primary" data-do="apply-rename">Rename</button></div>`);
    $('rename').select();
  }
  function templates() {
    modal('Start a design','<div class="choose">'+Object.entries(P.samples).map(([key,fn])=>{
      const s=fn(),title=key==='blank'?'Blank artboard':s.name;
      return `<button class="template" data-sample="${key}" aria-label="${title}">
        <span class="pb-scene" style="aspect-ratio:720 / 536;background:${esc(P.wallpaper(s.background))}" inert></span>
        <span class="template-title">${title}<small>720 × 536</small></span>
      </button>`;
    }).join('')+'</div><p class="smallnote">Opening a design replaces this canvas. Undo brings it back.</p>',true);
    for (const el of dialog.querySelectorAll('[data-sample]')) {
      // Avoid interactive controls nested in a template button.
      const mini=el.querySelector('.pb-scene');
      if (el.dataset.sample==='blank') {
        mini.style.display='grid';mini.style.placeItems='center';
        mini.innerHTML=icon('plus',24);
      } else {
        const fragment=document.createElement('template');
        fragment.innerHTML=stageHTML(P.samples[el.dataset.sample]());
        for(const btn of fragment.content.querySelectorAll('button')) {
          const span=document.createElement('span');
          span.className=btn.className;
          span.style.cssText=btn.style.cssText;
          for(const attr of ['aria-checked','aria-pressed']) if(btn.hasAttribute(attr)) span.setAttribute(attr,btn.getAttribute(attr));
          span.innerHTML=btn.innerHTML;btn.replaceWith(span);
        }
        mini.append(fragment.content);
      }
    }
  }
  function download(name,body,mime) {
    const url=URL.createObjectURL(new Blob([body],{type:mime+';charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);
    link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  function saveFile() {
    endEdit();
    const d=P.validate(doc());
    lastDownload=JSON.stringify(d);
    download(P.fileName(d)+'.panebloom.json',JSON.stringify(d,null,2)+'\n','application/json');
  }
  function draftOptions(warning='') {
    const state=drafts.review(doc());
    const stored=drafts.decode(state.raw);
    const hasDraft=typeof state.raw==='string';
    const same=state.kind==='saved';
    const verified=!['outdated','uncertain','blocked'].includes(state.kind);
    const describe=d=>{
      const scale=Math.min(92/d.width,64/d.height);
      const shot=`width:${d.width*scale}px;height:${d.height*scale}px;background:${P.wallpaper(d.background)}`;
      return `<div class="draft-design">
        <span class="draft-name"><strong>${esc(d.name)}</strong>
          <small>${d.width} × ${d.height} · ${d.nodes.length} ${d.nodes.length===1?'layer':'layers'}</small></span>
        <div class="draft-preview" aria-hidden="true" inert>
          <div class="pb-scene" style="${esc(shot)}">${stageHTML(d)}</div>
        </div>
      </div>`;
    };
    let note=prefs.autosave?'Edits are saved in this browser.':'Autosave is off. Saving a file keeps a separate copy.';
    if (state.kind==='blocked') note='Browser storage is unavailable. Save the current design as a file.';
    else if (state.kind==='uncertain') note='The last save could not be verified. Download the available copies before reopening the editor.';
    else if (state.kind==='outdated') note='This copy and its draft check disagree. Download your work and reopen the editor. If the warning persists, close other tabs and reset the check.';
    else if (state.kind==='failed') note='The last save failed. Save a file before closing this tab.';
    else if (hasDraft && !stored) note='This browser has a draft that PaneBloom cannot read. You can download the original data before replacing it.';
    else if (state.kind==='changed') note=hasDraft?
      'A different draft was saved outside this tab. Download a copy before switching if you want to keep both.':
      'The local draft was removed outside this tab. You can save this version as a new draft.';
    else if (state.kind==='pending' && prefs.autosave) note='The next edit will update the local draft.';
    modal('Local draft',`
      <p>${esc(note)}</p>
      ${warning?`<p class="draft-warning" role="alert">${esc(warning)}</p>`:''}
      <section class="draft-copy"><h3>Current tab</h3>${describe(doc())}
        <button class="soft" id="save-current">${icon('save',15)} Save design file</button>
      </section>
      ${hasDraft&&!same?`<section class="draft-copy"><h3>${state.kind==='uncertain'?'Before the last save':'Stored in this browser'}</h3>
        ${stored?describe(stored):'<strong>Unreadable draft</strong>'}
        <div class="draft-buttons"><button class="soft" id="save-stored">${icon('download',15)} Download copy</button>
        ${stored&&verified?'<button class="soft" id="open-stored">Open draft</button>':''}</div>
      </section>`:''}
      <div class="modal-actions"><button data-do="close">Close</button>
        ${state.kind==='outdated'?'<button class="soft" id="repair-draft">Reset draft check</button>':''}
        ${same||!verified?'':`<button class="primary" id="replace-draft">${hasDraft?'Replace local draft':'Save local draft'}</button>`}
      </div>`);
    $('save-current').onclick=saveFile;
    if ($('save-stored')) $('save-stored').onclick=()=>{
      // A Blob encodes lone UTF-16 surrogates as replacement characters. An
      // escaped JSON string lets a recovery tool restore even those code units.
      if (/[\uD800-\uDFFF]/u.test(state.raw)) {
        download('PaneBloom-draft-backup.json',JSON.stringify(state.raw),'application/json');
        return;
      }
      const name=stored?P.fileName(stored)+'-stored.panebloom.json':'PaneBloom-draft-backup.txt';
      download(name,state.raw,stored?'application/json':'text/plain');
    };
    const refresh=()=>draftOptions('The saved copy changed again. Review it before continuing.');
    if ($('open-stored')) $('open-stored').onclick=()=>confirmAction('Open the stored draft?',
      'This replaces the canvas in this tab. Undo brings the previous design back.', 'Open draft', ()=>{
        const next=drafts.restore(state);
        if (!next) return refresh();
        openDocument(next);
        draftStatus();
      });
    if ($('repair-draft')) $('repair-draft').onclick=()=>confirmAction('Reset the draft check?',
      'Save your copies and close other tabs first. This updates the browser’s record of the stored copy without replacing either design.',
      'Reset check',async()=>{
        const result=await drafts.repair(state);
        draftStatus();
        if (dialog.open||$('preferences').open) return;
        if (result.kind==='repaired') draftOptions('Draft check reset. Review the copies before choosing one.');
        else if (result.kind==='blocked') draftOptions('The browser could not update its draft check.');
        else refresh();
      });
    if ($('replace-draft')) $('replace-draft').onclick=()=>{
      const save=async()=>{
        const original=$('dialog-content').firstElementChild;
        const result=await storeDraft(state);
        if (!result) return;
        if ($('dialog-content').firstElementChild!==original || $('preferences').open) return;
        if (result.kind==='stale') return refresh();
        if (result.kind==='outdated'||result.kind==='uncertain') return draftOptions();
        if (result.kind!=='saved') return draftOptions('Could not finish saving. Download the available copies to keep them.');
        dialog.close();
        message('Local draft saved');
      };
      if (!hasDraft) return save();
      confirmAction('Replace the local draft?',
        'The current tab will replace the stored copy. Download the stored copy first if you want to keep it.',
        'Replace draft',save);
    };
  }
  $('open-file').addEventListener('change',async e=>{
    const file=e.target.files?.[0];
    if (!file) return;
    e.target.value='';
    try {
      if (file.size>P.limits.maxFile) throw new Error('Choose a design file up to 512 KB.');
      const raw=await file.arrayBuffer();
      const parsed=P.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
      swapDocument(parsed,true);
    } catch(error) {message(error.message||'Could not open that design file.');}
  });
  function exportDialog() {
    endEdit();
    const d=P.exportable(doc());
    modal('Export code',`<div class="format-tabs">${Object.entries(P.targets).map(([k,v])=>
      `<button data-format="${k}">${v.label}</button>`).join('')}</div>
      <p class="disclosure" id="output-help"></p><div class="code-area">
        <div class="code-bar"><span class="summary-label" id="out-name"></span><button class="soft" data-do="copy" id="copy">${icon('copy',14)} Copy</button></div>
        <pre tabindex="0" id="source"></pre></div>
      <div class="export-bottom"><span>${d.nodes.length} visible layers · ${d.width} × ${d.height}</span>
        <button class="primary" data-do="download">${icon('download')} Download file</button>
      </div>`,true);
    setFormat(prefs.format);
  }
  function setFormat(key) {
    format=key;
    dialog.querySelectorAll('[data-format]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.format===key)));
    $('output-help').textContent=P.targets[key].description;
    $('out-name').textContent=(key==='react'?'PaneBloomView':P.fileName(doc()))+P.targets[key].ext;
    $('source').textContent=P.generate(doc(),key);
    $('source').scrollTo(0,0);
    $('copy').innerHTML=icon('copy',14)+' Copy';
  }
  async function copy() {
    const source=$('source'),btn=$('copy');
    try {
      await navigator.clipboard.writeText(source.textContent);
      btn.innerHTML=icon('check',14)+' Copied';
    } catch {
      const range=document.createRange();
      range.selectNodeContents(source);
      const selection=window.getSelection();
      selection.removeAllRanges();selection.addRange(range);
      btn.textContent='Press Ctrl+C';
    }
  }
  const actions={
    select:()=>toolMode('select'),pan:()=>toolMode('pan'),snap:()=>{updateSetting('snap',!prefs.snap);if(prefs.tips)message(prefs.snap?'Snapping on':'Snapping off');},
    'zoom-in':()=>zoomTo(zoom*1.2),'zoom-out':()=>zoomTo(zoom/1.2),'zoom-reset':()=>{panX=panY=0;zoomTo(1);},
    fit:()=>zoomFit('fit'),settings,undo:()=>undo(),redo:()=>undo(true),design:()=>setMode(false),preview:()=>setMode(true),
    'copy-style':copyStyle,'paste-style':pasteStyle,
    'find-layers':()=>layerSearch.hidden?setLayerSearch(true):exitSearch(),
    'zoom-selection':zoomSelection,
    reset:sceneContent,menu:()=>fileOptions(fileMenu.hidden),frame:()=>{choose('');drawer('right');},
    left:()=>drawer(app.dataset.rail==='left'?'':'left'),right:()=>drawer(app.dataset.rail==='right'?'':'right'),
    'close-rail':()=>drawer(''),close:()=>dialog.close(),open:()=>$('open-file').click(),
    blank:()=>swapDocument(P.samples[prefs.start]()),save:saveFile,drafts:draftOptions,export:exportDialog,templates,help,rename,copy,
    'apply-rename':()=>{
      const value=$('rename').value.trim();
      if (value) {dialog.close();change(d=>{d.name=value;});}
      else $('rename').focus();
    },
    download:()=>download($('out-name').textContent,$('source').textContent,P.targets[format].mime)
  };
  document.addEventListener('click',e=>{
    const el=e.target.closest('button,[data-do]');
    if (!e.target.closest('.file-button')) {
      if (fileMenu.contains(e.target)) $('file-button').focus();
      fileOptions(false);
    }
    if (!el || el.disabled || drag) return;
    const d=el.dataset, key=d.do;
    if (key) {
      if(key!=='menu') endEdit();
      if (Object.hasOwn(actions,key)) actions[key]();else mutate(key);
    } else if (d.pick!==undefined) {
      if (!layerSearch.hidden) exitSearch(d.pick);
      else {choose(d.pick);drawer('');}
    } else if(d.lock) toggleFlag(d.lock,'locked');
    else if(d.hide) toggleFlag(d.hide,'hidden');
    else if(d.sample) {dialog.close();swapDocument(P.samples[d.sample]());}
    else if(d.material) change((doc,n)=>{Object.assign(n,P.materials[d.material]);});
    else if(d.place && !preview && inspector.contains(el)) change(doc=>P.alignLayer(doc,selected,d.place));
    else if(d.align) change((doc,n)=>{n.align=d.align;});
    else if(d.bg) change(doc=>{doc.background=d.bg;});
    else if(d.format) {setFormat(d.format);if(prefs.remember)updateSetting('format',d.format);}
  });
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog) return;
    const rect=dialog.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom) dialog.close();
  });
  scene.addEventListener('dblclick',e=>{
    if (preview || !current() || P.isLocked(doc(),current())) return;
    drawer('right');
    const input=inspector.querySelector('[data-prop="text"]')||inspector.querySelector('[data-prop="name"]');
    input?.focus();input?.select();
  });
  document.addEventListener('keydown',e=>{
    const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
    // Repeats from an earlier arrow may arrive while a different arrow is down.
    if (transaction?.arrow && key!==transaction.arrow && key!=='escape' && key!=='shift' &&
        !(e.repeat && key.startsWith('arrow'))) finishNudge();
    if ($('preferences').open||e.isComposing) return;
    if (dialog.open) {
      if (e.key==='Enter' && e.target.id==='rename') actions['apply-rename']();
      return;
    }
    if (key==='escape' && e.repeat) {e.preventDefault();return;}
    if (ctrl&&key===','&&!drag) {e.preventDefault();endEdit();settings();return;}
    if (!layerSearch.hidden && !drag && !ctrl && !e.altKey && !e.shiftKey &&
        (e.target===layerQuery || layers.contains(e.target)) && (key==='arrowup'||key==='arrowdown')) {
      e.preventDefault();
      const matches=[...layers.querySelectorAll('button[data-match]')];
      const source=e.target.closest('[data-row]')?.querySelector('[data-pick]');
      const at=matches.indexOf(source);
      const next=key==='arrowdown'?at+1:(at<0?matches.length:at)-1;
      (matches[next]||layerQuery).focus();
      return;
    }
    if (e.target===layerQuery && key==='enter'&&!drag) {
      e.preventDefault();
      const first=layers.querySelector('button[data-match]');
      if (first) exitSearch(first.dataset.pick);
      return;
    }
    if (key==='escape') {
      if (drag) finishDrag(true);
      else if(transaction) {endEdit(true);work.focus();}
      else if(!fileMenu.hidden) fileOptions(false);
      else if(!layerSearch.hidden) {e.preventDefault();exitSearch();}
      else if(app.dataset.rail) drawer('');
      else if(preview) setMode(false);
      else {choose('');work.focus();}
      return;
    }
    // The focused search result can differ from the layer selected on the canvas.
    if (!layerSearch.hidden && $('left').contains(e.target) && e.target!==layerQuery) {
      if (key==='delete'||key==='backspace'||key.startsWith('arrow')||(!ctrl && key==='l')) {
        e.preventDefault();
        layerQuery.focus();
        return;
      }
      if (ctrl && key==='d') e.preventDefault();
      if (!(ctrl&&['s','o'].includes(key))) return;
    }
    if (e.target.matches('input,select,textarea')) {
      if (key==='enter' && e.target.tagName==='INPUT' && inspector.contains(e.target)) e.target.blur();
      if (!(ctrl&&['s','o'].includes(key))) return;
      e.target.blur();
    }
    if(drag) return;
    if(ctrl) {
      if (e.altKey) {
        if (preview || e.shiftKey || e.getModifierState('AltGraph') || !['c','v'].includes(key)) return;
        e.preventDefault();
        if (!e.repeat) (key==='c'?copyStyle:pasteStyle)();
        return;
      }
      if (key==='s') saveFile();
      else if(key==='o') $('open-file').click();
      else if(key==='e'&&e.shiftKey) exportDialog();
      else if(!preview && key==='d') mutate('duplicate');
      else if(key==='z') undo(e.shiftKey);
      else if(key==='y') undo(true);
      else return;
      e.preventDefault();return;
    }
    if (key==='p' && !e.repeat) {setMode(!preview);e.preventDefault();return;}
    if (preview) return;
    if (key===' ' && e.target.matches('button')) return;
    const n=current();
    if (key===' ') {space=true;syncButtons();}
    else if (key==='v') toolMode('select');
    else if (key==='h') toolMode('pan');
    else if (key==='s') actions.snap();
    else if (key==='l'&&!e.altKey) setLayerSearch(true);
    else if (key==='2'&&!e.altKey) zoomSelection();
    else if (key==='1') actions['zoom-reset']();
    else if (key==='0') zoomFit('fit');
    else if (key==='+'||key==='=') actions['zoom-in']();
    else if (key==='-') actions['zoom-out']();
    else if (key==='?') help();
    else if (key==='delete'||key==='backspace') mutate('delete');
    else if (key==='['||key===']') mutate(key==='['?'back':'forward');
    else if (key.startsWith('arrow') && n && !P.isLocked(doc(),n)) nudge(n,key,e);
    else return;
    e.preventDefault();
  });
  document.addEventListener('keyup',e=>{
    if (transaction?.arrow===e.key.toLowerCase()) finishNudge();
    if(e.key===' '){space=false;syncButtons();}
  });
  new ResizeObserver(()=>{if(!matchMedia('(max-width:930px)').matches)drawer('');layout();}).observe(work);
  window.addEventListener('beforeunload',e=>{
    const body=JSON.stringify(doc());
    if (body===lastDownload || body===lastImport) return;
    // A different tab may have replaced the draft before its storage event
    // arrives. A queued write can also change the stored copy after undo.
    if (!pendingSave) {
      const state=drafts.inspect(doc());
      if (body===starter || state.kind==='saved' || (state.kind==='changed' && state.raw===body)) return;
    }
    e.preventDefault();
    e.returnValue=true;
  });
  window.addEventListener('pagehide',()=>{if(!drag)endEdit();});
  P.bind(scene);
  render();
  persist();
})();
