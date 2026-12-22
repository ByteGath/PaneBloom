(() => {
  'use strict';
  const P=globalThis.PB;
  const format={
    html:{label:'HTML',ext:'.html',mime:'text/html',description:'Standalone page with editable CSS and controls. Listen for panebloom:change.'},
    react:{label:'React',ext:'.jsx',mime:'text/plain',description:'A React component with local state. Connect onValueChange(id, value) to your app.'},
    wpf:{label:'WPF',ext:'.xaml',mime:'application/xml',description:'WPF Viewbox for a Window or UserControl. Vector artwork and native controls. Web blur, refraction and animation use a static tint fallback.'},
    avalonia:{label:'Avalonia',ext:'.axaml',mime:'application/xml',description:'Avalonia Viewbox for a Window or UserControl. Vector artwork and native controls. Web blur, refraction and animation use a static tint fallback.'}
  };
  function rules(doc,jsx) {
    return doc.nodes.map(n=>{
      const style=P.styleFor(n,doc.width);
      if (jsx && n.type==='slider') delete style['--pct'];
      if (jsx) {
        const body=JSON.stringify(style,null,2).replaceAll('\n','\n  ');
        return `  "${n.id}": ${body}`;
      }
      const properties=Object.entries(style).map(([key,value])=>`      ${key}: ${value};`);
      return `    [data-pb-id="${n.id}"] {\n${properties.join('\n')}\n    }`;
    }).join(jsx?',\n':'\n');
  }

  function markup(doc,jsx=false) {
    return doc.nodes.map(n=>{
      const row=P.layer(n,doc,jsx,true);
      const indent=jsx?'      ':'    ';
      let depth=0;
      // Literal angle brackets in labels have already been escaped.
      return row.split(/(?<=>)(?=<)/).map(part=>{
        if (part.startsWith('</')) depth=Math.max(0,depth-1);
        const out=indent+'  '.repeat(depth)+part;
        if (!/<\/|\/>$/.test(part)) depth++;
        return out;
      }).join('\n');
    }).join('\n\n');
  }

  function html(doc) {
    const bg=P.wallpaper(doc.background);
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${P.esc(doc.name)}</title>
  <style>
    body { margin:0; background:#111218; display:grid; place-items:center; min-height:100svh; }
    .pb-scene { max-width:min(${doc.width}px, ${doc.width/doc.height*100}svh); aspect-ratio:${doc.width}/${doc.height}; background:${bg}; }
${rules(doc,false)}
${P.css}
  </style>
</head>
<body>
  <main class="pb-scene" aria-label="${P.esc(doc.name)}">
${markup(doc)}
  </main>
  <script>
    const root = document.querySelector('.pb-scene');
    (${P.bind.toString()})(root);
    (${P.refract.toString()})(root, ${doc.width}, ${doc.height});
  </script>
</body>
</html>
`;
  }
  function react(doc) {
    const initial={};
    for (const n of doc.nodes) {
      if (n.type==='button'||n.type==='switch') initial[n.id]=n.on;
      if (n.type==='slider') initial[n.id]=n.value;
      if (n.type==='input') initial[n.id]=n.text;
    }
    return `import React, { useState } from "react";

export default function PaneBloomView({ onValueChange }) {
  const root = React.useRef(null);
  React.useEffect(() => { drawGlass(root.current, ${doc.width}, ${doc.height}); }, []);
  const [values, setValues] = useState(${P.quote(initial)});
  function change(id, value) {
    setValues(previous => ({ ...previous, [id]: value }));
    onValueChange?.(id, value);
  }

  return (
    <section ref={root} className="pb-scene" aria-label={${P.quote(doc.name)}} style={{ aspectRatio: "${doc.width} / ${doc.height}", background: wallpaper }}>
      <style>{styles}</style>
${markup(doc,true)}
    </section>
  );
}

const layout = {
${rules(doc,true)}
};

${P.refract.toString()}

const styles = \`
${P.css}
\`;
const wallpaper = ${P.quote(P.wallpaper(doc.background))};
`;
  }
  P.targets=format;
  P.webExport=(doc,target)=>{
    if (target==='html') return html(P.exportable(doc));
    if (target==='react') return react(P.exportable(doc));
    throw new Error('Unknown web format.');
  };
  P.generate=(doc,target)=>{
    if (!Object.hasOwn(format,target)) throw new Error('Choose an export format.');
    return target==='html'||target==='react'?P.webExport(doc,target):P.nativeExport(P.exportable(doc),target);
  };
  P.fileName=doc=>doc.name.replace(/[^\p{Letter}\p{Number}_-]+/gu,'-').replace(/^-+|-+$/g,'').replace(/^(con|prn|nul|aux|com\d|lpt\d)$/i,'$1-view')||'panebloom-view';
})();
