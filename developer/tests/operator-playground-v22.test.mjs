import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';

function fixture(){
 const d=mkdtempSync(join(tmpdir(),'coxy-playground-v22-'));
 const app=join(d,'app'),toolkit=join(d,'toolkit'),baseVault=join(d,'.local/share/coxy-midnight-issuer');
 for(const x of [join(app,'contract'),join(app,'managed'),toolkit,join(baseVault,'preview'),join(baseVault,'preview-cmt-v2-isolated')])mkdirSync(x,{recursive:true});
 writeFileSync(join(toolkit,'coxy-issuer.sh'),'#!/bin/sh\necho MOCK\n');
 const source='pragma language_version 0.29;\nexport ledger counter: Counter;\n';
 writeFileSync(join(app,'contract/demo.compact'),source);
 const build=join(app,'managed/demo');for(const s of ['compiler','contract','keys','zkir'])mkdirSync(join(build,s),{recursive:true});
 writeFileSync(join(build,'compiler/contract-info.json'),' {"circuits":[{"name":"count"}],"witnesses":[]} ');
 writeFileSync(join(build,'compiler/contract-manifest.json'),'{}');
 writeFileSync(join(build,'contract/index.js'),'export const safe=true;');
 writeFileSync(join(build,'keys/not-for-browser.private'),'SECRET_PROVING_KEY_NEVER_EXPOSED');
 writeFileSync(join(baseVault,'preview/wallet.enc.json'),'SENSITIVE_WALLET_BYTES_NEVER_EXPOSED');
 return {d,app,toolkit,baseVault,build};
}
test('v22 file explorer lists only project sources and public compiler artifacts',()=>{
 const f=fixture();try{
  const w=new ContractWorkspace({app:f.app,toolkit:f.toolkit,defaultVault:join(f.baseVault,'preview'),cmtVault:join(f.baseVault,'preview-cmt-v2-isolated')});
  const entries=w.publicTree();
  assert(entries.some(e=>e.path==='contract/demo.compact'));
  assert(entries.some(e=>e.path==='managed/demo/compiler/contract-info.json'));
  assert(entries.some(e=>e.path==='managed/demo/contract/index.js'));
  assert(!entries.some(e=>/wallet|private|keys|zkir|\.pending/.test(e.path)));
  assert.match(w.publicFile('demo','compiler-info').content,/"name":"count"/);
  assert.match(w.publicFile('demo','generated-js').content,/safe=true/);
  assert.throws(()=>w.publicFile('demo','wallet'),/PUBLIC_FILE_KIND_NOT_ALLOWED/);
  assert.throws(()=>w.publicFile('../demo','compiler-info'),/INVALID_CONTRACT_NAME/);
  const target=join(f.d,'public-content');mkdirSync(target);writeFileSync(join(target,'contract-info.json'),'PRIVATE_OTHER_PATH');
  rmSync(join(f.build,'compiler'),{recursive:true});symlinkSync(target,join(f.build,'compiler'));
  assert(!w.publicTree().some(e=>e.kind==='compiler-info'));
  assert.throws(()=>w.publicFile('demo','compiler-info'),/PUBLIC_FILE_NOT_FOUND_OR_NOT_REGULAR/);
 }finally{rmSync(f.d,{recursive:true,force:true});}
});
test('v22 markup exposes a full IDE and four themes without duplicating wallet controls',()=>{
 const dir=resolve(import.meta.dirname,'../operator-studio');
 const html=readFileSync(join(dir,'index.html'),'utf8');
 const css=readFileSync(join(dir,'studio.css'),'utf8');
 const js=readFileSync(join(dir,'playground.mjs'),'utf8');
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,'no repeated DOM ids');
 for(const id of ['sourceEditor','createProject','compileProject','deploy','dappForm','issuerTransferForm','mint','operationPanel','console','ideProblemsPane','ideReceiptsPane','ideFileTree','ideTheme','ideToolPane','ideGutter'])assert(ids.includes(id),id);
 for(const view of ['create','compile','deploy','dapp','issuer'])assert(js.includes(view));
 for(const theme of ['light','dark','orange','green'])assert(css.includes(`body[data-theme="${theme}"]`));
 assert.match(html,/\bdata-pg-view="dapp"/);assert.match(html,/Mint &amp; Send CMT/);
 assert.match(html,/LOCALHOST ONLY/);assert.match(css,/#operationPanel\{position:fixed/);
});

test('v22 workspace file API is paired only and denies arbitrary file kinds',async()=>{
 const f=fixture(),port=25000+Math.floor(Math.random()*1000),URL=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,[resolve(import.meta.dirname,'../operator-studio/server.mjs')],{
   env:{...process.env,HOME:f.d,COXY_STUDIO_TOOLKIT_ROOT:f.toolkit,COXY_STUDIO_APP_DIR:f.app,COXY_STUDIO_PORT:String(port),COXY_STUDIO_TEST_PAIR_CODE:'local-qa-code'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
 try{
  let started=false;
  for(let i=0;i<65;i++){
    if(child.exitCode!==null)throw Error('SERVER_START_FAILED '+output);
    try{const r=await fetch(URL+'/api/session');if(r.ok){started=true;break;}}catch{}
    await sleep(65);
  }
  assert(started,'local server should start');
  let r=await fetch(URL+'/api/workspace/tree');assert.equal(r.status,401);
  r=await fetch(URL+'/api/pair',{method:'POST',headers:{Origin:URL,'Content-Type':'application/json'},body:JSON.stringify({code:'local-qa-code'})});
  assert.equal(r.status,200);const cookie=r.headers.get('set-cookie')?.split(';')[0];assert(cookie);
  r=await fetch(URL+'/api/workspace/tree',{headers:{Cookie:cookie}});assert.equal(r.status,200);
  const tree=await r.json();assert(tree.files.some(x=>x.path==='contract/demo.compact'));
  r=await fetch(URL+'/api/workspace/public-file?name=demo&kind=compiler-info',{headers:{Cookie:cookie}});assert.equal(r.status,200);
  const safe=await r.json();assert.match(safe.content,/circuits/);
  r=await fetch(URL+'/api/workspace/public-file?name=demo&kind=keys',{headers:{Cookie:cookie}});assert.equal(r.status,400);
  r=await fetch(URL+'/api/workspace/public-file?name=../secret&kind=compiler-info',{headers:{Cookie:cookie}});assert.equal(r.status,400);
  r=await fetch(URL+'/playground.mjs');assert.equal(r.status,200);assert.match(await r.text(),/initPlayground/);
 }finally{child.kill('SIGTERM');rmSync(f.d,{recursive:true,force:true});}
});
