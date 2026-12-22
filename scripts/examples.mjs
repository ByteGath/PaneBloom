import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
for (const part of ['document','art','examples','scene','native','export']) require('../src/'+part+'.js');
const P=globalThis.PB;
const dest=new URL('../dist/examples/',import.meta.url);
const saved=new URL('../examples/',import.meta.url);
await mkdir(dest,{recursive:true});
await mkdir(saved,{recursive:true});
for (const key of ['studio','focus','light']) {
  const doc=P.samples[key]();
  const file=P.fileName(doc)+'.panebloom.json';
  const data=JSON.stringify(doc,null,2)+'\n';
  await writeFile(new URL(file,saved),data);
  await writeFile(new URL(file,dest),data);
}
for (const [target,config] of Object.entries(P.targets)) {
  const file=target==='react'?'PaneBloomView.jsx':'Studio-mixer'+config.ext;
  await writeFile(new URL(file,dest),P.generate(P.samples.studio(),target));
}
