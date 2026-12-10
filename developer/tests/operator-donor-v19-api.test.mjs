import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,chmodSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const ROOT=resolve(import.meta.dirname,'../operator-studio');
const night='mn_addr_preview1pcexkd0cn32g67j0qawuplqwh0fu4s0ytjerfxcz7h8rs9zp7u4q0rq2lf';
const dust='mn_dust-addr_preview1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
const targetNight='mn_addr_preview1'+'p'.repeat(60);
const targetDust='mn_dust-addr_preview1'+'r'.repeat(50);
const sha=s=>createHash('sha256').update(s).digest('hex');
async function until(testFn){for(let i=0;i<50;i++){if(await testFn())return;await sleep(100);}throw Error('SERVER_START_TIMEOUT');}
test('v19 imports funded encrypted local vault, keeps secrets out, and gates Preview sends on reviewed private runtime',async()=>{
 const home=mkdtempSync(join(tmpdir(),'coxy-funding-api-v19-'));
 const app=join(home,'issuer-app'),toolkit=join(home,'toolkit'),port=26500+Math.floor(Math.random()*400);
 mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed'));mkdirSync(join(app,'modules'));mkdirSync(toolkit);
 const source='pragma language_version 0.29;\n// demo fixture\n';
 writeFileSync(join(app,'contract/Demo.compact'),source);writeFileSync(join(app,'contract/Demo.template.json'),'{}');
 for(const name of ['issuer-main.mjs','issuer-engine.mjs','issuer-vault.mjs','issuer-spec.mjs'])writeFileSync(join(app,'modules',name),'// mock');
 for(const dir of ['compiler','contract','keys','zkir'])mkdirSync(join(app,'managed/Demo',dir),{recursive:true});
 const build=join(app,'managed/Demo');
 writeFileSync(join(build,'compiler/contract-info.json'),JSON.stringify({'runtime-version':'0.22.0','compiler-version':'0.37.0','language-version':'0.29.0',circuits:[{name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'secret',type:{'type-name':'Bytes',length:32}}]},{name:'mintToIssuer',pure:false,proof:true,arguments:[{name:'amount'},{name:'nonceIndex'}]}],witnesses:['issuerMinterSecret','issuerNonceSeed'].map(name=>({name,'result type':{'type-name':'Bytes',length:32}}))}));
 writeFileSync(join(build,'compiler/contract-manifest.json'),'{}');writeFileSync(join(build,'contract/index.js'),'// no signing code');
 for(const f of ['keys/mintToIssuer.prover','keys/mintToIssuer.verifier','zkir/mintToIssuer.zkir'])writeFileSync(join(build,f),'mock asset');
 writeFileSync(join(build,'.coxy-build.json'),JSON.stringify({sha256:sha(source)}));
 const cli=join(toolkit,'coxy-issuer.sh');writeFileSync(cli,"#!/bin/bash\necho PRIVATE_MOCK_WALLET_CHECK\n");chmodSync(cli,0o700);
 const vaultBase=join(home,'.local/share/coxy-midnight-issuer');
 const cmt=join(vaultBase,'preview-cmt-v2-isolated');mkdirSync(cmt,{recursive:true});writeFileSync(join(cmt,'wallet.enc.json'),'ENCRYPTED_MOCK');
 writeFileSync(join(cmt,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:night,dustAddress:dust,seed:'SECRET_SHOULD_NOT_LEAK'}));
 const cmtProject=join(app,'.coxy-studio-isolated-issuers/Demo');
 const adapter=join(home,'private-runtime.mjs');writeFileSync(adapter,'export function createFundingSession(){}');
 const mockTerm=join(home,'mockterm.sh'),command=join(home,'invocation.txt');
 writeFileSync(mockTerm,`#!/bin/sh\nprintf '%s' "$4" > '${command}'\nexit 0\n`);chmodSync(mockTerm,0o700);
 const srv=spawn(process.execPath,[join(ROOT,'server.mjs')],{env:{...process.env,HOME:home,COXY_STUDIO_TOOLKIT_ROOT:toolkit,
   COXY_STUDIO_APP_DIR:app,COXY_STUDIO_PORT:String(port),COXY_STUDIO_TERMINAL_BIN:mockTerm,COXY_STUDIO_FUNDING_RUNTIME:adapter,
   COXY_STUDIO_TEST_PAIR_CODE:'fixture-pair-code'},stdio:['ignore','pipe','pipe']});
 let log='';srv.stdout.on('data',d=>log+=d);srv.stderr.on('data',d=>log+=d);
 const base='http://127.0.0.1:'+port;
 const call=async(path,{method='GET',body,auth}={})=>{const headers={Origin:base};
    if(body)headers['Content-Type']='application/json';if(auth){headers.Cookie=auth.cookie;headers['X-Coxy-CSRF']=auth.csrf;}
    const r=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined});return {status:r.status,json:await r.json(),cookie:r.headers.get('set-cookie')};};
 try{
   await until(()=>log.includes('LOCAL OPERATOR STUDIO'));
   let r=await call('/api/pair',{method:'POST',body:{code:'fixture-pair-code'}});
   assert.equal(r.status,200);const auth={cookie:r.cookie.split(';')[0],csrf:r.json.csrf};
   r=await call('/api/funding-wallets',{auth});assert.equal(r.status,200);assert.equal(r.json.signerReady,true);
   assert.equal(r.json.wallets.find(w=>w.id==='cmt').nightAddress,night);
   assert.ok(!JSON.stringify(r.json).includes('SECRET_SHOULD_NOT_LEAK'));
   r=await call('/api/funding-wallet/import',{method:'POST',auth,body:{label:'Donor',folder:cmt,build:'coxy-preview-shielded-test-ledger9-v2'}});
   assert.equal(r.status,201);assert.equal(r.json.wallet.id,'cmt');
   r=await call('/api/funding-wallet/check',{method:'POST',auth,body:{walletId:'cmt'}});
   assert.equal(r.status,202);await until(()=>existsSync(command));assert.match(readFileSync(command,'utf8'),/wallet-ready/);
   r=await call('/api/funding-wallet/fund',{method:'POST',auth,body:{walletId:'cmt',destinationProject:'Demo',phase:'send-night',recipient:targetNight,amountNight:'10',confirm:'SEND PREVIEW NIGHT'}});
   assert.equal(r.status,400);assert.match(r.json.error,/SELECT_FUNDED_TARGET/);
   r=await call('/api/issuer-profile/prepare',{method:'POST',auth,body:{name:'Demo'}});assert.equal(r.status,201);
   const targetVault=join(vaultBase,'studio-projects/Demo');mkdirSync(targetVault,{recursive:true});
   writeFileSync(join(targetVault,'wallet.enc.json'),'OTHER_ENCRYPTED_MOCK');
   writeFileSync(join(targetVault,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:targetNight,dustAddress:targetDust}));
   r=await call('/api/funding-wallet/fund',{method:'POST',auth,body:{walletId:'cmt',destinationProject:'Demo',phase:'send-night',recipient:dust,amountNight:'10',confirm:'SEND PREVIEW NIGHT'}});
   assert.equal(r.status,400);assert.match(r.json.error,/INVALID_PREVIEW/);
   r=await call('/api/funding-wallet/fund',{method:'POST',auth,body:{walletId:'project:Demo',destinationProject:'Demo',phase:'send-night',recipient:targetNight,amountNight:'10',confirm:'SEND PREVIEW NIGHT'}});
   assert.equal(r.status,400);assert.match(r.json.error,/MUST_BE_DIFFERENT/);
   r=await call('/api/funding-wallet/fund',{method:'POST',auth,body:{walletId:'cmt',destinationProject:'Demo',phase:'send-night',recipient:targetNight,amountNight:'10',confirm:'SEND PREVIEW NIGHT'}});
   assert.equal(r.status,202);await until(()=>readFileSync(command,'utf8').includes('funding-operator.mjs'));
   const privateInvocation=readFileSync(command,'utf8');assert.match(privateInvocation,/send-night/);assert.match(privateInvocation,/--amount-night/);
   assert.ok(!JSON.stringify(r.json).includes('SECRET_SHOULD_NOT_LEAK'));
   r=await call('/api/funding-wallet/fund',{method:'POST',auth,body:{walletId:'cmt',destinationProject:'Demo',phase:'designate-dust',recipient:targetDust,confirm:'REDIRECT PREVIEW DUST'}});
   assert.equal(r.status,202);await until(()=>readFileSync(command,'utf8').includes('designate-dust'));
   assert.match(readFileSync(command,'utf8'),/--recipient/);
 }finally{srv.kill('SIGTERM');rmSync(home,{recursive:true,force:true});}
});
