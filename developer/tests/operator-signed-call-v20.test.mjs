import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
const ROOT=resolve(import.meta.dirname,'../operator-studio');
async function run(file,env,answer){
  return new Promise((resolve,reject)=>{
    const cp=spawn(process.execPath,[join(ROOT,'contract-call-operator.mjs'),file],{env,stdio:['pipe','pipe','pipe']});
    let out='';cp.stdout.on('data',d=>out+=d);cp.stderr.on('data',d=>out+=d);
    cp.once('close',code=>resolve({code,out}));cp.once('error',reject);cp.stdin.end(answer+'\n');
  });
}
test('v20 isolated public call adapter requires explicit approval, guards uncertain duplicate submissions and produces real SDK-format public receipt',async()=>{
  const d=mkdtempSync(join(tmpdir(),'coxy-contract-call-v20-'));
  const app=join(d,'app'),requests=join(app,'.coxy-studio-call-requests');mkdirSync(requests,{recursive:true});
  const adapter=join(d,'adapter.mjs');writeFileSync(adapter,`export async function createContractSession(){return {async call({circuit,args}){if(circuit!=='release'||args[0]!=='100')throw Error('Invalid fixture');return {txId:'${'c'.repeat(64)}',blockHeight:123};},async close(){}}}`);
  const env={...process.env,COXY_ISSUER_APP_DIR:app,COXY_STUDIO_CALL_RUNTIME:adapter};
  const make=()=>{const file=join(requests,'Demo-r.json');writeFileSync(file,JSON.stringify({schema:'coxy-studio-contract-call-v1',network:'preview',name:'Demo',circuit:'release',contractAddress:'a'.repeat(64),args:['100']}));return file;};
  try{
    let f=make(),r=await run(f,env,'NO');assert.notEqual(r.code,0);assert.match(r.out,/CANCELLED_NO_SUBMISSION/);
    assert.equal(existsSync(join(app,'.coxy-studio-call-guards','Demo.pending.json')),false);
    f=make();r=await run(f,env,'YES');assert.equal(r.code,0);assert.match(r.out,/Transaction ID: 0x[c]{64}/);
    assert.equal(existsSync(f),false);
    const guard=JSON.parse(readFileSync(join(app,'.coxy-studio-call-guards','Demo.pending.json'),'utf8'));
    assert.equal(guard.status,'SUBMITTED_VERIFY_INCLUSION');assert.equal(guard.transactionId,'c'.repeat(64));
    f=make();r=await run(f,env,'YES');assert.notEqual(r.code,0);assert.match(r.out,/UNRESOLVED_CONTRACT_CALL_GUARD/);
  }finally{rmSync(d,{recursive:true,force:true});}
});
