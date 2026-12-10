#!/usr/bin/env node
/** PRIVATE LOCAL PROCESS ONLY: never ship to cPanel.
 * Funding SDK runtime is injected by the operator and runs in an isolated
 * terminal. This file does NOT attempt to read wallet.enc.json itself.
 * User confirms twice (GUI and local terminal). No auto retry.
 */
import {existsSync, readFileSync, writeFileSync, mkdirSync, renameSync, lstatSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {FundingWalletRegistry,validateFundingAction} from './funding-wallets.mjs';

function args(){const out={};for(let i=2;i<process.argv.length;i+=2){
  const key=process.argv[i];if(!/^--(?:phase|vault|app|build|recipient|amount-night)$/.test(key)||!process.argv[i+1])throw Error('INVALID_FUNDING_CLI_ARGUMENT');
  out[key.slice(2)]=process.argv[i+1];
}return out;}
const fail=code=>{throw new Error(code);};
async function main(){
  if(process.env.COXY_STUDIO_LOCAL_ONLY!=='1')fail('LOCAL_STUDIO_ONLY');
  if(!process.stdin.isTTY)fail('PRIVATE_TERMINAL_REQUIRED');
  const a=args(),fund=validateFundingAction({phase:a.phase,recipient:a.recipient,amountNight:a['amount-night']});
  const root=resolve(process.env.HOME||'');
  if(!root||root==='/')fail('HOME_NOT_CONFIGURED');
  // The registry confirms that the encrypted vault exists and is local but it
  // NEVER opens its contents. The trusted wallet runtime manages private unlock.
  const registry=new FundingWalletRegistry({home:root,app:a.app,defaultVault:a.vault,cmtVault:a.vault,
    issuerProfiles:{status:()=>{throw Error('NO_PROJECT_WALLET_LOOKUP')}}});
  registry.import({label:'local-funding-source',folder:a.vault,build:a.build});
  const runtimePath=process.env.COXY_STUDIO_FUNDING_RUNTIME;
  if(!runtimePath||!runtimePath.startsWith('/')||runtimePath.includes('/public_html/')||!existsSync(runtimePath)||lstatSync(runtimePath).isSymbolicLink())
    fail('FUNDING_SIGNER_RUNTIME_NOT_CONFIGURED');
  console.log('\nCOXY PRIVATE FUNDING OPERATOR · Midnight Preview only');
  console.log('Action:',fund.phase==='send-night'?'SEND tNIGHT':'REDIRECT FUTURE DUST GENERATION');
  console.log('Recipient:',fund.recipient);
  if(fund.amountStar)console.log('Amount:',a['amount-night'],'tNIGHT ('+fund.amountStar+' STAR)');
  if(fund.phase==='designate-dust')console.log('WARNING: Old donor DUST stays with donor, but its generation may cease and the old balance will decay. This is NOT a DUST balance transfer.');
  console.log('Make sure the original Preview wallet contains adequate spendable NIGHT, DUST, and is fully synchronized.');
  const prompt=createInterface({input:process.stdin,output:process.stdout});
  const confirmation=await prompt.question('Type APPROVE PREVIEW FUNDING to continue, anything else to cancel: ');
  prompt.close();
  if(confirmation!=='APPROVE PREVIEW FUNDING')fail('CANCELLED_NO_TRANSACTION');
  // Check the local runtime and finish synchronization BEFORE creating a
  // pending-submission guard. Missing adapters or sync failures cannot be
  // mistaken for an on-chain transaction attempt.
  let session,submit;
  try{
    const {createFundingSession}=await import(pathToFileURL(runtimePath).href);
    if(typeof createFundingSession!=='function')fail('FUNDING_RUNTIME_EXPORT_MISSING');
    session=await createFundingSession({network:'preview',vaultFolder:a.vault,appFolder:a.app,build:a.build});
    if(!session||typeof session.sync!=='function')fail('FUNDING_RUNTIME_SYNC_MISSING');
    await session.sync();
    submit=fund.phase==='send-night'?session.transferNight:session.redirectDustGeneration;
    if(typeof submit!=='function')fail('FUNDING_RUNTIME_OPERATION_NOT_IMPLEMENTED');
  }catch(e){
    console.error('FUNDING_NOT_STARTED:',String(e?.message||'UNKNOWN_ERROR').slice(0,100));
    console.error('No transaction submission was attempted by this operation.');
    try{await session?.close?.();}catch{}
    process.exitCode=1;return;
  }
  // Create a durable guard immediately before the runtime may broadcast.
  // Never automatically retry an ambiguous outcome.
  const lockDir=join(root,'.local/share/coxy-midnight-issuer/studio-funding-guards');
  mkdirSync(lockDir,{recursive:true,mode:0o700});
  const digest=createHash('sha256').update(a.vault+'|'+fund.phase+'|'+fund.recipient+'|'+(fund.amountStar||'')).digest('hex');
  const guard=join(lockDir,digest+'.pending.json');
  const requestId=randomBytes(12).toString('hex');
  try{
    writeFileSync(guard,JSON.stringify({schema:'coxy-funding-guard-1',network:'preview',phase:fund.phase,recipient:fund.recipient,
      amountStar:fund.amountStar,sourceVault:a.vault,requestId,startedAt:new Date().toISOString(),status:'MAY_HAVE_SUBMITTED_CHECK_CHAIN_BEFORE_RETRY'})+'\n',{mode:0o600,flag:'wx'});
    // Trusted runtime MUST validate Preview checksum, fee balance, authorized
    // signing, and available NIGHT/DUST under its own SDK before submission.
    const receipt=await submit.call(session,fund.phase==='send-night'?
      {recipientUnshielded:fund.recipient,amountStar:BigInt(fund.amountStar)}:
      {recipientDust:fund.recipient});
    const id=typeof receipt==='string'?receipt:receipt?.publicTxId??receipt?.txId??receipt?.hash??null;
    console.log('SDK operation returned. No automatic retry.');
    if(typeof id==='string'&&/^(0x)?[0-9a-f]{64}$/i.test(id))console.log('PUBLIC TRANSACTION REFERENCE:',id);
    else console.log('PUBLIC TRANSACTION REFERENCE: NOT_RECORDED - check local SDK history and chain.');
    console.log('Reconcile public transaction status and recipient SDK balance. An SDK return alone is not confirmed receipt.');
    renameSync(guard,guard.replace('.pending.json','.submitted.json'));
  }catch(e){console.error('FUNDING_OUTCOME_UNVERIFIED:',String(e?.message||'UNKNOWN_ERROR').slice(0,100));
    console.error('Pending guard preserved at:',guard);console.error('DO NOT RETRY until previous attempt has been reconciled.');
    process.exitCode=1;
  }finally{try{await session?.close?.();}catch{}}
}
main().catch(e=>{console.error('NO_ACTION:',String(e.message||'UNKNOWN_ERROR').slice(0,110));process.exitCode=1;});
