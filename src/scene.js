// Shared visual rules for the editing surface, preview and both web exports.
(() => {
  'use strict';
  const P=globalThis.PB;
  const cache=new Map();
  P.wallpaper=key=>{
    if (!cache.has(key)) {
      const art=P.artwork(key);
      const uri='url("data:image/svg+xml,'+encodeURIComponent(art).replaceAll("'",'%27')+'")';
      cache.set(key,art?uri+' center / cover no-repeat '+P.stops(key)[0]:P.stops(key)[0]);
    }
    return cache.get(key);
  };
  P.css=`.pb-scene {
  container-type: inline-size;
  position: relative;
  width: 100%;
  isolation: isolate;
  overflow: hidden;
  font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
  text-align: left;
  line-height: 1.3;
}
.pb-scene *, .pb-scene *::before, .pb-scene *::after { box-sizing: border-box; }
.pb-scene .pb-control {
  position: absolute;
  appearance: none;
  margin: 0;
  padding: 0;
  min-width: 0;
  color: var(--ink);
  font-family: inherit;
  font-weight: var(--weight);
  font-size: var(--size);
  line-height: 1.25;
  letter-spacing: -.016em;
  text-align: var(--align);
  background: transparent;
  border: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: var(--item-gap);
  justify-content: var(--justify);
  transition: transform .19s cubic-bezier(.2,.9,.3,1.25), filter .18s;
}
.pb-scene .pb-surface {
  background-color: var(--surface);
  border: var(--outline) solid var(--line);
  border-radius: var(--radius);
  -webkit-backdrop-filter: blur(var(--blur)) saturate(1.35);
  backdrop-filter: blur(var(--blur)) saturate(1.35);
  box-shadow: 0 calc(15 * var(--u)) calc(46 * var(--u)) calc(-6 * var(--u)) var(--shade);
}
.pb-scene .pb-panel {
  background-image: linear-gradient(138deg,rgba(255,255,255,.11),transparent 36%,transparent 74%,rgba(255,255,255,.06));
  box-shadow: 0 calc(15 * var(--u)) calc(46 * var(--u)) calc(-4 * var(--u)) var(--shade),
    inset 0 var(--outline) 0 #ffffff29, inset 0 0 calc(24 * var(--u)) #fff1;
}
.pb-scene .pb-panel canvas { width:100%; height:100%; display:block; pointer-events:none; }
.pb-scene .pb-btn, .pb-scene .pb-switch { cursor: pointer; }
.pb-scene .pb-btn { padding: 0 var(--pad-x); }
.pb-scene .pb-text { letter-spacing: -.035em; }
.pb-scene .pb-ink { overflow: hidden; text-overflow: ellipsis; white-space: pre; min-width: 0; }
.pb-scene .pb-glyph { width: var(--glyph-size); height: var(--glyph-size); flex: none; }
.pb-scene .pb-record { width: .8em; height: .8em; border-radius: 50%; background: #f34a60; flex:none; transition: border-radius .2s; }
.pb-scene [aria-pressed="true"] .pb-record { border-radius: .14em; }
.pb-scene .pb-btn[aria-pressed="true"] { box-shadow:inset 0 0 0 calc(2 * var(--u)) var(--ink); }
.pb-scene .pb-btn[aria-pressed="true"] .pb-off, .pb-scene .pb-btn[aria-pressed="false"] .pb-on { display:none; }
.pb-scene .pb-control:focus-visible, .pb-scene .pb-control:focus-within {
  outline: calc(2 * var(--u)) solid currentColor; outline-offset: calc(2 * var(--u));
}
.pb-scene .pb-entry input {
  width: 100%; height: 100%; min-width: 0; margin: 0; border: none; background: none; outline: 0;
  padding: 0 var(--pad-x); font: inherit; color: inherit; text-align: inherit;
}
.pb-scene .pb-entry input::placeholder { color: inherit; opacity:.69; }
.pb-scene .pb-switch { justify-content: start; }
.pb-scene .pb-pill {
  margin-left: auto; position: relative; width: calc(44 * var(--u)); height: calc(26 * var(--u));
  border-radius: calc(22 * var(--u)); flex: none; transition: background-color .18s;
  background: color-mix(in srgb, var(--ink) 25%, transparent);
}
.pb-scene .pb-pill::after {
  content:""; background: white; position: absolute; left: calc(3 * var(--u)); top: calc(3 * var(--u));
  width: calc(20 * var(--u)); height: calc(20 * var(--u)); border-radius: 50%;
  box-shadow: 0 calc(2 * var(--u)) calc(4 * var(--u)) #0b10243b; transition: transform .2s ease;
}
.pb-scene [aria-checked="true"] .pb-pill { background: var(--surface); }
.pb-scene [aria-checked="true"] .pb-pill::after { transform:translateX(calc(18 * var(--u))); }
.pb-scene .pb-slider { flex-direction:column; align-items:stretch; justify-content:space-between; gap:0; cursor:pointer; }
.pb-scene .pb-slider-label {display:flex; align-items:center; gap:var(--item-gap); min-width:0; }
.pb-scene .pb-value {flex:none; white-space:nowrap; margin-left:auto; font-size:.91em; opacity:.94; font-variant-numeric:tabular-nums; }
.pb-scene .pb-slider input {
  flex:none; min-height:0; margin:0; padding:0; height:calc(22 * var(--u)); width:100%; appearance:none; outline:none;
  background: linear-gradient(to right, var(--surface) 0 var(--pct), color-mix(in srgb, var(--ink) 22%, transparent) var(--pct) 100%)
    center / 100% calc(6 * var(--u)) no-repeat;
  clip-path:inset(0 0 0 0 round calc(10 * var(--u)));
  cursor:pointer;
}
.pb-scene .pb-slider input::-webkit-slider-thumb {
  appearance:none; background:white; width:calc(17 * var(--u)); height:calc(17 * var(--u));
  border-radius:50%; box-shadow:0 calc(1 * var(--u)) calc(5 * var(--u)) #1c123752;
}
.pb-scene .pb-slider input::-moz-range-thumb {
  background:white; width:calc(17 * var(--u)); height:calc(17 * var(--u)); border:none; border-radius:50%;
}
@media (prefers-reduced-motion: no-preference) {
  .pb-scene .pb-lift:hover {transform:translateY(calc(-3 * var(--u)));}
  .pb-scene .pb-glow:hover {filter:drop-shadow(0 0 calc(7 * var(--u)) var(--shade)) brightness(1.15);}
  .pb-scene .pb-press:active, .pb-scene .pb-lift:active {transform:scale(.97);}
}
@media (prefers-reduced-motion: reduce) {
  .pb-scene *, .pb-scene *::after {transition:none !important}
}`;

  const rgba=(hex,alpha)=>{
    const v=parseInt(hex.slice(1),16);
    return 'rgba('+(v>>16)+','+((v>>8)&255)+','+(v&255)+','+alpha/100+')';
  };
  const unit=v=>`calc(${v} * var(--u))`;
  P.styleFor=(n,width)=>{
    const {size,gap,pad,iconSpace}=P.controlMetrics(n);
    return {
      '--u':Number((100/width).toFixed(8))+'cqw',left:unit(n.x),top:unit(n.y),width:unit(n.w),height:unit(n.h),
      '--ink':n.color,'--size':unit(size),'--weight':n.weight,'--align':n.align,
      '--item-gap':unit(gap),'--pad-x':unit(pad),'--glyph-size':unit(Math.min(size*1.25,iconSpace)),
      '--justify':{left:'flex-start',center:'center',right:'flex-end'}[n.align],
      '--surface':rgba(n.fill,n.opacity),'--line':rgba(n.borderColor,n.borderOpacity),
      '--outline':unit(n.border),'--radius':unit(n.radius),'--blur':unit(n.blur),
      '--shade':rgba('#0A061F',n.shadow*.85),'--pct':n.value+'%'
    };
  };
  P.styleString=values=>Object.entries(values).map(([k,v])=>k+':'+v).join(';');
  P.sceneStyle=doc=>({aspectRatio:doc.width+' / '+doc.height,background:P.wallpaper(doc.background)});
  P.esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;');
  P.quote=value=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e')
    .replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');

  P.lensSpec=n=>[n.x,n.y,n.w,n.h,n.radius,n.lens].join(' ');
  P.layer=(n,doc,jsx=false,exporting=false)=>{
    const cl=s=>`${jsx?'className':'class'}="${s}"`;
    const attribute=v=>jsx?'{'+P.quote(v)+'}':'"'+P.esc(v)+'"';
    const label=v=>jsx?'{'+P.quote(v)+'}':P.esc(v);
    const id=P.quote(n.id);
    const val=`values[${id}]`;
    const classes={button:'btn pb-surface',input:'entry pb-surface',panel:'panel pb-surface'};
    const css=P.styleFor(n,doc.width);
    if (jsx && n.type==='slider') delete css['--pct'];
    let style=jsx?'style={'+P.quote(css).slice(0,-1)+(n.type==='slider'?`,"--pct":${val}+"%"`:'')+'}}':
      'style="'+P.esc(P.styleString(css))+'"';
    if (exporting) {
      const ref=`layout[${id}]`;
      style=!jsx?'':n.type==='slider'?`style={{...${ref}, "--pct":${val}+"%"}}`:`style={${ref}}`;
    }
    const attrs=`${cl('pb-control pb-'+(classes[n.type]||n.type)+' pb-'+n.motion)} data-pb-id="${n.id}"${style?' '+style:''}`;
    const icon=P.iconPath(n.icon);
    const stroke=jsx?'strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"':
      'stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"';
    const mark=n.icon==='none'?'':n.icon==='record'?`<span ${cl('pb-record')} aria-hidden="true"></span>`:
      `<svg ${cl('pb-glyph')} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" ${stroke}><path d="${icon}" /></svg>`;
    const ink=n.text?`<span ${cl('pb-ink')}>${label(n.text)}</span>`:'';
    const aria=`aria-label=${attribute(n.text||n.name)}`;
    const flip=jsx?` onClick={() => change(${id}, !${val})}`:'';
    const on=jsx?`{${val}}`:'"'+n.on+'"';
    switch (n.type) {
      case 'panel':return `<div ${attrs} aria-hidden="true"><canvas data-lens="${P.lensSpec(n)}"></canvas></div>`;
      case 'text':return `<div ${attrs}>${mark}${ink}</div>`;
      case 'input':{
        const value=jsx?`value={${val}} onChange={e => change(${id}, e.target.value)}`:'value='+attribute(n.text);
        return `<div ${attrs}><input type="text" autoComplete="off" aria-label=${attribute(n.name)} ${value} placeholder=${attribute(n.altText)} /></div>`;
      }
      case 'button':return `<button type="button" ${attrs} aria-pressed=${on}${flip}>${mark}<span ${cl('pb-ink pb-off')}>${label(n.text||n.name)}</span><span ${cl('pb-ink pb-on')}>${label(n.altText||n.text||n.name)}</span></button>`;
      case 'switch':return `<button type="button" ${attrs} role="switch" ${aria} aria-checked=${on}${flip}>${mark}${ink}<span ${cl('pb-pill')}></span></button>`;
      case 'slider':{
        const value=jsx?`value={${val}} onChange={e => change(${id}, e.target.valueAsNumber)}`:'value="'+n.value+'"';
        return `<label ${attrs}><span ${cl('pb-slider-label')}>${mark}${ink}<output ${cl('pb-value')}>${jsx?'{'+val+'}':n.value}%</output></span><input type="range" min="0" max="100" ${aria} ${value} /></label>`;
      }
    }
  };

  // Included verbatim in standalone HTML. Only UI state lives in this function.
  P.bind=function connectControls(root) {
    function changed(control,value) {
      control.dispatchEvent(new CustomEvent('panebloom:change',{
        bubbles:true,detail:{id:control.dataset.pbId,value}
      }));
    }
    root.addEventListener('click',event=>{
      if (root.hasAttribute("data-edit")) return;
      const control=event.target.closest('button[data-pb-id]');
      if (!control || !root.contains(control)) return;
      const attr=control.hasAttribute('aria-checked')?'aria-checked':'aria-pressed';
      const on=control.getAttribute(attr)!=='true';
      control.setAttribute(attr,String(on));
      changed(control,on);
    });
    root.addEventListener('input',event=>{
      if (root.hasAttribute("data-edit")) return;
      const input=event.target, control=input.closest('[data-pb-id]');
      if (!control) return;
      if (input.type==='range') {
        control.style.setProperty('--pct',input.value+'%');
        control.querySelector('output').textContent=input.value+'%';
      }
      changed(control,input.type==='range'?input.valueAsNumber:input.value);
    });
  };
})();

// Bend a thin rim of the original backdrop around a panel's rounded rectangle.
// The inner surface still uses browser blur. Nothing is read from the user's screen.
globalThis.PB.refract = function drawGlass(root, width, height) {
  if (!root || !root.querySelector('canvas[data-lens]')) return;
  const src=getComputedStyle(root).backgroundImage.replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
  const key=width+'x'+height+src;
  const previous=root.__pbArt;
  if (previous?.key === key) {
    previous.draw();
    return;
  }
  const art={key,draw:()=>{}};
  root.__pbArt=art;
  if (!src.startsWith('data:image/svg+xml,')) return;
  const img=new Image();
  img.addEventListener('load',()=>{
    if (root.__pbArt!==art) return;
    const source=document.createElement('canvas');
    const zoom=Math.min(2,1440/Math.max(width,height));
    const sw=source.width=Math.round(width*zoom);
    const sh=source.height=Math.round(height*zoom);
    const scale=Math.max(sw/img.width,sh/img.height);
    const ctx=source.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img,(sw-img.width*scale)/2,(sh-img.height*scale)/2,img.width*scale,img.height*scale);
    const backdrop=ctx.getImageData(0,0,sw,sh).data;
    let frame=0;
    art.draw=()=>{
      if (frame) return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if (root.__pbArt!==art || !root.isConnected) return;
        const panels=Array.from(root.querySelectorAll('canvas[data-lens]'));
        const maxPixels=2400000/panels.length;
        for (const canvas of panels) {
          const spec=canvas.dataset.lens;
          if (canvas.dataset.drawn===spec) continue;
          const [x,y,w,h,radius,strength]=spec.split(' ').map(Number);
          if (!strength) {canvas.width=canvas.height=0;canvas.dataset.drawn=spec;continue;}
          const s=Math.min(zoom,Math.sqrt(maxPixels/(w*h)));
          const W=canvas.width=Math.max(1,Math.round(w*s)),H=canvas.height=Math.max(1,Math.round(h*s));
          const brush=canvas.getContext('2d');
          if (!brush) continue;
          const rim=brush.createImageData(W,H);
          const r=Math.min(w/2,h/2,Math.max(1,radius));
          const depth=Math.min(11,w*.12,h*.12);
          const intensity=strength/100;
          for(let row=0;row<H;row++) {
            const v=(row+.5)*h/H-h/2;
            const ay=Math.abs(v)-h/2+r;
            for(let col=0;col<W;col++) {
              const u=(col+.5)*w/W-w/2;
              const ax=Math.abs(u)-w/2+r;
              if (ay<r-depth && ax<r-depth) {col=Math.max(col,Math.floor((w-depth)*W/w)-1);continue;}
              const nx=Math.max(ax,0),ny=Math.max(ay,0);
              const m=Math.hypot(nx,ny);
              const dist=r-m-Math.min(Math.max(ax,ay),0);
              if (dist<0 || dist>=depth) continue;
              const dx=(m?nx/m:Number(ax>ay))*Math.sign(u);
              const dy=(m?ny/m:Number(ay>=ax))*Math.sign(v);
              const edge=1-dist/depth;
              const bend=depth*(.6+intensity*2.3)*edge*edge;
              const px=Math.min(sw-1,Math.max(0,Math.floor((x+w/2+u-dx*bend)*zoom)));
              const py=Math.min(sh-1,Math.max(0,Math.floor((y+h/2+v-dy*bend)*zoom)));
              const j=4*(py*sw+px),i=4*(row*W+col);
              const light=100*Math.pow(Math.abs(dx*.65+dy*.75),4)*edge;
              for (let c=0;c<3;c++) rim.data[i+c]=backdrop[j+c]+light;
              rim.data[i+3]=235*intensity*edge;
            }
          }
          brush.putImageData(rim,0,0);
          canvas.dataset.drawn=spec;
        }
      });
    };
    art.draw();
  });
  img.src=src;
};
