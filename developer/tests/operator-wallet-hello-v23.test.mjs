import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {setTimeout as sleep} from 'node:timers/promises';
import {readPublicFundingSnapshot} from '../operator-studio/funding-view.mjs';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
import {inspectContract} from '../operator-studio/contract-interact.mjs';
import {qrMatrix} from '../operator-studio/wallet-qr.mjs';
const ROOT=resolve(import.meta.dirname,'../operator-studio');
const NIGHT='mn_addr_preview1qjrnstzng6cmskjlfcslhmkwrkjppvdntm4dwkq4jj4t6myrmeuqlgganr';
const SHIELD='mn_shield-addr_preview1q93gane4m5m4suqz88y5u8zeeskw390ytlqg34sufguy0u7z34wjxq8zk5nyz82603mqx430vjx9j3lp2w40zfn59yllt5tyf07ej2gzpc7gg';
const c=content=>createHash('sha256').update(content).digest('hex');
const sha='b'.repeat(64);
const source=`pragma language_version 0.29;\nexport ledger message: Opaque<"string">;\nexport circuit storeMessage(newMessage: Opaque<"string">): [] {\n  message = disclose(newMessage);\n}\n`;
function fixture(){
 const d=mkdtempSync(join(tmpdir(),'coxy-wallet-hello-v23-'));
 const app=join(d,'app'),toolkit=join(d,'toolkit'),vault=join(d,'.local/share/coxy-midnight-issuer/preview');
 const cmt=join(d,'.local/share/coxy-midnight-issuer/preview-cmt-v2-isolated');
 for(const dir of [join(app,'contract'),join(app,'managed','hello_demo','compiler'),join(app,'managed','hello_demo','contract'),join(app,'student-deployments'),toolkit,vault,cmt])mkdirSync(dir,{recursive:true});
 writeFileSync(join(app,'contract','hello_demo.compact'),source);
 writeFileSync(join(app,'contract','hello_demo.template.json'),JSON.stringify({name:'hello'}));
 writeFileSync(join(app,'managed','hello_demo','.coxy-build.json'),JSON.stringify({sha256:c(source)}));
 writeFileSync(join(app,'managed','hello_demo','contract','index.js'),'export class Contract {}');
 writeFileSync(join(app,'managed','hello_demo','compiler','contract-info.json'),JSON.stringify({
   circuits:[{name:'storeMessage',proof:true,pure:false,arguments:[{name:'newMessage',type:{'type-name':'Opaque'}}]}],witnesses:[],ledger:[{name:'message',storage:'Opaque'}]
 }));
 writeFileSync(join(app,'student-deployments','hello_demo.preview.json'),JSON.stringify({network:'preview',contractAddress:sha}));
 writeFileSync(join(vault,'wallet.enc.json'),'TEST_ENCRYPTED_WALLET_CONTENT_PRIVATE');
 writeFileSync(join(vault,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:NIGHT,shieldedAddress:SHIELD,seed:'NEVER_EXPOSED_SENTINEL',dustAddress:'mn_dust-addr_preview1'+('q'.repeat(58))}));
 writeFileSync(join(cmt,'wallet.enc.json'),'TEST_ENCRYPTED_CMT_WALLET_CONTENT_PRIVATE');
 writeFileSync(join(toolkit,'coxy-issuer.sh'),`#!/bin/bash
case "$1" in
 wallet-ready)
  echo 'Status: SYNC COMPLETE'
  echo 'tNIGHT balance : 10,000 tNIGHT (confirmed SDK balance)'
  echo 'tDUST balance : 13,096.22 tDUST'
  echo 'WALLET READINESS: DUST READY';;
 contract-call)
  printf 'New Hello World message [0=Cancel]: '
  IFS= read -r msg
  echo "PUBLIC_MESSAGE_LEN: \${#msg}"
  printf '1. SEND MESSAGE\\n0. Cancel (default)\\nChoose [0]: '
  IFS= read -r answer
  if [ "$answer" != 1 ]; then echo 'CANCELLED';exit 2;fi
  echo 'CONTRACT_STATE_READ_CONFIRMED';;
 *) echo 'Unsupported mock';exit 11;;
esac
`);
 return {d,app,toolkit,vault,cmt};
}
async function waitUntil(fn,tries=110){for(let i=0;i<tries;i++){const x=await fn();if(x)return x;await sleep(60);}throw Error('TEST_TIMEOUT');}
test('v23 wallet QR is an offline matrix; public metadata never exposes private vault fields',()=>{
 for(const address of [NIGHT,SHIELD]){const qr=qrMatrix(address);assert(qr.getModuleCount()>20);assert(qr.isDark(0,0));}
 assert.throws(()=>qrMatrix('PRIVATE'),/INVALID_PUBLIC/);
 const f=fixture();try{const a=readPublicFundingSnapshot(f.vault);
  assert.equal(a.nightAddress,NIGHT);assert.equal(a.shieldedAddress,SHIELD);assert.doesNotMatch(JSON.stringify(a),/SENTINEL|seed|encrypted/i);
 }finally{rmSync(f.d,{recursive:true,force:true});}
});
test('v23 recognizes actual original Hello storeMessage, not arbitrary similarly named contracts',()=>{
 const f=fixture();try{const w=new ContractWorkspace({app:f.app,toolkit:f.toolkit,defaultVault:f.vault,cmtVault:f.cmt});
  assert.equal(inspectContract(w,'hello_demo').guidedHello,true);
  writeFileSync(join(f.app,'contract','hello_demo.compact'),source.replace('message = disclose(newMessage);','message = newMessage;'));
  assert.equal(inspectContract(w,'hello_demo').guidedHello,false);
 }finally{rmSync(f.d,{recursive:true,force:true});}
});
test('v23 markup offers Wallet and genuine on-chain Hello message action, no decorative AI logo',()=>{
 const html=readFileSync(join(ROOT,'index.html'),'utf8');
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
 for(const id of ['ideWalletDashboard','walletChoice','walletNightBalance','walletDustBalance','walletQr','walletReceiveAddress','walletSendForm','walletOpenMint','walletTransactions','dappLiveReceipt'])assert(ids.includes(id),id);
 assert.match(html,/data-pg-view="wallet"/);assert.doesNotMatch(html,/<span class="ide-symbol">/);
 const frontend=readFileSync(join(ROOT,'studio.mjs'),'utf8');assert.match(frontend,/guided-message/);
});
test('v23 localhost wallet sync and Hello typed message use the original CLI, keep final approval, correlate on-chain receipt',async()=>{
 const f=fixture(),port=28500+Math.floor(Math.random()*500),indexPort=29500+Math.floor(Math.random()*500);
 let indexHash='a'.repeat(64);
 const indexer=createServer(async(req,res)=>{
  const chunks=[];for await(const piece of req)chunks.push(piece);
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const data=body.query.includes('contractAction')?
    {contractAction:{__typename:'ContractCall',entryPoint:'storeMessage',transaction:{hash:indexHash,block:{height:999}}}}:
    {transactions:[{hash:indexHash,transactionResult:{status:'SUCCESS'}}]};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data}));
 });
 await new Promise(ok=>indexer.listen(indexPort,'127.0.0.1',ok));
 const child=spawn(process.execPath,[join(ROOT,'server.mjs')],{env:{...process.env,HOME:f.d,COXY_STUDIO_TOOLKIT_ROOT:f.toolkit,COXY_STUDIO_APP_DIR:f.app,
   COXY_STUDIO_CMT_VAULT_DIR:f.cmt,COXY_STUDIO_DEFAULT_VAULT_DIR:f.vault,
   COXY_STUDIO_PORT:String(port),COXY_STUDIO_TEST_PAIR_CODE:'wallet-hello-local-test',COXY_STUDIO_TEST_INDEXER_ENDPOINT:`http://127.0.0.1:${indexPort}`},stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',x=>log+=x.toString());child.stderr.on('data',x=>log+=x.toString());
 const host=`http://127.0.0.1:${port}`;
 const call=async(path,{method='GET',body,cookie='',csrf=''}={})=>{
   const headers={Host:`127.0.0.1:${port}`,Origin:host};if(body)headers['Content-Type']='application/json';if(cookie)headers.Cookie=cookie;if(csrf)headers['X-Coxy-CSRF']=csrf;
   const r=await fetch(host+path,{method,headers,body:body?JSON.stringify(body):undefined});return {code:r.status,data:await r.json(),setCookie:r.headers.get('set-cookie')};
 };
 try{
  await waitUntil(()=>log.includes('LOCAL OPERATOR STUDIO'));
  const paired=await call('/api/pair',{method:'POST',body:{code:'wallet-hello-local-test'}});
  assert.equal(paired.code,200);const cookie=paired.setCookie.split(';')[0],csrf=paired.data.csrf;
  let r=await call('/api/wallet/overview?id=preview');assert.equal(r.code,401);
  r=await call('/api/wallet/overview?id=preview',{cookie});assert.equal(r.code,200);
  assert.equal(r.data.unshieldedAddress,NIGHT);assert.equal(r.data.shieldedAddress,SHIELD);
  assert.equal(r.data.balances,null);assert.doesNotMatch(JSON.stringify(r.data),/NEVER_EXPOSED_SENTINEL/);
  r=await call('/api/wallet/check',{method:'POST',cookie,csrf,body:{id:'preview'}});assert.equal(r.code,202);
  await waitUntil(async()=>!(await call('/api/summary',{cookie})).data.active);
  r=await call('/api/wallet/overview?id=preview',{cookie});assert.equal(r.data.balances.night,'10,000');assert.equal(r.data.balances.dust,'13,096.22');
  const message='Test on-chain message 2026';
  const base={action:'guided-message',name:'hello_demo',circuit:'storeMessage',args:[message],contractAddress:sha,confirm:'CALL hello_demo.storeMessage ON PREVIEW'};
  r=await call('/api/contract/action',{method:'POST',cookie,csrf,body:{...base,args:['bad\nnewline']}});assert.equal(r.code,400);
  r=await call('/api/contract/action',{method:'POST',cookie,csrf,body:base});assert.equal(r.code,202);
  const activeLog=await waitUntil(async()=>{const x=(await call('/api/summary',{cookie})).data;return x.console.includes('PUBLIC_MESSAGE_LEN:')&&x.console.includes('Choose [0]:')?x:null;});
  assert.match(activeLog.console,/PUBLIC_MESSAGE_LEN: 26/);
  assert.equal(activeLog.active,true,'original CLI waits for separate approval');
  r=await call('/api/input',{method:'POST',cookie,csrf,body:{value:'7'}});assert.equal(r.code,400);
  indexHash='c'.repeat(64); // Fake indexer now moves to the newly accepted action.
  r=await call('/api/input',{method:'POST',cookie,csrf,body:{value:'1'}});assert.equal(r.code,200);
  await waitUntil(async()=>!(await call('/api/summary',{cookie})).data.active);
  const receipt=await waitUntil(async()=>{const x=(await call('/api/contract/receipt?name=hello_demo',{cookie})).data;return x.status==='ONCHAIN_CALL_SUCCESS'?x:null;});
  assert.equal(receipt.transactionId,'c'.repeat(64));
  assert.equal(receipt.blockHeight,999);
  assert.doesNotMatch(JSON.stringify(receipt),/NEVER_EXPOSED_SENTINEL/);
 }finally{child.kill('SIGTERM');indexer.close();rmSync(f.d,{recursive:true,force:true});}
});
