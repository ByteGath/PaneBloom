// Assemble one offline HTML application using only the project sources.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=async file=>(await readFile(resolve(root,file),'utf8')).replaceAll('\r\n','\n');
const save=(file,data)=>writeFile(resolve(root,file),data);
await mkdir(resolve(root,'dist'),{recursive:true});
const name='PaneBloom.html';
const src=await read('index.html');
const scripts=[...src.matchAll(/<script src="(src\/[a-z]+\.js)"><\/script>/g)];
assert.deepEqual(scripts.map(m=>m[1]), ['document','drafts','art','examples','scene','icons','native','export','inspector','preferences','editor'].map(s=>'src/'+s+'.js'));
const script=(await Promise.all(scripts.map(m=>read(m[1])))).join('\n').replace(/<\/script/ig,'<\\/script');
const hash=createHash('sha256').update(script).digest('base64');
const sheet=await read('src/editor.css')+'\n'+await read('src/preferences.css');
assert(!/<\/style/i.test(sheet));
const out=src
  .replace('<link rel="stylesheet" href="src/preferences.css">','')
  .replace('<link rel="stylesheet" href="src/editor.css">',()=>'<style>'+sheet+'</style>')
  .replace(/<script src="src\/[a-z]+\.js"><\/script>\n?/g,'')
  .replace("script-src 'self' 'unsafe-inline'",`script-src 'sha256-${hash}'`)
  .replace('</body>',()=>'<script>'+script+'</script>\n</body>');
assert(!/<script src=|<link rel="stylesheet"/.test(out));
await save('dist/'+name,out);
console.log('Built dist/'+name+' ('+Buffer.byteLength(out)+' bytes)');
