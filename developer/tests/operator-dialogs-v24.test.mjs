import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {currentCliPrompt} from '../operator-studio/cli-prompt.mjs';

const ROOT=resolve(import.meta.dirname,'../operator-studio');
async function eventually(cb){for(let n=0;n<110;n++){const v=await cb();if(v)return v;await sleep(50);}throw Error('TEST_TIMEOUT');}
test('v24 prompt only opens when original CLI is actually waiting; gives exact numeric choices',()=>{
 assert.equal(currentCliPrompt('Still syncing; no transaction submitted.',true),null);
 assert.equal(currentCliPrompt('Local encrypted issuer wallet password (hidden, attempt 1/3): ',true,1).mode,'password');
 const p=currentCliPrompt('1. DEPLOY\n0. Cancel (default)\nChoose [0]: ',true,2);
 assert.equal(p.mode,'choice');assert.deepEqual(p.choices,[0,1]);
 assert.equal(currentCliPrompt('Choose [0]: ',true,2).mode,'unlisted-choice');
 assert.equal(currentCliPrompt('Choose [0]: ',false),null);
 assert.notEqual(currentCliPrompt('Choose [0]: ',true,3).key,p.key);
});
test('v24 markup self-hosts SweetAlert2 and exposes accessible prompt control',()=>{
 const html=readFileSync(join(ROOT,'index.html'),'utf8');
 assert.match(html,/vendor\/sweetalert2\.all\.min\.js/);
 assert.match(html,/id="openCliPrompt"/);
 const studio=readFileSync(join(ROOT,'studio.mjs'),'utf8');
 assert.match(studio,/wallet-check/);
 assert.match(studio,/lastSelectionsSignature/);
 assert.doesNotMatch(studio,/window\.confirm\(/);
 const wallet=readFileSync(join(ROOT,'wallet.mjs'),'utf8');
 assert.match(wallet,/b\.night!==null/);
 assert.match(wallet,/b\.dust!==null/);
});
test('v24 wallet-check password accepted only at live local PTY prompt; zero balances verified',async()=>{
 const root=mkdtempSync(join(tmpdir(),'coxy-v24-auth-'));
 const app=join(root,'app'),toolkit=join(root,'toolkit'),vault=join(root,'.local/share/coxy-midnight-issuer/preview');
 const cmt=join(root,'.local/share/coxy-midnight-issuer/preview-cmt-v2-isolated');
 for(const d of [join(app,'contract'),join(app,'managed'),toolkit,vault,cmt])mkdirSync(d,{recursive:true});
 writeFileSync(join(vault,'wallet.enc.json'),'PLACEHOLDER_ENCRYPTED_FILE_NO_REAL_SECRET');
 writeFileSync(join(vault,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:'mn_addr_preview1'+'q'.repeat(72)}));
 writeFileSync(join(toolkit,'coxy-issuer.sh'),`#!/bin/bash
case "$1" in
 wallet-ready)
   printf 'Local encrypted issuer wallet password (hidden, attempt 1/3): '
   IFS= read -rs text
   echo
   if [ "$text" != 'dummy-fixture-only' ]; then echo 'INVALID_LOCAL_UNLOCK';exit 2;fi
   echo 'Status: SYNC COMPLETE'
   echo 'tNIGHT balance : 0 tNIGHT (confirmed SDK balance)'
   echo 'tDUST balance : 0 tDUST'
   echo 'WALLET READINESS: DUST NOT READY';;
 *) exit 4;;
esac
`);
 const port=30000+Math.floor(Math.random()*1100),host=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,[join(ROOT,'server.mjs')],{env:{...process.env,HOME:root,COXY_STUDIO_TOOLKIT_ROOT:toolkit,COXY_STUDIO_APP_DIR:app,
   COXY_STUDIO_DEFAULT_VAULT_DIR:vault,COXY_STUDIO_CMT_VAULT_DIR:cmt,COXY_STUDIO_PORT:String(port),COXY_STUDIO_TEST_PAIR_CODE:'coxy-dialog-unit-test'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
 const api=async(path,{method='GET',body,cookie,csrf}={})=>{
  const headers={Origin:host};if(body!==undefined)headers['content-type']='application/json';if(cookie)headers.Cookie=cookie;if(csrf)headers['X-Coxy-CSRF']=csrf;
  const r=await fetch(host+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')};
 };
 try{
  await eventually(()=>output.includes('LOCAL OPERATOR STUDIO'));
  let p=await api('/api/pair',{method:'POST',body:{code:'coxy-dialog-unit-test'}});
  assert.equal(p.status,200);
  const cookie=p.cookie.split(';')[0],csrf=p.body.csrf;
  p=await api('/api/wallet/check',{method:'POST',body:{id:'preview'},cookie,csrf});
  assert.equal(p.status,202);
  const waiting=await eventually(async()=>{const x=await api('/api/summary',{cookie});return x.body.pendingInput?.mode==='password'?x.body:null;});
  assert.equal(waiting.operation.kind,'wallet-check');
  assert.equal(waiting.pendingInput.mode,'password');
  assert.equal(waiting.pendingInput.choices.length,0);
  assert.doesNotMatch(JSON.stringify(waiting),/dummy-fixture-only/);
  p=await api('/api/input',{method:'POST',body:{value:'dummy-fixture-only'},cookie,csrf});assert.equal(p.status,200);
  await eventually(async()=>{const x=await api('/api/summary',{cookie});return !x.body.active?x.body:null;});
  const balance=await api('/api/wallet/overview?id=preview',{cookie});
  assert.equal(balance.body.balances.synced,true);
  assert.equal(balance.body.balances.night,'0');
  assert.equal(balance.body.balances.dust,'0');
  assert.doesNotMatch(JSON.stringify(balance.body),/dummy-fixture-only|PLACEHOLDER_ENCRYPTED_FILE/);
  const post=await api('/api/summary',{cookie});
  assert.doesNotMatch(JSON.stringify(post.body),/dummy-fixture-only/);
  p=await api('/api/input',{method:'POST',body:{value:'extra'},cookie,csrf});assert.equal(p.status,400);
 }finally{child.kill('SIGTERM');rmSync(root,{recursive:true,force:true});}
});
