import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {readIssuerPublicStatus,validateIssuerTransfer,SHIELDED_PREVIEW} from '../operator-studio/issuer-console.mjs';

const ROOT=resolve(import.meta.dirname,'../operator-studio');
const RECIPIENT='mn_shield-addr_preview1q93gane4m5m4suqz88y5u8zeeskw390ytlqg34sufguy0u7z34wjxq8zk5nyz82603mqx430vjx9j3lp2w40zfn59yllt5tyf07ej2gzpc7gg';
const CONTRACT='35fdade4bc505a06835cf0a6bc0ceaf622f73e2338da4862ef924557402c74bb';
const deployment={network:'preview',contractAddress:CONTRACT,artifactName:'coxy-preview-shielded-test-ledger9-v2'};
const req=(amount='3',recipient=RECIPIENT)=>({deployment,recipient,amount,confirm:`TRANSFER ${amount} TO ${recipient}`,walletExists:true});

test('v21 issuer transfer input validation, exact confirmation, never assumes CMT balance',()=>{
  assert.equal(SHIELDED_PREVIEW.test(RECIPIENT),true);
  assert.deepEqual(validateIssuerTransfer(req()),{recipient:RECIPIENT,amount:'3',contractAddress:CONTRACT});
  for(const value of ['0','-1','1.2','001','9999999999999999999999','', 'abc']){
    assert.throws(()=>validateIssuerTransfer(req(value)),/CMT_AMOUNT/);
  }
  assert.throws(()=>validateIssuerTransfer(req('1','mn_addr_preview1abcdef')),/SHIELDED/);
  assert.throws(()=>validateIssuerTransfer({...req(),confirm:'YES'}),/CONFIRMATION/);
  assert.throws(()=>validateIssuerTransfer({...req(),walletExists:false}),/WALLET_NOT_FOUND/);
  assert.throws(()=>validateIssuerTransfer({...req(),deployment:{...deployment,network:'mainnet'}}),/ISSUER_REQUIRED/);
});

test('v21 public issuer status reads ONLY public checkpoint and nonsecret journal metadata',()=>{
  const d=mkdtempSync(join(tmpdir(),'coxy-issuer-public-v21-'));
  try{
    writeFileSync(join(d,'wallet.enc.json'),'PRIVATE_WALLET_BYTES_SENTINEL');
    writeFileSync(join(d,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:'mn_addr_preview1qjrnstzng6cmskjlfcslhmkwrkjppvdntm4dwkq4jj4t6myrmeuqlgganr',seed:'SECRET_SENTINEL'}));
    writeFileSync(join(d,'issuer-events.jsonl'),[
      JSON.stringify({operation:'mint',status:'TRANSACTION_RETURNED',amount:400,nonceIndex:2,blockHeight:455500}),
      JSON.stringify({operation:'mint',status:'ONCHAIN_NONCE_CONFIRMED',nonceIndex:2}),
      JSON.stringify({operation:'transfer',status:'SUBMITTED_NOT_RECIPIENT_CONFIRMED',amount:20,recipient:RECIPIENT,txId:'a'.repeat(64)}),
    ].join('\n')+'\n');
    const result=readIssuerPublicStatus(d);
    assert.equal(result.walletPresent,true);
    assert.equal(result.lastMintEvent.nonceIndex,2);
    assert.equal(result.lastTransferEvent.status,'SUBMITTED_NOT_RECIPIENT_CONFIRMED');
    assert.equal(result.lastTransferEvent.transactionId,'a'.repeat(64));
    assert.match(JSON.stringify(result),/PRIVATE_NOT_VERIFIED/);
    assert.doesNotMatch(JSON.stringify(result),/SENTINEL|"amount"|"recipient"/);
  }finally{rmSync(d,{recursive:true,force:true});}
});

test('v21 public issuer status skips symbolic-linked journal without following it',()=>{
 const d=mkdtempSync(join(tmpdir(),'coxy-public-v21-'));
 try{writeFileSync(join(d,'outside.txt'),'SECRET_SENTINEL');symlinkSync(join(d,'outside.txt'),join(d,'issuer-events.jsonl'));
   assert.equal(readIssuerPublicStatus(d).lastMintEvent,null);
 }finally{rmSync(d,{recursive:true,force:true});}
});

test('v21 paired Studio API routes actual transfer to isolated original CLI with separate cancellation',async()=>{
 const d=mkdtempSync(join(tmpdir(),'coxy-issuer-route-v21-'));
 const toolkit=join(d,'toolkit'),app=join(d,'app'),vault=join(d,'.local/share/coxy-midnight-issuer/preview-cmt-v2-isolated'),otherVault=join(d,'.local/share/coxy-midnight-issuer/preview'),port=27000+Math.floor(Math.random()*4000);
 mkdirSync(toolkit);mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed'),{recursive:true});mkdirSync(vault,{recursive:true});mkdirSync(otherVault,{recursive:true});
 writeFileSync(join(vault,'wallet.enc.json'),'ENCRYPTED_TEST_FIXTURE');
 writeFileSync(join(app,'issuer-public.json'),JSON.stringify(deployment));
 writeFileSync(join(toolkit,'coxy-issuer.sh'),`#!/bin/bash
set -e
case "$1" in
  status) echo 'CONTRACT_STATE_READ_CONFIRMED' ;;
  wallet-ready) echo 'SYNC COMPLETE, DUST READY' ;;
  transfer)
    echo "TRANSFER_RAW_ARGS: $2 $3 $4"
    printf 'Local encrypted issuer wallet password (hidden): '
    stty -echo; IFS= read -r p; stty echo; echo ''
    printf '1. TRANSFER\\n0. Cancel (default)\\nChoose [0]: '
    IFS= read -r answer
    echo "CHOICE: $answer" ;;
  *) echo 'Invalid CLI action' >&2; exit 9;;
esac
`);
 const child=spawn(process.execPath,[join(ROOT,'server.mjs')],{
  env:{...process.env,HOME:d,COXY_STUDIO_TOOLKIT_ROOT:toolkit,COXY_STUDIO_APP_DIR:app,
    COXY_STUDIO_CMT_VAULT_DIR:vault,COXY_STUDIO_DEFAULT_VAULT_DIR:otherVault,
    COXY_STUDIO_PORT:String(port),COXY_STUDIO_TEST_PAIR_CODE:'test-code-v21'},stdio:['ignore','pipe','pipe']});
 const base=`http://127.0.0.1:${port}`;let out='';child.stdout.on('data',x=>out+=x.toString());child.stderr.on('data',x=>out+=x.toString());
 const wait=async callback=>{for(let i=0;i<100;i++){const r=await callback();if(r)return r;await sleep(80);}throw Error('TEST_TIMEOUT: '+out);};
 const call=async(path,{method='GET',body,cookie='',csrf=''}={})=>{
   const h={Origin:base,Host:`127.0.0.1:${port}`};if(body)h['Content-Type']='application/json';if(cookie)h['Cookie']=cookie;if(csrf)h['X-Coxy-CSRF']=csrf;
   const r=await fetch(base+path,{method,headers:h,body:body?JSON.stringify(body):undefined});
   return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')};
 };
 try{
   await wait(()=>out.includes('LOCAL OPERATOR STUDIO'));
   let r=await call('/api/pair',{method:'POST',body:{code:'test-code-v21'}});
   assert.equal(r.status,200);const cookie=r.cookie.split(';')[0],csrf=r.body.csrf;
   r=await call('/api/summary',{cookie});assert.equal(r.body.issuerPublic.walletPresent,true);
   r=await call('/api/issuer/send',{method:'POST',cookie,csrf,body:{amount:'3',recipient:'bad',confirm:'no',contractAddress:CONTRACT}});
   assert.equal(r.status,400);assert.match(r.body.error,/SHIELDED/);
   r=await call('/api/issuer/send',{method:'POST',cookie,csrf,body:{amount:'3',recipient:RECIPIENT,confirm:'wrong',contractAddress:CONTRACT}});
   assert.equal(r.status,400);assert.match(r.body.error,/EXACT_CONFIRMATION/);
   const body={amount:'3',recipient:RECIPIENT,confirm:`TRANSFER 3 TO ${RECIPIENT}`,contractAddress:CONTRACT};
   r=await call('/api/issuer/send',{method:'POST',cookie,body});assert.equal(r.status,403);
   r=await call('/api/issuer/send',{method:'POST',cookie,csrf,body});assert.equal(r.status,202);
   await wait(async()=>{const s=await call('/api/summary',{cookie});return s.body.console.includes('password (hidden)')?s.body:null;});
   r=await call('/api/summary',{cookie});assert.equal(r.body.operation.kind,'issuer-transfer');
   r=await call('/api/issuer/send',{method:'POST',cookie,csrf,body});assert.equal(r.status,409);
   r=await call('/api/input',{method:'POST',cookie,csrf,body:{value:'MOCK_PASSWORD_DO_NOT_LOG'}});assert.equal(r.status,200);
   await wait(async()=>{const s=await call('/api/summary',{cookie});return s.body.console.includes('Choose [0]')?s.body:null;});
   r=await call('/api/input',{method:'POST',cookie,csrf,body:{value:'7'}});assert.equal(r.status,400);
   r=await call('/api/input',{method:'POST',cookie,csrf,body:{value:'0'}});assert.equal(r.status,200);
   const completed=await wait(async()=>{const s=await call('/api/summary',{cookie});return !s.body.active&&s.body.console.includes('CHOICE: 0')?s.body:null;});
   assert.match(completed.console,/TRANSFER_RAW_ARGS:/);
   assert.match(completed.console,/--execute/);
   assert.doesNotMatch(completed.console,/MOCK_PASSWORD_DO_NOT_LOG/);
   r=await call('/api/issuer/check',{method:'POST',cookie,csrf,body:{mode:'contract'}});assert.equal(r.status,202);
   await wait(async()=>{const s=await call('/api/summary',{cookie});return !s.body.active&&s.body.console.includes('CONTRACT_STATE_READ_CONFIRMED')?s.body:null;});
 }finally{child.kill('SIGTERM');rmSync(d,{recursive:true,force:true});}
});
