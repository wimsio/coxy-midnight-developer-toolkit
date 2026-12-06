/** Offline integration and property tests; no real wallet, indexer or transactions. */
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,existsSync,rmSync,symlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {
  textSha256,validName,loadDeploymentRecord,validatePublicMessage,
  extractTransaction,assessInteraction,waitForMatchingState,renderLedgerState
} from '../modules/student-interaction-core.mjs';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const tmp=mkdtempSync(join(tmpdir(),'coxy-student-interaction-test-'));
const app=join(tmp,'student app');
const vault=join(tmp,'vault');
const name='my-hello-five';
const address='1e2e47b5abf1268a253e71d641b11c84e7e4fe60dc784701033c64c1871684fb';
let assertions=0;
function check(expr,message){assert.ok(expr,message);assertions++;}
function equal(a,b,message){assert.equal(a,b,message);assertions++;}
function throws(fn,re){assert.throws(fn,re);assertions++;}
function mkfile(path,content){mkdirSync(resolve(path,'..'),{recursive:true});writeFileSync(path,content);}
function exec(op) {
  return spawnSync(process.execPath,[join(app,'modules/student-interact.mjs'),op,name],{
    cwd:app,encoding:'utf8',env:{...process.env,COXY_ISSUER_APP_DIR:app,COXY_ISSUER_VAULT_DIR:vault},timeout:12000
  });
}
try {
  const source=readFileSync(join(root,'templates/hello.compact'),'utf8');
  const sha=textSha256(source);
  mkfile(join(app,'contract',`${name}.compact`),source);
  mkfile(join(app,'contract',`${name}.template.json`),JSON.stringify({schema:'coxy-student-template-1',template:'hello',sourceSha256:sha}));
  mkfile(join(app,'managed',name,'.coxy-build.json'),JSON.stringify({sha256:sha,compiler:'0.37.0',compactRuntime:'0.22.0'}));
  mkfile(join(app,'managed',name,'compiler/contract-info.json'),JSON.stringify({'runtime-version':'0.22.0'}));
  mkfile(join(app,'managed',name,'contract/index.js'),"export const ledger = data => data; export class Contract {}\n");
  mkfile(join(app,'managed',name,'contract/index.d.ts'),'export declare class Contract {};\n');
  mkfile(join(app,'student-deployments',`${name}.preview.json`),JSON.stringify({schema:'coxy-classroom-deployment-v1',name,template:'hello',network:'preview',contractAddress:address,sourceSha256:sha,status:'CONTRACT_STATE_READ_CONFIRMED'}));
  mkdirSync(join(app,'modules'),{recursive:true});
  for(const m of ['student-interaction-core.mjs','student-interact.mjs','issuer-vault.mjs','issuer-spec.mjs','confirm-action.mjs'])
    copyFileSync(join(root,'modules',m),join(app,'modules',m));
  mkfile(join(app,'package.json'),JSON.stringify({type:'module'}));
  // Controlled test only: stubs for public read endpoints, NEVER used by production.
  const indexer=join(app,'node_modules/@midnightntwrk/midnight-js-indexer-public-data-provider');
  const runtime=join(app,'node_modules/@midnight-ntwrk/compact-runtime');
  mkfile(join(indexer,'package.json'),JSON.stringify({type:'module',exports:'./index.js'}));
  mkfile(join(indexer,'index.js'),`export const indexerPublicDataProvider = () => ({
    queryContractState: async () => ({ contractState:{deserialize:() => ({data:{message:'Initial public message'}})}}),
    watchForTxData: async () => ({status:'SucceedEntirely',blockHeight:12345})
  });\n`);
  mkfile(join(runtime,'package.json'),JSON.stringify({type:'module',exports:'./index.js'}));
  mkfile(join(runtime,'index.js'),'export class ContractState {}\n');
  check(loadDeploymentRecord(app,name).contractAddress===address,'record load');
  check(loadDeploymentRecord(app,name).template==='hello','template');
  throws(()=>validName('../etc'),/INVALID_STUDENT/);
  throws(()=>validName('foo;echo'),/INVALID_STUDENT/);
  equal(validatePublicMessage('  Hello Midnight!  '),'Hello Midnight!');
  equal(validatePublicMessage('Cafe\u0301'),'Café');
  for(const bad of ['','0','\u001b[31mxx','a\nb','a\u202eb','x'.repeat(241)]) throws(()=>validatePublicMessage(bad),/MESSAGE_/);
  for(let i=0;i<80;i++) {
    const msg=randomBytes(20).toString('hex');
    equal(validatePublicMessage(msg),msg,'property: printable data preserved');
  }
  equal(extractTransaction({public:{txId:'a'.repeat(32),blockHeight:100}}).blockHeight,100);
  equal(extractTransaction({public:{txId:'a',blockHeight:0}}).txId,null);
  const status={beforeMessage:'Old',expectedMessage:'New',afterMessage:'New',transaction:{txId:'a'.repeat(32),blockHeight:20},observedStatus:'SucceedEntirely'};
  check(assessInteraction(status).verified,'both independent checks');
  for(const item of [
    {...status,observedStatus:'UNKNOWN'},
    {...status,observedStatus:'FailFallible'},
    {...status,transaction:{txId:null,blockHeight:20}},
    {...status,transaction:{txId:'a'.repeat(32),blockHeight:null}},
    {...status,afterMessage:'Old'},
    {...status,beforeMessage:'New'}
  ]) check(!assessInteraction(item).verified,'failure mode cannot pass');
  let reads=0;
  const polled=await waitForMatchingState(async()=> ++reads===3?'New':'Old','New',{attempts:5,pauseMs:0,sleep:async()=>{}});
  check(polled.matched && polled.attempts===3,'state poll');
  check(!((await waitForMatchingState(async()=>null,'New',{attempts:1,pauseMs:0})).matched),'not found not confirmed');
  check(renderLedgerState({counter:2n}).includes('"2"'),'BigInt readable');
  // A public read must not open or create a vault.
  let res=exec('state');
  equal(res.status,0,`state command should pass: ${res.stderr}`);
  check(res.stdout.includes('Initial public message'),'public state displayed');
  check(res.stdout.includes('NO wallet password required'),'no unlock required');
  check(!existsSync(join(vault,'wallet.enc.json')),'no vault read/creation');
  res=exec('history');equal(res.status,0);check(res.stdout.includes('No verified interaction receipts'),'empty receipts');
  res=exec('status');equal(res.status,0);check(res.stdout.includes('READ ONLY') && res.stdout.includes('No unresolved'),'read only status');
  res=exec('call');check(res.status!==0 && /LOCAL_INTERACTIVE_TERMINAL_REQUIRED/.test(res.stderr),'writes require interactive TTY');
  check(!existsSync(join(vault,`${name}.storeMessage.pending`)),'nonTTY cannot create guard');
  // Unresolved transaction is NEVER considered verified from a current state match alone.
  mkfile(join(vault,`${name}.storeMessage.pending`),JSON.stringify({schema:'coxy-preview-student-call-pending-v1',name,template:'hello',network:'preview',contractAddress:address,status:'SDK_CALL_RETURNED_NOT_VERIFIED',txId:'a'.repeat(32),beforeMessageSha256:textSha256('Before'),expectedMessageSha256:textSha256('Initial public message')}));
  res=exec('status');equal(res.status,23);check(res.stdout.includes('SucceedEntirely'),'indexer status independently read');
  check(existsSync(join(vault,`${name}.storeMessage.pending`)),'read only status never clears guard');
  res=exec('reconcile');equal(res.status,0,`reconcile: ${res.stderr}`);
  check(!existsSync(join(vault,`${name}.storeMessage.pending`)),'verified reconciliation clears guard');
  res=exec('history');equal(res.status,0);check(res.stdout.includes('block 12345'),'receipt history');
  // A mismatching state cannot be used to clear an unresolved guard.
  mkfile(join(vault,`${name}.storeMessage.pending`),JSON.stringify({schema:'coxy-preview-student-call-pending-v1',name,template:'hello',network:'preview',contractAddress:address,status:'SUBMISSION_POSSIBLE',txId:'a'.repeat(32),beforeMessageSha256:textSha256('Before'),expectedMessageSha256:textSha256('DIFFERENT')}));
  res=exec('reconcile');equal(res.status,23);check(existsSync(join(vault,`${name}.storeMessage.pending`)),'wrong state leaves guard');
  rmSync(join(vault,`${name}.storeMessage.pending`));
  // Changed Compact source invalidates the originally deployed interface.
  mkfile(join(app,'contract',`${name}.compact`),source+'// changed\n');
  throws(()=>loadDeploymentRecord(app,name),/CHANGED_SINCE_DEPLOYMENT/);
  mkfile(join(app,'contract',`${name}.compact`),source);
  // Refuse symlink replacement of the deployment receipt.
  rmSync(join(app,'student-deployments',`${name}.preview.json`));
  symlinkSync('/etc/hostname',join(app,'student-deployments',`${name}.preview.json`));
  throws(()=>loadDeploymentRecord(app,name),/MISSING_OR_UNSAFE_FILE/);
  console.log(`PASS: ${assertions} v2.2.2 interaction assertions; public indexer mock, state reconciliation, guarded write, receipts, source integrity, no live chain.`);
} finally {rmSync(tmp,{recursive:true,force:true});}
