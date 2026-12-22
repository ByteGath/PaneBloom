// The editor and all four exporters share this small, explicit data model.
(() => {
  'use strict';
  const PB = globalThis.PB ??= {};
  const types = ['panel', 'text', 'button', 'input', 'slider', 'switch'];
  const typeNames = {panel:'Panel', text:'Text', button:'Button', input:'Input', slider:'Slider', switch:'Switch'};
  const icons = ['none','mixer','gamepad','mic','volume','headphones','record','play','moon','sun','bolt','check','star'];
  const backgrounds = ['iris','lagoon','ember','midnight','paper'];
  const motions = ['none','lift','glow','press'];
  const limits = {maxNodes:100, maxFile:512*1024, minFrame:240, maxFrame:2400};
  const mins = {
    panel:[48,40], text:[20,16], button:[60,26], input:[82,30], slider:[108,40], switch:[86,30]
  };
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.round(n)));
  const clone = value => JSON.parse(JSON.stringify(value));
  const defaults = {
    panel:  {w:312,h:228,text:'',fill:'#23203E',opacity:49,border:1,borderOpacity:38,blur:24,radius:26,shadow:42},
    text:   {w:208,h:38,text:'New heading',opacity:0,size:24,weight:600},
    button: {w:194,h:48,text:'Continue',altText:'Done',fill:'#F9F8FF',color:'#211D38',radius:14,align:'center',motion:'lift',shadow:18,weight:600},
    input:  {w:252,h:46,text:'',altText:'Type here',radius:12,border:1,borderOpacity:32,fill:'#141224',opacity:42,blur:10,weight:400},
    slider: {w:272,h:60,text:'Volume',value:68,icon:'volume',fill:'#CAB4FF'},
    switch: {w:256,h:40,text:'Notifications',fill:'#AD91FC',motion:'press',on:true}
  };
  function newNode(type, id, props={}) {
    if (!types.includes(type)) throw new Error('Unknown control.');
    return {
      id,type,name:typeNames[type],parent:'',x:0,y:0,text:'',altText:'',icon:'none',
      radius:0,blur:0,lens:0,fill:'#FFFFFF',opacity:100,color:'#FFFFFF',border:0,borderOpacity:40,
      borderColor:'#FFFFFF',shadow:0,size:16,weight:500,align:'left',motion:'none',on:false,
      value:50,hidden:false,locked:false,...defaults[type],...props
    };
  }
  function frame(name, width=720, height=536, background='iris') {
    return {format:'panebloom',version:1,name,width,height,background,nodes:[]};
  }
  function check(ok, field) {
    if (!ok) throw new Error(`Invalid ${field} in the design file.`);
  }
  function number(v, lo, hi, key) {
    check(Number.isSafeInteger(v) && v >= lo && v <= hi,key);
    return v;
  }
  function choice(v, options, key) {
    check(options.includes(v),key);
    return v;
  }
  function safeText(v, key, max) {
    check(typeof v==='string' && v.length<=max && !/[\u0000-\u001f\u007f\ufffe\uffff\ud800-\udfff]/u.test(v), key);
    if (key==='name') check(v.trim().length>0,key);
    return v;
  }
  // Keep the visual properties of a layer separate from content and behavior.
  const colors=['fill','borderColor','color'];
  const styles={
    ...Object.fromEntries(colors.map(k=>[k,v=>{
      check(typeof v==='string' && /^#[\da-f]{6}$/i.test(v),k);
      return v.toUpperCase();
    }])),
    opacity:v=>number(v,0,100,'opacity'),
    borderOpacity:v=>number(v,0,100,'borderOpacity'),
    shadow:v=>number(v,0,100,'shadow'),
    radius:v=>number(v,0,240,'radius'),
    blur:v=>number(v,0,48,'blur'),
    border:v=>number(v,0,4,'border'),
    lens:v=>number(v===undefined?0:v,0,100,'refraction'),
    size:v=>number(v,10,80,'size'),
    weight:v=>choice(v,[400,500,600,700],'weight'),
    align:v=>choice(v,['left','center','right'],'align')
  };
  // Reconstruct known fields, never mix arbitrary properties into editor state.
  function validate(data) {
    if (data?.format!=='panebloom' || data.version!==1) throw new Error('Choose a PaneBloom version 1 design (.panebloom.json).');
    const doc=frame(safeText(data.name,'name',64),
      number(data.width,240,2400,'artboard width'),number(data.height,240,2400,'artboard height'),
      choice(data.background,backgrounds,'background'));
    check(Array.isArray(data.nodes) && data.nodes.length<=limits.maxNodes,'layer list');
    const ids=new Set();
    let activePanel='';
    for (const raw of data.nodes) {
      check(raw && typeof raw.id==='string' && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(raw.id) && !ids.has(raw.id),'layer ID');
      ids.add(raw.id);
      const n=newNode(choice(raw.type,types,'control type'),raw.id);
      check(typeof raw.parent==='string' && (!raw.parent || (raw.type!=='panel' && activePanel===raw.parent)),'layer group');
      n.parent=raw.parent;
      if (!n.parent) activePanel=n.type==='panel'?n.id:'';
      n.name=safeText(raw.name,'name',64);
      for (const [key,read] of Object.entries(styles)) n[key]=read(raw[key]);
      for (const k of ['text','altText']) n[k]=safeText(raw[k],k,256);
      for (const k of ['on','hidden','locked']) {
        check(typeof raw[k]==='boolean',k);
        n[k]=raw[k];
      }
      n.icon=choice(raw.icon,icons,'icon');
      n.motion=choice(raw.motion,motions,'motion');
      n.value=number(raw.value,0,100,'value');
      const [minW,minH]=mins[n.type];
      n.w=number(raw.w,minW,doc.width,'width');
      n.h=number(raw.h,minH,doc.height,'height');
      n.x=number(raw.x,0,doc.width-n.w,'X');
      n.y=number(raw.y,0,doc.height-n.h,'Y');
      doc.nodes.push(n);
    }
    return doc;
  }
  function parse(raw) {
    if (typeof raw!=='string' || raw.length>limits.maxFile || new TextEncoder().encode(raw).length>limits.maxFile) throw new Error('Design files can be at most 512 KB.');
    let value;
    try {value=JSON.parse(raw.replace(/^\uFEFF/,''));}
    catch {throw new Error('This file does not contain valid JSON.');}
    return validate(value);
  }
  function freshId(doc) {
    let n=1;
    const ids=new Set(doc.nodes.map(v=>v.id));
    while (ids.has('n'+n)) n++;
    return 'n'+n;
  }
  const find=(doc,id)=>doc.nodes.find(n=>n.id===id);
  const group=(doc,id)=>id?doc.nodes.filter(n=>n.id===id||n.parent===id):[];
  const isHidden=(doc,n)=>n.hidden||Boolean(n.parent && find(doc,n.parent)?.hidden);
  const isLocked=(doc,n)=>n.locked||Boolean(n.parent && find(doc,n.parent)?.locked);
  // List layers front to back, with matching children under their panel.
  function layerList(doc,query) {
    const terms=query.toLowerCase().trim().split(/\s+/);
    const matches=n=>{
      const text=[n.name,typeNames[n.type],n.text,n.altText].join(' ').toLowerCase();
      return terms.every(term=>text.includes(term));
    };
    const rows=[];
    for (const n of doc.nodes.filter(n=>!n.parent).reverse()) {
      const children=n.type==='panel'?group(doc,n.id).slice(1).filter(matches).reverse():[];
      const match=matches(n);
      if (match||children.length) rows.push({node:n,match});
      for (const child of children) rows.push({node:child,match:true});
    }
    return rows;
  }
  function selectionBounds(doc,id) {
    const nodes=group(doc,id).filter(n=>!isHidden(doc,n));
    if (!nodes.length) return null;
    const x=Math.min(...nodes.map(n=>n.x)),y=Math.min(...nodes.map(n=>n.y));
    const w=Math.max(...nodes.map(n=>n.x+n.w))-x,h=Math.max(...nodes.map(n=>n.y+n.h))-y;
    return {x,y,w,h};
  }
  // Leave space for the switch, track and widest percentage before sizing a line.
  // Keep the requested size on the layer so a larger control can use it again.
  function controlMetrics(n) {
    const button=n.type==='button',input=n.type==='input',slider=n.type==='slider',toggle=n.type==='switch';
    const border=button||input?2*n.border:0;
    const pad=button||input?Math.min(input?14:12,Math.floor(n.w/10)):0;
    const width=n.w-border-2*pad-(toggle?44:0);
    const height=n.h-border-(slider?22:0);
    const gap=Math.min(10,Math.floor(width/10));
    const icon=input||n.icon==='none'?0:n.icon==='record'?0.8:1.25;
    const hasText=button||input||Boolean(n.text);
    const gaps=(icon&&hasText?1:0)+((slider||toggle)&&(icon||hasText)?1:0);
    // Leave room for the first glyph, an ellipsis and a possible 100% readout.
    // Emoji and supplementary characters can use a wider fallback font.
    const labels=button?[n.text||n.name,n.altText]:[n.text];
    const wide=labels.some(text=>text?.codePointAt(0)>0xffff||/^\p{Extended_Pictographic}/u.test(text));
    const units=(hasText?(wide?2.5:2):0)+icon+(slider?3:0);
    const line=units?(width-gaps*gap)/units:n.size;
    const size=Math.min(n.size,Math.max(10,Math.floor(Math.min(line,height/1.35))));
    const iconSpace=n.type==='text'&&hasText?width-gap-size:width;
    return {size,gap,pad,iconSpace};
  }
  function exportable(data) {
    const doc=validate(data);
    doc.nodes=doc.nodes.filter(n=>!isHidden(doc,n));
    return doc;
  }
  function move(doc,id,x,y) {
    const n=find(doc,id);
    if (!n) return;
    const members=group(doc,id);
    const dx=clamp(x-n.x,Math.max(...members.map(c=>-c.x)),Math.min(...members.map(c=>doc.width-c.w-c.x)));
    const dy=clamp(y-n.y,Math.max(...members.map(c=>-c.y)),Math.min(...members.map(c=>doc.height-c.h-c.y)));
    for (const c of members) {c.x+=dx; c.y+=dy;}
  }
  function alignLayer(doc,id,edge) {
    const n=find(doc,id);
    if (!n || isLocked(doc,n) || isHidden(doc,n)) return;
    const box=n.parent?find(doc,n.parent):{x:0,y:0,w:doc.width,h:doc.height};
    if (!box) return;
    let x=n.x, y=n.y;
    if (edge==='left') x=box.x;
    else if (edge==='center') x=box.x+Math.round((box.w-n.w)/2);
    else if (edge==='right') x=box.x+box.w-n.w;
    else if (edge==='top') y=box.y;
    else if (edge==='middle') y=box.y+Math.round((box.h-n.h)/2);
    else if (edge==='bottom') y=box.y+box.h-n.h;
    else return;
    move(doc,id,x,y);
  }
  function resize(doc,n,edge,dx,dy) {
    const [minW,minH]=mins[n.type];
    const right=n.x+n.w, bottom=n.y+n.h;
    if (edge.includes('w')) {n.x=clamp(n.x+dx,0,right-minW);n.w=right-n.x;}
    if (edge.includes('n')) {n.y=clamp(n.y+dy,0,bottom-minH);n.h=bottom-n.y;}
    if (edge.includes('e')) n.w=clamp(n.w+dx,minW,doc.width-n.x);
    if (edge.includes('s')) n.h=clamp(n.h+dy,minH,doc.height-n.y);
  }
  function positionFrame(doc,width,height) {
    const w=clamp(width,Math.max(240,...doc.nodes.map(n=>n.w)),2400);
    const h=clamp(height,Math.max(240,...doc.nodes.map(n=>n.h)),2400);
    const roots=doc.nodes.filter(n=>!n.parent);
    for (const root of roots) {
      const members=group(doc,root.id);
      for (const [axis,size,to] of [['x','w',w],['y','h',h]]) {
        // Take the difference of centers so resizing by odd numbers is reversible.
        const delta=Math.floor(to/2)-Math.floor(doc[axis==='x'?'width':'height']/2);
        const lo=-Math.min(...members.map(c=>c[axis]));
        const hi=to-Math.max(...members.map(c=>c[axis]+c[size]));
        // If the group is too big, keep each member reachable.
        for(const c of members) {
          c[axis]=lo<=hi ? c[axis]+clamp(delta,lo,hi) : clamp(c[axis]+delta,0,to-c[size]);
        }
      }
    }
    doc.width=w;doc.height=h;
  }
  function insert(doc,type,cx,cy,autoGroup=true) {
    check(doc.nodes.length<limits.maxNodes,'layer count (100 maximum)');
    const n=newNode(type,freshId(doc));
    n.w=Math.min(doc.width,n.w);
    n.h=Math.min(doc.height,n.h);
    n.x=clamp(cx-n.w/2,0,doc.width-n.w);
    n.y=clamp(cy-n.h/2,0,doc.height-n.h);
    const panel=autoGroup && doc.nodes.findLast(p=>p.type==='panel' && !p.hidden && !p.locked &&
      cx>=p.x && cy>=p.y && cx<=p.x+p.w && cy<=p.y+p.h);
    if (n.type==='panel') doc.nodes.push(n);
    else if (panel) {
      n.parent=panel.id;
      doc.nodes.splice(doc.nodes.indexOf(panel)+group(doc,panel.id).length,0,n);
    } else doc.nodes.push(n);
    return n.id;
  }
  function duplicate(doc,id) {
    const members=group(doc,id);
    if (!members.length) return null;
    if (members.length+doc.nodes.length>limits.maxNodes) throw new Error('A design can contain up to 100 layers.');
    let i=doc.nodes.indexOf(members.at(-1))+1;
    const root=freshId(doc);
    for (const [k,item] of members.entries()) {
      const c=clone(item);
      c.id=freshId(doc);
      if (k===0) c.name=c.name.slice(0,59).replace(/[\uD800-\uDBFF]$/u,'').trimEnd()+' copy';
      else c.parent=root;
      doc.nodes.splice(i++,0,c);
    }
    const n=find(doc,root);
    move(doc,root,n.x+18,n.y+18);
    return root;
  }
  function reorder(doc,id,step) {
    if (step!==1 && step!==-1) return;
    const n=find(doc,id);
    if (!n) return;
    const peers=doc.nodes.filter(o=>o.parent===n.parent);
    const peer=peers[peers.indexOf(n)+step];
    if (!peer) return;
    const block=group(doc,id);
    doc.nodes.splice(doc.nodes.indexOf(n),block.length);
    const pos=doc.nodes.indexOf(peer)+(step>0?group(doc,peer.id).length:0);
    doc.nodes.splice(pos,0,...block);
  }
  function regroup(doc,id,parent) {
    const n=find(doc,id);
    const p=find(doc,parent);
    if (!n || typeof parent!=='string' || n.type==='panel' || parent===n.parent || (parent && p?.type!=='panel')) return;
    doc.nodes.splice(doc.nodes.indexOf(n),1);
    n.parent=parent;
    if (p) doc.nodes.splice(doc.nodes.indexOf(p)+group(doc,p.id).length,0,n);
    else doc.nodes.push(n);
  }
  function remove(doc,id) {
    if (id) doc.nodes=doc.nodes.filter(n=>n.id!==id && n.parent!==id);
  }
  // A slider's accent and a panel's surface both use fill and opacity.
  // Only transfer those values when the two controls use them the same way.
  const roles=[
    [['panel','input','button'],['fill','opacity','radius','blur','border','borderColor','borderOpacity','shadow']],
    [['panel'],['lens']],
    [['text','input','button','slider','switch'],['color','size','weight']],
    [['text','button','input'],['align']],
    [['switch','slider'],['fill','opacity']]
  ];
  const snapshots=new WeakSet();
  const sharedStyle=(from,to)=>roles
    .filter(([kinds])=>kinds.includes(from)&&kinds.includes(to))
    .flatMap(([,fields])=>fields);
  function copyStyle(n) {
    if (!types.includes(n?.type)) return null;
    const style={type:n.type};
    try {
      for (const key of sharedStyle(n.type,n.type)) style[key]=styles[key](n[key]);
    } catch {return null;}
    snapshots.add(style);
    return Object.freeze(style);
  }
  function pasteFields(doc,id,style) {
    if (!Array.isArray(doc?.nodes)||!snapshots.has(style)) return [];
    const n=find(doc,id);
    if (!n||isLocked(doc,n)||isHidden(doc,n)) return [];
    return sharedStyle(style.type,n.type);
  }
  const canPasteStyle=(doc,id,style)=>pasteFields(doc,id,style).length>0;
  function pasteStyle(doc,id,style) {
    const shared=pasteFields(doc,id,style);
    if (!shared.length) return false;
    const n=find(doc,id);
    const fields=shared.filter(key=>n[key]!==style[key]);
    for (const key of fields) n[key]=style[key];
    return fields.length>0;
  }
  class History {
    constructor(doc) {this.doc=validate(doc); this.past=[]; this.future=[];}
    record(before) {
      if (JSON.stringify(this.doc)===JSON.stringify(before)) return false;
      this.past.push(before);
      if (this.past.length>80) this.past.shift();
      this.future=[];
      return true;
    }
    step(from,to) {
      if (!from.length) return false;
      to.push(this.doc);
      this.doc=from.pop();
      return true;
    }
    undo() {return this.step(this.past,this.future);}
    redo() {return this.step(this.future,this.past);}
  }
  Object.assign(PB,{types,typeNames,icons,backgrounds,motions,limits,mins,clamp,clone,frame,newNode,
    validate,parse,find,group,isHidden,isLocked,layerList,selectionBounds,controlMetrics,exportable,move,alignLayer,resize,positionFrame,insert,duplicate,reorder,regroup,remove,copyStyle,canPasteStyle,pasteFields,pasteStyle,History});
})();
