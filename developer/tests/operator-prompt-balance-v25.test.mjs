import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {currentCliPrompt} from '../operator-studio/cli-prompt.mjs';
const ROOT=resolve(import.meta.dirname,'../operator-studio');
async function eventually(fn){for(let i=0;i<120;i++){const x=await fn();if(x)return x;await sleep(55);}throw Error('WAIT_TIMED_OUT');}
function fixture(runtime){
 const root=mkdtempSync(join(tmpdir(),'coxy-v25-'));
 const app=join(root,'app'),toolkit=join(root,'toolkit'),vault=join(root,'.local/share/coxy-midnight-issuer/preview'),cmt=join(root,'.local/share/coxy-midnight-issuer/preview-cmt-v2-isolated');
 for(const dir of [join(app,'contract'),join(app,'managed'),toolkit,vault,cmt])mkdirSync(dir,{recursive:true});
 writeFileSync(join(vault,'wallet.enc.json'),'TEST_ENCRYPTED_VAULT_DO_NOT_DISPLAY');
 writeFileSync(join(cmt,'wallet.enc.json'),'TEST_CMT_ENCRYPTED_VAULT_DO_NOT_DISPLAY');
 writeFileSync(join(vault,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:'mn_addr_preview1'+'q'.repeat(72)}));
 writeFileSync(join(cmt,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:'mn_addr_preview1'+'q'.repeat(72)}));
 writeFileSync(join(toolkit,'coxy-issuer.sh'),`#!/bin/bash\nif [[ "$1" == wallet-ready ]]; then\n  printf 'Local encrypted issuer wallet password (hidden, attempt 1/3): '\n  IFS= read -rs p\n  echo\n  if [[ "$p" != local-test-only ]]; then exit 2; fi\n  sleep 0.25\n  echo 'Status: SYNC COMPLETE'\n  echo 'tNIGHT balance: 1'\n  echo 'tDUST balance: 0'\nfi\n`);
 const adapter=join(root,'trusted-balance.mjs');
 if(runtime){
   writeFileSync(adapter,`export async function createShieldedBalanceSession(){\n    console.log('PRIVATE_DEBUG_NEVER_EXPOSE');\n    return {async sync(){return {synchronized:true}},async getBalance(){return {rawUnits:'17'}},async close(){}};\n  }`);
   chmodSync(adapter,0o600);
 }
 const port=32000+Math.floor(Math.random()*1200);
 const child=spawn(process.execPath,[join(ROOT,'server.mjs')],{env:{...process.env,HOME:root,COXY_STUDIO_TOOLKIT_ROOT:toolkit,COXY_STUDIO_APP_DIR:app,COXY_STUDIO_DEFAULT_VAULT_DIR:vault,COXY_STUDIO_CMT_VAULT_DIR:cmt,COXY_STUDIO_PORT:String(port),COXY_STUDIO_TEST_PAIR_CODE:'coxy-v25-fixture', ...(runtime?{COXY_STUDIO_SHIELDED_BALANCE_RUNTIME:adapter}:{})},stdio:['ignore','pipe','pipe']});
 let startup='';child.stdout.on('data',d=>startup+=d);child.stderr.on('data',d=>startup+=d);
 const host=`http://127.0.0.1:${port}`;
 const request=async(path,{method='GET',cookie='',csrf='',body}={})=>{
   const headers={Origin:host};if(cookie)headers.Cookie=cookie;if(csrf)headers['X-Coxy-CSRF']=csrf;if(body!==undefined)headers['Content-Type']='application/json';
   const r=await fetch(host+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
   return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')};
 };
 return {root,child,request,get startup(){return startup;},async connect(){await eventually(()=>startup.includes('LOCAL OPERATOR STUDIO'));const r=await request('/api/pair',{method:'POST',body:{code:'coxy-v25-fixture'}});assert.equal(r.status,200);return {cookie:r.cookie.split(';')[0],csrf:r.body.csrf};},close(){child.kill('SIGTERM');rmSync(root,{recursive:true,force:true});}};
}

test('v25 status output does not recursively prepend RUNNING; title and private balance button',()=>{
 const p=readFileSync(join(ROOT,'playground.mjs'),'utf8');
 assert.doesNotMatch(p,/reportPlaygroundNotice\(stage\s*\+\s*['"] · ['"]\s*\+\s*lastNotice\)/);
 const html=readFileSync(join(ROOT,'index.html'),'utf8');
 assert.match(html,/Coxy Midnight Local Compact Playground/);
 assert.match(html,/id="walletCheckCmt"/);assert.match(html,/id="walletCmtBalance"/);
 assert.match(html,/id="walletHideCmt"/);
});
test('v25 prompt identity stable and distinct for consecutive approval occurrences',()=>{
 const t1='1. DEPLOY\n0. Cancel\nChoose [0]: ';
 const t2=t1+'\nAPPROVAL RECEIVED\n1. SEND\n0. Cancel\nChoose [0]: ';
 const a=currentCliPrompt(t1,true,7),b=currentCliPrompt(t1,true,7),c=currentCliPrompt(t2,true,7);
 assert.equal(a.key,b.key);assert.notEqual(a.key,c.key);assert.deepEqual(a.choices,[0,1]);
});
test('v25 CMT balance is not reported if trusted local SDK is absent',async()=>{
 const f=fixture(false);
 try{
  const auth=await f.connect();
  const r=await f.request('/api/wallet/cmt-balance',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{id:'cmt'}});
  assert.equal(r.status,400);assert.equal(r.body.error,'SHIELDED_BALANCE_SDK_RUNTIME_NOT_CONFIGURED');
  const o=await f.request('/api/wallet/overview?id=cmt',{cookie:auth.cookie});assert.equal(o.body.cmtBalance,null);
 }finally{f.close();}
});
test('v25 private SDK response reports 17 CMT only after full sync and matching color; hides again',async()=>{
 const f=fixture(true);
 try{
  const auth=await f.connect();
  const started=await f.request('/api/wallet/cmt-balance',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{id:'cmt'}});assert.equal(started.status,202);
  const done=await eventually(async()=>{const x=await f.request('/api/summary',{cookie:auth.cookie});return x.body.stage==='CMT_BALANCE_VERIFIED'?x.body:null;});
  assert.match(done.console,/Verified CMT shielded balance: 17 raw units/);
  assert.doesNotMatch(JSON.stringify(done),/PRIVATE_DEBUG_NEVER_EXPOSE|TEST_ENCRYPTED_VAULT_DO_NOT_DISPLAY/);
  let overview=await f.request('/api/wallet/overview?id=cmt',{cookie:auth.cookie});
  assert.equal(overview.body.cmtBalance.rawUnits,'17');assert.equal(overview.body.cmtBalance.synced,true);
  const hidden=await f.request('/api/wallet/cmt-hide',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{id:'cmt'}});assert.equal(hidden.status,200);
  overview=await f.request('/api/wallet/overview?id=cmt',{cookie:auth.cookie});assert.equal(overview.body.cmtBalance,null);
 }finally{f.close();}
});
test('v25 only one password response accepted per CLI prompt, even while command remains active',async()=>{
 const f=fixture(false);
 try{
  const auth=await f.connect();
  let r=await f.request('/api/wallet/check',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{id:'preview'}});assert.equal(r.status,202);
  const status=await eventually(async()=>{const x=await f.request('/api/summary',{cookie:auth.cookie});return x.body.pendingInput?.mode==='password'?x.body:null;});
  assert.equal(status.operation.kind,'wallet-check');
  r=await f.request('/api/input',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{value:'local-test-only'}});assert.equal(r.status,200);
  r=await f.request('/api/input',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{value:'local-test-only'}});assert.equal(r.status,400);assert.equal(r.body.error,'CLI_NOT_AWAITING_NEW_INPUT');
  const after=await f.request('/api/summary',{cookie:auth.cookie});assert.equal(after.body.pendingInput,null);
  await eventually(async()=>!(await f.request('/api/summary',{cookie:auth.cookie})).body.active);
 }finally{f.close();}
});
test('v25 protected CMT SDK reader prompts for local password without echo or leaking it',async()=>{
 const f=fixture(true);
 try{
  writeFileSync(join(f.root,'trusted-balance.mjs'),`export async function createShieldedBalanceSession(){
    process.stdout.write('Local encrypted issuer wallet password (hidden, attempt 1/3): ');
    const password=await new Promise(resolve=>process.stdin.once('data',buf=>resolve(buf.toString().trim())));
    process.stdin.pause();
    if(password!=='mock-password-for-tests')throw Error('WRONG_PASSWORD');
    return {async sync(){return {synced:true}},async getBalance(){return {rawUnits:'0'}},async close(){}};
  }`);
  const auth=await f.connect();
  const started=await f.request('/api/wallet/cmt-balance',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{id:'cmt'}});
  assert.equal(started.status,202);
  const waiting=await eventually(async()=>{const s=(await f.request('/api/summary',{cookie:auth.cookie})).body;return s.pendingInput?.mode==='password'?s:null;});
  assert.equal(waiting.operation.kind,'cmt-balance');
  assert.doesNotMatch(JSON.stringify(waiting),/mock-password-for-tests/);
  const answer=await f.request('/api/input',{method:'POST',cookie:auth.cookie,csrf:auth.csrf,body:{value:'mock-password-for-tests'}});
  assert.equal(answer.status,200);
  const done=await eventually(async()=>{const s=(await f.request('/api/summary',{cookie:auth.cookie})).body;return !s.active?s:null;});
  assert.equal(done.stage,'CMT_BALANCE_VERIFIED');
  assert.doesNotMatch(JSON.stringify(done),/mock-password-for-tests/);
  const overview=await f.request('/api/wallet/overview?id=cmt',{cookie:auth.cookie});
  assert.equal(overview.body.cmtBalance.rawUnits,'0');
 }finally{f.close();}
});
