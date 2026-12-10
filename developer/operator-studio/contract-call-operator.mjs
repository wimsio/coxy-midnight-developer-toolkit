#!/usr/bin/env node
/** Protected local CLI boundary for typed call requests. NOT a general script evaluator.
 * Requires a reviewed external adapter for the matching compiler/witness/SDK stack.
 */
import {readFileSync,existsSync,lstatSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const die=s=>{console.error(s);process.exit(2)};
const requestPath=process.argv[2];
if(!requestPath||!requestPath.startsWith('/'))die('PRIVATE_CALL_REQUEST_ABSOLUTE_PATH_REQUIRED');
const app=process.env.COXY_ISSUER_APP_DIR;
const runtime=process.env.COXY_STUDIO_CALL_RUNTIME;
if(!app||!runtime||!runtime.startsWith('/')||runtime.includes('/public_html/')||!existsSync(runtime)||lstatSync(runtime).isSymbolicLink())die('TRUSTED_PRIVATE_CALL_RUNTIME_NOT_CONFIGURED');
const path=resolve(requestPath);
if(!path.startsWith(resolve(app)+'/.coxy-studio-call-requests/'))die('UNTRUSTED_CALL_REQUEST_LOCATION');
let req;
try{req=JSON.parse(readFileSync(path,'utf8'));unlinkSync(path);}catch{die('INVALID_CALL_REQUEST');}
const validName=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
if(req.schema!=='coxy-studio-contract-call-v1'||req.network!=='preview'||!validName.test(req.name)||!/^\w{1,100}$/.test(req.circuit)||!Array.isArray(req.args)||req.args.length>32||!/^\w{64}$/.test(req.contractAddress))die('INVALID_CALL_REQUEST_FIELDS');
const guardDir=join(app,'.coxy-studio-call-guards');
mkdirSync(guardDir,{mode:0o700,recursive:true});
const guard=join(guardDir,req.name+'.pending.json');
const id=createHash('sha256').update(JSON.stringify({name:req.name,circuit:req.circuit,args:req.args,contractAddress:req.contractAddress})).digest('hex');
const item={schema:'coxy-studio-call-pending-v1',name:req.name,circuit:req.circuit,contractAddress:req.contractAddress,requestSha256:id,at:new Date().toISOString(),status:'STARTING'};
if(existsSync(guard))die('UNRESOLVED_CONTRACT_CALL_GUARD_RECONCILE_FIRST');
console.log(`PREVIEW CALL: ${req.name}.${req.circuit}() on contract ${req.contractAddress}`);
console.log('Never approve an unknown witness, signing key or unauthorized call.');
console.log('Typed argument hash: '+id);
console.log('A durable pending-operation guard will be created before potential submission.');
process.stdout.write('Approve NEW Preview circuit call? Type YES to submit (default no): ');
const answer=await new Promise(resolve=>{
  let buffer='';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data',chunk=>{buffer+=chunk;if(buffer.includes('\n'))resolve(buffer.split(/\r?\n/)[0].trim());});
  process.stdin.on('end',()=>resolve(''));
});
if(answer!=='YES'){console.log('CANCELLED_NO_SUBMISSION');process.exit(1);}
const {pathToFileURL}=await import('node:url');
const mod=await import(pathToFileURL(runtime).href);
if(typeof mod.createContractSession!=='function')die('TRUSTED_RUNTIME_CREATE_SESSION_MISSING');
let session;
try{
  session=await mod.createContractSession({network:'preview',appFolder:app,buildFolder:join(app,'managed',req.name),contractName:req.name,contractAddress:req.contractAddress});
  if(typeof session?.call!=='function')throw Error('TRUSTED_RUNTIME_CALL_MISSING');
  try{writeFileSync(guard,JSON.stringify(item)+'\n',{mode:0o600,flag:'wx'});}catch{throw Error('UNRESOLVED_CONTRACT_CALL_GUARD_RECONCILE_FIRST');}
  const result=await session.call({circuit:req.circuit,args:req.args});
  const tx=String(result?.txId??result?.public?.txId??'').replace(/^0x/i,'');
  if(!/^[0-9a-f]{64}$/i.test(tx))throw Error('SDK_TRANSACTION_ID_NOT_RETURNED_SUBMISSION_UNCERTAIN');
  writeFileSync(guard,JSON.stringify({...item,status:'SUBMITTED_VERIFY_INCLUSION',transactionId:tx,blockHeight:result?.blockHeight??result?.public?.blockHeight??null})+'\n',{mode:0o600});
  console.log('Transaction ID: 0x'+tx);
  console.log('STATUS: SUBMITTED_NOT_INDEPENDENTLY_CONFIRMED');
  console.log('Do not repeat this call before Preview receipt and SDK reconciliation.');
}catch(e){console.error('CALL_UNCERTAIN_OR_FAILED_CHECK_PRIVATE_SDK_DIAGNOSTICS');process.exitCode=1;}
finally{await session?.close?.().catch(()=>{});}
