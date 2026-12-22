(() => {
  'use strict';
  const P=globalThis.PB, esc=P.esc, icon=P.icon;
  const cap=v=>v[0].toUpperCase()+v.slice(1);
  const box=(title,body,action='')=>`<section class="group"><header><h3>${title}</h3>${action}</header>${body}</section>`;
  const pair=(a,b)=>`<div class="pair">${a}${b}</div>`;
  const field=(name,label,spec)=>`<div class="prop"><span>${label}</span>${spec}</div>`;
  const select=(n,k,label,values)=>field(k,label,
    `<select aria-label="${label}" data-prop="${k}">${values.map(o=>{
      const [v,t]=Array.isArray(o)?o:[o,cap(String(o))];
      return `<option value="${esc(v)}" ${n[k]===v?'selected':''}>${esc(t)}</option>`;
    }).join('')}</select>`);
  const words=(n,k,label)=>field(k,label,`<input aria-label="${label}" type="text" maxlength="256" data-prop="${k}" value="${esc(n[k])}" autocomplete="off">`);
  const bool=(n,k,label)=>field(k,label,`<input type="checkbox" aria-label="${label}" data-prop="${k}" ${n[k]?'checked':''}>`);
  const num=(n,k,short,label,min,max,suffix='')=>`<label class="num"><span>${short}</span><input type="number" aria-label="${label}" data-prop="${k}" value="${n[k]}" min="${min}" max="${max}" step="1"><span>${suffix}</span></label>`;
  const range=(n,k,label,max=100,unit='%',min=0)=>field(k,label,`<div class="ranger">
    <input aria-label="${label}" type="range" min="${min}" max="${max}" step="1" value="${n[k]}" data-prop="${k}" style="--line-fill:${100*(n[k]-min)/(max-min)}%">
    ${num(n,k,'',label+' value',min,max,unit)}</div>`);
  const color=(n,k,label)=>field(k,label,`<div class="color-entry">
    <input type="color" data-prop="${k}" aria-label="${label} color" title="Choose color" value="${n[k]}">
    <input type="text" data-prop="${k}" data-hex maxlength="7" spellcheck="false" aria-label="${label} hex" value="${n[k]}">
    </div>`);

  P.materials={
    liquid:{fill:'#252343',opacity:43,blur:23,lens:64,border:1,borderColor:'#FFFFFF',borderOpacity:38,shadow:52},
    frost:{lens:0,fill:'#F1F0FF',opacity:22,blur:18,border:1,borderColor:'#FFFFFF',borderOpacity:56,shadow:38},
    smoke:{lens:0,fill:'#252343',opacity:43,blur:23,border:1,borderColor:'#FFFFFF',borderOpacity:38,shadow:52},
    solid:{lens:0,fill:'#262539',opacity:100,blur:0,border:0,borderColor:'#FFFFFF',borderOpacity:35,shadow:22}
  };
  P.radiusLimit=n=>{
    const half=Math.min(n.w,n.h)/2;
    // An odd-sized button needs the next integer for a fully rounded end.
    const round=n.type==='panel'?Math.floor:Math.ceil;
    return Math.min(240,Math.max(n.radius,round(half)));
  };
  P.materialKind=n=>Object.keys(P.materials).find(key=>Object.entries(P.materials[key]).every(([f,v])=>n[f]===v));
  function artControls(doc) {
    return box('Artboard',`<div class="paper-list">${P.backgrounds.map(k=>`<button type="button" class="paper-swatch" data-bg="${k}" title="${cap(k)}" aria-label="${cap(k)} background" aria-pressed="${doc.background===k}" style="background:${esc(P.wallpaper(k))}"></button>`).join('')}</div>`,
      `<button class="mini-link" data-do="frame">${doc.width} × ${doc.height}</button>`);
  }
  function align(n) {
    return field('align','Align',`<div class="align-set">${['left','center','right'].map(key=>
      `<button data-align="${key}" aria-label="Align ${key}" title="Align ${key}" aria-pressed="${n.align===key}">${icon('align'+key)}</button>`).join('')}</div>`);
  }

  function placement(doc,n) {
    if (P.isHidden(doc,n)) return '';
    const target=n.parent?'panel':'artboard';
    const directions=[
      ['left','Align left'],['center','Center horizontally'],['right','Align right'],
      ['top','Align top'],['middle','Center vertically'],['bottom','Align bottom']
    ];
    return `<div class="placement" role="group" aria-label="Align layer within ${target}">${directions.map(([key,action])=>{
      const label=action+' within '+target;
      return `<button type="button" data-place="${key}" title="${label}" aria-label="${label}">${icon('place'+key,16)}</button>`;
    }).join('')}</div>`;
  }

  P.inspector=(doc,id)=>{
    const n=P.find(doc,id);
    const name=`<section class="group"><div class="name-field">${icon(n?.type||'frame')}<input type="text" data-prop="name" aria-label="${n?'Layer name':'Design name'}" value="${esc((n||doc).name)}" maxlength="64" spellcheck="false" autocomplete="off"></div></section>`;
    if (!n) return name+box('Size',pair(num(doc,'width','W','Artboard width',240,2400),num(doc,'height','H','Artboard height',240,2400))+
      '<footer>Resizing keeps controls at their current size and brings them inside the artboard.</footer>')+
      artControls(doc)+box('Design file',`<button class="soft" data-do="open">${icon('open')} Open design</button>
      <button class="soft" data-do="save">${icon('save')} Save design</button>
      <button class="soft" data-do="templates">${icon('grid')} Browse templates</button>`);
    const locked=P.isLocked(doc,n);
    const parents=doc.nodes.filter(p=>p.type==='panel');
    const [mw,mh]=P.mins[n.type];
    const lock=`<button class="icon small" title="${locked?'Unlock':'Lock'} layer" aria-label="${locked?'Unlock':'Lock'} layer" data-lock="${n.id}">${icon(locked?'lock':'unlock')}</button>`;
    if (locked) {
      const source=n.parent && P.find(doc,n.parent).locked?P.find(doc,n.parent):n;
      return `<section class="group"><header>${icon('lock')}<span class="summary-label">${esc(n.name)}</span></header>
        <button class="soft" data-lock="${source.id}">Unlock ${source===n?'layer':'parent panel'}</button></section>`+artControls(doc);
    }
    const geometry=box('Layout',
      pair(num(n,'x','X','X position',0,doc.width-n.w),num(n,'y','Y','Y position',0,doc.height-n.h))+
      pair(num(n,'w','W','Width',mw,doc.width-n.x),num(n,'h','H','Height',mh,doc.height-n.y))+
      placement(doc,n),lock);
    let out=name+geometry;
    if (n.type!=='panel') {
      let content=words(n,'text',n.type==='input'?'Value':'Label');
      if (['input','button'].includes(n.type)) content+=words(n,'altText',n.type==='input'?'Hint':'On label');
      if (n.type!=='input') content+=select(n,'icon','Icon',P.icons);
      if (n.type==='slider') content+=range(n,'value','Value');
      if (['switch','button'].includes(n.type)) content+=bool(n,'on','Starts on');
      out+=box(P.typeNames[n.type],content);
      out+=box('Typography',pair(num(n,'size','Aa','Font size',10,80,'px'),
        `<select data-prop="weight" aria-label="Font weight">${['Regular','Medium','Semibold','Bold'].map((k,i)=>`<option value="${400+i*100}" ${n.weight===400+i*100?'selected':''}>${k}</option>`).join('')}</select>`)+
        color(n,'color','Text')+(!['slider','switch'].includes(n.type)?align(n):'')+
        '<footer id="font-fit" role="status" hidden></footer>');
    }
    if (n.type==='panel') {
      const style=P.materialKind(n);
      out+=box('Material',`<div class="styles">${Object.keys(P.materials).map(k=>`<button data-material="${k}" aria-pressed="${style===k}"><i class="material ${k}"></i>${cap(k)}</button>`).join('')}</div>`+
        color(n,'fill','Tint')+range(n,'opacity','Opacity')+range(n,'blur','Blur',48,'px')+range(n,'lens','Lens')+range(n,'radius','Corners',P.radiusLimit(n),'px'));
    } else if (n.type!=='text') {
      const flat=['slider','switch'].includes(n.type);
      out+=box(flat?'Track':'Surface',color(n,'fill',flat?'Accent':'Fill')+range(n,'opacity','Opacity')+
          (flat?'':range(n,'radius','Corners',P.radiusLimit(n),'px')+range(n,'blur','Blur',48,'px')));
    }
    if (n.type==='button'||n.type==='switch') out+=box('Interaction',select(n,'motion','Motion',P.motions)+
      '<footer>Preview the toggle and motion with P.</footer>');
    if (['panel','input','button'].includes(n.type)) {
      out+=box('Edge & depth',range(n,'border','Outline',4,'px')+color(n,'borderColor','Stroke')+
      range(n,'borderOpacity','Opacity')+range(n,'shadow','Shadow'));
    }
    if (parents.length && n.type!=='panel') out+=box('Layer',select(n,'parent','Parent',[['','Artboard'],...parents.filter(p=>!p.locked&&!p.hidden||p.id===n.parent).map(p=>[p.id,p.name])]));
    return out+artControls(doc);
  };
})();
