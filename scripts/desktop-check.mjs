// Compile the Windows test hosts, then load only private fixtures made on this run.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
for (const name of ['document','art','examples','native','scene','export']) require('../src/'+name+'.js');
const P = globalThis.PB;
const root = fileURLToPath(new URL('../',import.meta.url));
const local = path.join(root,'.local');
fs.mkdirSync(local,{recursive:true});
const fixtures = fs.mkdtempSync(path.join(local,'desktop-'));
const env = {...process.env,
  DOTNET_CLI_TELEMETRY_OPTOUT:'1', DOTNET_NOLOGO:'1', DOTNET_GENERATE_ASPNET_CERTIFICATE:'false',
  DOTNET_CLI_HOME:path.join(local,'home'), NUGET_PACKAGES:path.join(local,'nuget'),
  NUGET_HTTP_CACHE_PATH:path.join(local,'nuget-http'), NUGET_SCRATCH:path.join(local,'nuget-temp'),
  DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE:'true', MSBUILDDISABLENODEREUSE:'1'
};

function run(...args) {
  const result=spawnSync('dotnet',args,{cwd:root,env,windowsHide:true,encoding:'utf8',timeout:240000});
  if (result.error) throw result.error;
  const clean=s=>s.replaceAll(root,'');
  if (result.stdout) console.log(clean(result.stdout.trimEnd()));
  if (result.stderr) console.error(clean(result.stderr.trimEnd()));
  assert.equal(result.status,0,'dotnet '+args[0]+' failed');
  return result.stdout;
}
const literal=P.samples.focus();
literal.nodes[1].text='{Binding example} & <text> "Sample" 中';
literal.nodes[2].text='{A} _ & <value> café';
literal.nodes[3].value=100;
literal.nodes[4].on=true;
literal.nodes[5].on=true;
literal.nodes[5].text='Test _ this';
literal.nodes[5].altText='{On}';
const fallback=P.frame('Single label',420,300,'midnight');
fallback.nodes.push(P.newNode('button','sample',{name:'Preview',text:'',altText:'',x:40,y:94}));
const narrow=P.frame('Narrow labels',240,392,'midnight');
narrow.nodes.push(
  P.newNode('text','title',{name:'Title',x:16,y:16,w:208,h:34,size:22,weight:600,icon:'none',text:'Audio routing and device settings'}),
  P.newNode('text','iconTitle',{name:'Icon title',x:16,y:60,w:208,h:30,size:16,weight:600,icon:'mixer',text:'Recording preferences and defaults'}),
  P.newNode('slider','sl',{name:'Gain',x:16,y:102,w:208,h:56,value:100,icon:'volume',text:'Adjust the gain for the selected device'}),
  P.newNode('switch','sw',{name:'Monitor',x:16,y:172,w:108,h:40,size:24,on:true,icon:'mic',text:'Reduce background noise automatically'}),
  P.newNode('button','btnOff',{name:'Action off',x:16,y:224,w:96,h:44,on:false,icon:'play',text:'Record selected microphone',altText:'Stop recording selected microphone'}),
  P.newNode('button','btnOn',{name:'Action on',x:16,y:280,w:208,h:44,on:true,icon:'check',text:'Start streaming to the selected service',altText:'Stop streaming to the selected service'}),
  P.newNode('button','btnSingle',{name:'Single action',x:16,y:336,w:208,h:40,on:false,icon:'none',text:'Apply settings to every connected microphone',altText:''})
);
const minimum=P.frame('Minimum controls',300,340,'midnight');
for (const [i,type] of ['text','button','slider','switch','input'].entries()) {
  const [w,h]=P.mins[type];
  for (const [j,size] of [24,80].entries()) {
    const id=type+size;
    minimum.nodes.push(P.newNode(type,id,{
      x:12+j*144,y:18+i*60,w,h,size,weight:700,radius:8,
      icon:type==='input'?'none':j?'gamepad':'mic',value:j?100:0,
      text:'Monitor '+id+' over headphones',on:j===1,altText:'Stop '+id
    }));
  }
}
minimum.nodes.push(
  P.newNode('text','smallSymbol',{x:12,y:302,w:36,h:20,icon:'mic',text:'🎛 Monitor',size:18,align:'right',weight:600}),
  P.newNode('slider','smallLevel',{x:84,y:290,w:120,h:41,icon:'volume',text:'🎛 Level',size:20,value:100}),
  P.newNode('text','shortLabel',{x:220,y:298,w:58,h:32,icon:'mic',text:'OK',size:16,align:'right'})
);
const styled=P.samples.focus();
const source=P.samples.studio();
for (const [from,to] of [['panel','panel'],['record','start'],['game','quiet']]) {
  const style=P.copyStyle(P.find(source,from));
  assert.ok(P.pasteStyle(styled,to,style));
}
assert.equal(P.find(styled,'start').text,'Start session');
assert.equal(P.find(styled,'quiet').on,false);
const cases={...Object.fromEntries(Object.entries(P.samples).map(([k,f])=>[k,f()])),literal,fallback,narrow,minimum,styled};
for (const [key,doc] of Object.entries(cases)) {
  const save=(ext,s)=>fs.writeFileSync(path.join(fixtures,key+ext),s,{flag:'wx'});
  save('.json',JSON.stringify(P.exportable(doc)));
  save('.xaml',P.generate(doc,'wpf'));
  save('.axaml',P.generate(doc,'avalonia'));
}
for (const [kind,stem,tf] of [['wpf','Wpf','net10.0-windows'],['avalonia','Avalonia','net10.0']]) {
  if (kind==='wpf' && process.platform!=='win32') {
    console.log('Skipping WPF outside Windows.');
    continue;
  }
  const dir=path.join('tests','desktop',kind);
  const name='PaneBloom.'+stem+'Host';
  const project=path.join(dir,name+'.csproj');
  if (!process.argv.includes('--no-restore')) {
    run('restore',project,'--locked-mode','--source','https://api.nuget.org/v3/index.json','--disable-build-servers');
  }
  run('build',project,'-c','Release','--no-restore','--disable-build-servers','-p:UseSharedCompilation=false','-v:q');
  const out=run(path.join(dir,'bin','Release',tf,name+'.dll'),fixtures);
  assert.equal(out.match(/^PASS /gm)?.length,Object.keys(cases).length);
}
console.log('Generated test files in '+path.relative(root,fixtures));
