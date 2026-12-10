#!/usr/bin/env node
/**
 * COXY local operator UI. NEVER upload under public_html.
 * Operates the user's already installed, original issuer toolkit through
 * util-linux script(1) which provides the local TTY expected by that CLI.
 * No signer/key/vault bytes are ever read or served by this bridge.
 * The CLI keeps its own approval, artifact and nonce guards.
 * Testnet Preview only. This UI is NOT a replacement for an audited signer.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync, lstatSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import {inspectContract,validateArgs,previewLinks} from './contract-interact.mjs';
import {classifyPrompt} from './typed-prompt.mjs';
import {currentCliPrompt} from './cli-prompt.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ContractWorkspace, NAME, MAX_SOURCE } from './workspace.mjs';
import { IssuerProfiles } from './issuer-profile.mjs';
import {readPublicFundingSnapshot, lookupPublicFundingTransaction, PUBLIC_TX} from './funding-view.mjs';
import {FundingWalletRegistry,validateFundingAction} from './funding-wallets.mjs';
import {readIssuerPublicStatus,validateIssuerTransfer} from './issuer-console.mjs';

const HERE=dirname(fileURLToPath(import.meta.url));
const HOME=process.env.HOME;
if(!HOME)throw new Error('HOME_NOT_CONFIGURED');
const TOOLKIT=resolve(process.env.COXY_STUDIO_TOOLKIT_ROOT || join(HOME,'midnight/cli/Coxy-Midnight-Toolkit-v2.2.2/coxy-midnight-developer-toolkit'));
const APP=resolve(process.env.COXY_STUDIO_APP_DIR || join(HOME,'midnight/issuer-app'));
const DEFAULT_VAULT=resolve(process.env.COXY_STUDIO_DEFAULT_VAULT_DIR || join(HOME,'.local/share/coxy-midnight-issuer/preview'));
const CMT_VAULT=resolve(process.env.COXY_STUDIO_CMT_VAULT_DIR || join(HOME,'.local/share/coxy-midnight-issuer/preview-cmt-v2-isolated'));
for(const p of [TOOLKIT,APP,DEFAULT_VAULT,CMT_VAULT]){
  if(p.includes('/public_html/') || p.endsWith('/public_html') || p.includes('/var/www/'))
    throw new Error('LOCAL_OPERATOR_PATH_MUST_NOT_BE_PUBLIC_WEBROOT');
}
const PORT=Number(process.env.COXY_STUDIO_PORT || 8765);
if(!Number.isInteger(PORT)||PORT<1024||PORT>65535)throw new Error('INVALID_LOCAL_PORT');
const HOSTS=new Set([`127.0.0.1:${PORT}`]);
const ORIGIN=`http://127.0.0.1:${PORT}`;
const HASH=/^[0-9a-f]{64}$/i;
const TEST_INDEXER=process.env.COXY_STUDIO_TEST_PAIR_CODE&&/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(process.env.COXY_STUDIO_TEST_INDEXER_ENDPOINT||'')?process.env.COXY_STUDIO_TEST_INDEXER_ENDPOINT:'';
const workspace=new ContractWorkspace({app:APP,toolkit:TOOLKIT,defaultVault:DEFAULT_VAULT,cmtVault:CMT_VAULT});
const issuerProfiles=new IssuerProfiles({workspace,home:HOME,app:APP,toolkit:TOOLKIT});
const fundingWallets=new FundingWalletRegistry({home:HOME,app:APP,defaultVault:DEFAULT_VAULT,cmtVault:CMT_VAULT,issuerProfiles});
const CALL_RUNTIME=process.env.COXY_STUDIO_CALL_RUNTIME||'';
const CALL_RUNTIME_READY=Boolean(CALL_RUNTIME.startsWith('/')&&!CALL_RUNTIME.includes('/public_html/')&&existsSync(CALL_RUNTIME)&&lstatSync(CALL_RUNTIME).isFile()&&!lstatSync(CALL_RUNTIME).isSymbolicLink());
const FUNDING_RUNTIME=process.env.COXY_STUDIO_FUNDING_RUNTIME||'';
const FUNDING_RUNTIME_READY=Boolean(FUNDING_RUNTIME&&FUNDING_RUNTIME.startsWith('/')&&!FUNDING_RUNTIME.includes('/public_html/')&&existsSync(FUNDING_RUNTIME)&&lstatSync(FUNDING_RUNTIME).isFile()&&!lstatSync(FUNDING_RUNTIME).isSymbolicLink());
const CUSTOM_ADAPTER=process.env.COXY_STUDIO_CUSTOM_DEPLOY_ADAPTER || '';
if(CUSTOM_ADAPTER && (!CUSTOM_ADAPTER.startsWith('/') || CUSTOM_ADAPTER.includes('/public_html/') || !existsSync(CUSTOM_ADAPTER)))
  throw new Error('CUSTOM_DEPLOY_ADAPTER_MUST_BE_EXISTING_PRIVATE_ABSOLUTE_PATH');
const pairCode=process.env.COXY_STUDIO_TEST_PAIR_CODE || randomBytes(15).toString('hex');
const sessions=new Map();
let failedPairings=0;let pairFailureWindow=Date.now();
let action=null;
let operationSequence=0;
let lastInputPromptKey=null;
let transcript='';
let outputStage='IDLE';
let operationMeta=null;
const checkedWallets=new Map();
const checkedCmtWallets=new Map();
const requestedCmtBalanceReveals=new Set();
const CMT_COLOR='8b0d853a7b35412e82767b493b1cc72edd435e2e6c1d6d99b79250ce90c57d50';
const BALANCE_RUNTIME=process.env.COXY_STUDIO_SHIELDED_BALANCE_RUNTIME||'';
const BALANCE_RUNTIME_READY=Boolean(BALANCE_RUNTIME.startsWith('/')&&
  !BALANCE_RUNTIME.includes('/public_html/')&&existsSync(BALANCE_RUNTIME)&&
  lstatSync(BALANCE_RUNTIME).isFile()&&!lstatSync(BALANCE_RUNTIME).isSymbolicLink()&&
  lstatSync(BALANCE_RUNTIME).uid===process.getuid()&&
  (lstatSync(BALANCE_RUNTIME).mode&0o022)===0&&
  !BALANCE_RUNTIME.endsWith('/shielded-balance-runtime.example.mjs'));

const publicContractReceipts=new Map();
function safeWalletReadyOutput(log){
  const night=/\btNIGHT\s+balance\s*[:=]\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i.exec(log);
  const dust=/\btDUST\s+balance\s*[:=]\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i.exec(log);
  const raw=/Fee\s+funding\s*\(DUST,\s*SPECK\)\s*:\s*([0-9]+)/i.exec(log);
  const synced=/\bSYNC COMPLETE\b|\bwallet synchronization completed\b/i.test(log);
  const ready=/\bDUST READY\b|\bDUST PRESENT\b/i.test(log);
  return {night:night?.[1]??null,dust:dust?.[1]??null,dustRawSpeck:raw?.[1]??null,
    synced,ready,checkedAt:new Date().toISOString(),
    note:'Most recent local Wallet SDK readiness output. Not a live subscription and not a shielded CMT balance.'};
}
async function publicContractAction(address){
  if(!HASH.test(String(address||'')))throw Error('INVALID_PUBLIC_CONTRACT_ID');
  const q=`{contractAction(address: "${address}"){__typename ... on ContractCall{entryPoint} transaction{hash block{height}}}}`;
  const endpoint=TEST_INDEXER||'https://indexer.preview.midnight.network/api/v4/graphql';
  async function query(g){const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({query:g}),signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw Error('PUBLIC_INDEXER_UNAVAILABLE');const d=await r.json();
    if(d.errors?.length)throw Error('PUBLIC_INDEXER_QUERY_FAILED');return d.data;}
  const d=await query(q);const a=d?.contractAction;
  const hash=String(a?.transaction?.hash??'').replace(/^0x/i,'').toLowerCase();
  if(!HASH.test(hash))return {found:false,contractAddress:address,status:'NOT_FOUND'};
  const txData=await query(`{transactions(offset:{hash:"${hash}"}){hash ... on RegularTransaction{transactionResult{status}}}}`);
  const tx=(txData?.transactions||[]).find(t=>String(t?.hash??'').replace(/^0x/i,'').toLowerCase()===hash);
  return {found:true,contractAddress:address,transactionId:hash,entryPoint:String(a?.entryPoint||''),
    blockHeight:a?.transaction?.block?.height??null,status:String(tx?.transactionResult?.status||'UNKNOWN')};
}


if(!existsSync(join(TOOLKIT,'coxy-issuer.sh')))throw new Error(`ORIGINAL_TOOLKIT_NOT_FOUND: ${TOOLKIT}`);
if(!existsSync(join(APP,'contract'))||!existsSync(join(APP,'managed')))throw new Error(`COMPACT_WORKSPACE_NOT_FOUND: ${APP}`);

function publicDeployment(){
  const path=join(APP,'issuer-public.json');
  if(!existsSync(path))return null;
  try {
    const data=JSON.parse(readFileSync(path,'utf8'));
    return {
      network:typeof data.network==='string'?data.network:null,
      contractAddress:typeof data.contractAddress==='string'&&HASH.test(data.contractAddress)?data.contractAddress:null,
      artifactName:typeof data.artifactName==='string'&&NAME.test(data.artifactName)?data.artifactName:null,
      tokenColor:typeof data.tokenColor==='string'&&HASH.test(data.tokenColor)?data.tokenColor:null,
      status:typeof data.status==='string'?data.status:null,
    };
  }catch{return null;}
}
async function latestPublicIssuerAction(){
  const d=publicDeployment();
  if(d?.network!=='preview'||!d.contractAddress)return {found:false,note:'No valid public Preview issuer record'};
  const endpoint='https://indexer.preview.midnight.network/api/v4/graphql';
  const gql=async query=>{
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('PUBLIC_INDEXER_UNAVAILABLE');
    const body=await response.json();
    if(body.errors?.length)throw Error('PUBLIC_INDEXER_QUERY_FAILED');
    return body.data;
  };
  const data=await gql(`{contractAction(address: "${d.contractAddress}"){__typename ... on ContractCall {entryPoint} transaction {hash block {height}}}}`);
  const action=data?.contractAction;
  const hash=String(action?.transaction?.hash??'').replace(/^0x/i,'').toLowerCase();
  if(!HASH.test(hash))return {found:false,note:'No public issuer action found'};
  const statusData=await gql(`{transactions(offset:{hash:"${hash}"}){hash ... on RegularTransaction{transactionResult{status}}}}`);
  const tx=(statusData?.transactions??[]).find(t=>String(t.hash).replace(/^0x/i,'').toLowerCase()===hash);
  return {found:true,contractAddress:d.contractAddress,entryPoint:String(action.entryPoint||''),
    blockHeight:action.transaction.block?.height??null,hash,status:String(tx?.transactionResult?.status||'UNKNOWN'),
    note:'This is the LATEST action for the issuer, NOT proof it belongs to the current GUI session. Independently verify nonce, amount and spendable wallet balance.'};
}
function availableContracts(){
  const managed=join(APP,'managed');
  return readdirSync(managed,{withFileTypes:true})
    .filter(d=>d.isDirectory()&&NAME.test(d.name)&&
      existsSync(join(managed,d.name,'compiler/contract-info.json'))&&
      existsSync(join(APP,'contract',d.name+'.compact')))
    .map(d=>d.name).sort().slice(0,100);
}
const trimTranscript=()=>transcript.slice(-16_000);
function startShieldedBalanceCheck(wallet,id){
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  if(!BALANCE_RUNTIME_READY)throw new Error('SHIELDED_BALANCE_SDK_RUNTIME_NOT_CONFIGURED');
  operationSequence++;lastInputPromptKey=null;
  transcript='';outputStage='RUNNING';operationMeta={kind:'cmt-balance',walletId:id,mode:'read-only'};
  checkedCmtWallets.delete(id);
  requestedCmtBalanceReveals.add(id);
  append('LOCAL WALLET SDK: read-only CMT shielded-balance check on Midnight Preview.\n');
  append('Private balance is revealed only after full SDK sync. No transaction will be submitted.\n');
  const command='stty -echo; exec node '+shellQuote(join(HERE,'shielded-balance-operator.mjs'));
  const env={...process.env,
    COXY_ISSUER_APP_DIR:wallet.app,
    COXY_ISSUER_VAULT_DIR:wallet.folder,
    COXY_ISSUER_CONTRACT_NAME:wallet.build,
    COXY_STUDIO_SHIELDED_BALANCE_RUNTIME:BALANCE_RUNTIME,
    COXY_STUDIO_CMT_COLOR:CMT_COLOR};
  const child=spawn('script',['-q','-e','-f','-E','never','-c',command,'/dev/null'],{
    cwd:TOOLKIT,env,stdio:['pipe','pipe','pipe'],windowsHide:true});
  action=child;
  let buffer='',recognized=null,promptSeen=false;
  function scan(chunk){
    // Only allowlisted status and the strictly validated balance reach the UI.
    // Even a faulty adapter cannot put raw wallet debug output in the browser log.
    buffer=(buffer+String(chunk)).slice(-4096);
    if(!promptSeen&&/Local encrypted issuer wallet password[^\n]{0,100}:\s*$/i.test(buffer)){
      promptSeen=true;
      append('Local encrypted issuer wallet password (hidden, attempt 1/3): ');
    }
    const found=/COXY_CMT_SDK_RESULT\s+(\{[^\r\n]+\})/.exec(buffer);
    if(found&&!recognized){
      try{
        const item=JSON.parse(found[1]);
        if(item.network==='preview'&&item.synced===true&&
          item.tokenColor.toLowerCase()===CMT_COLOR&&/^(0|[1-9]\d*)$/.test(item.rawUnits)){
          recognized={rawUnits:item.rawUnits,tokenColor:CMT_COLOR,synced:true,checkedAt:new Date().toISOString()};
        }
      }catch{}
    }
  }
  child.stdout.on('data',scan);child.stderr.on('data',scan);
  child.once('error',()=>{append('\nPRIVATE_CMT_WALLET_READER_FAILED_TO_START\n');outputStage='CMT_BALANCE_CHECK_FAILED';action=null;});
  child.once('exit',code=>{
    if(code===0&&recognized&&requestedCmtBalanceReveals.has(id)){
      checkedCmtWallets.set(id,recognized);
      append(`\nVerified CMT shielded balance: ${recognized.rawUnits} raw units · source: synchronized private Wallet SDK.\n`);
      outputStage='CMT_BALANCE_VERIFIED';
    }else{
      append('\nCMT private balance NOT VERIFIED. Check the trusted local SDK adapter and wallet unlock.\n');
      outputStage='CMT_BALANCE_NOT_VERIFIED';
    }
    requestedCmtBalanceReveals.delete(id);
    action=null;
  });
}

function pendingInput(){
  const prompt=currentCliPrompt(trimTranscript(),!!action,operationSequence);
  return prompt&&prompt.key!==lastInputPromptKey?prompt:null;
}
const append=(chunk)=>{
  const safe=String(chunk).replace(/\x1B\[[0-?]*[ -/]*[@-~]/g,'')
    .replace(/\r/g,'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
  // Never capture browser input in the transcript, only what CLI itself writes.
  transcript=(transcript+safe).slice(-18_000);
};
function sendJson(res,code,data,extra={}){
  const bytes=Buffer.from(JSON.stringify(data));
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Content-Length':bytes.length,...extra});res.end(bytes);
}
function securityHeaders(res){
  const headers={
    'Cache-Control':'no-store, max-age=0',
    'Pragma':'no-cache','X-Content-Type-Options':'nosniff',
    'X-Frame-Options':'DENY',
    'Referrer-Policy':'no-referrer',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Resource-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; img-src 'self' data:",
  };
  for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
}
function readJson(req){
  return new Promise((ok,fail)=>{
    let body='';
    req.on('data',d=>{body+=d;if(Buffer.byteLength(body)>MAX_SOURCE+6000){fail(new Error('REQUEST_TOO_LARGE'));req.destroy();}});
    req.on('end',()=>{try{ok(JSON.parse(body||'{}'));}catch{fail(new Error('INVALID_JSON'));}});
    req.on('error',fail);
  });
}
function cookie(req,name){
  const rx=new RegExp('(?:^|;\\s*)'+name+'=([^;]+)');
  return rx.exec(req.headers.cookie||'')?.[1]||'';
}
function session(req){
  const tok=cookie(req,'coxy_studio_session');
  const s=sessions.get(tok);
  if(s && Date.now()-s.created>2*60*60*1000){sessions.delete(tok);return null;}
  return s||null;
}
function requirePost(req,auth){
  if(req.headers.origin!==ORIGIN)throw new Error('FOREIGN_ORIGIN');
  if(!auth)throw new Error('OPERATOR_PAIRING_REQUIRED');
  if(req.headers['x-coxy-csrf']!==auth.csrf)throw new Error('CSRF_CHECK_FAILED');
}
function compare(a,b){
  const x=Buffer.from(String(a));const y=Buffer.from(String(b));
  return x.length===y.length&&timingSafeEqual(x,y);
}
function shellQuote(text){return "'"+String(text).replaceAll("'","'\\''")+"'";}
function startOperation(cmd,meta,env={},onExit=null,onChunk=null){
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  const command=['bash',shellQuote(join(TOOLKIT,'coxy-issuer.sh')),...cmd.map(shellQuote)].join(' ');
  operationSequence++;lastInputPromptKey=null;checkedCmtWallets.clear();requestedCmtBalanceReveals.clear();transcript='';outputStage='STARTING';operationMeta=meta;
  append(`LOCAL OPERATOR: ${meta.kind.toUpperCase()} · Preview only.\n`);
  append('The original CLI requires its own approval. No automatic retries.\n');
  const child=spawn('script',['-q','-e','-f','-E','never','-c',command,'/dev/null'],{
    cwd:TOOLKIT,env:{...process.env,COXY_ISSUER_APP_DIR:APP,...env},
    stdio:['pipe','pipe','pipe'],windowsHide:true,
  });
  action=child;outputStage='RUNNING';
  const capture=d=>{append(d);if(onChunk){try{onChunk(child,trimTranscript());}catch(e){append('\nINPUT_ADAPTER_BLOCKED: '+String(e?.message||'unknown')+'\n');}}};
  child.stdout.on('data',capture);
  child.stderr.on('data',capture);
  child.once('error',e=>{append(`\nSTART_ERROR: ${e.code||'UNKNOWN'}\n`);outputStage='FAILED_TO_START';action=null;});
  child.once('exit',(code,signal)=>{
    if(meta.mode==='guided-message'&&code!==0){publicContractReceipts.set(meta.name,{status:'CLI_NOT_SUCCESSFUL',transactionId:null,note:'Original CLI ended without success. Check local output and pending guard; do not blindly retry.'});}
    if(meta.kind==='wallet-check'&&code===0&&typeof meta.walletId==='string'){
      const snapshot=safeWalletReadyOutput(trimTranscript());
      if(snapshot.synced)checkedWallets.set(meta.walletId,snapshot);
    }
    if(onExit&&code===0){try{onExit();}catch(e){append('\nLOCAL_PROJECT_POSTCHECK: '+e.message+'\n');outputStage='PROJECT_POSTCHECK_FAILED';}}
    append(`\nLocal CLI exited: ${code===null?'unknown':code}. ${signal?'Signal '+signal+'. ':''}Confirm independently on Preview before claiming SUCCESS.\n`);
    if(outputStage!=='PROJECT_POSTCHECK_FAILED')outputStage=code===0?(meta.kind==='create'?'PROJECT_CREATED':meta.kind==='compile'?'COMPILE_FINISHED_VERIFY_ARTIFACTS':meta.kind==='readiness'?'WALLET_READINESS_CHECK_FINISHED':meta.kind==='register-dust'?'DUST_REGISTRATION_VERIFY_ONCHAIN':'CLI_EXITED_CHECK_ONCHAIN'):'CLI_FAILED_OR_CANCELLED';
    action=null;
  });
}
function startShellOperation(command,meta,env={}){
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  operationSequence++;lastInputPromptKey=null;transcript='';outputStage='RUNNING';operationMeta=meta;
  append(`LOCAL CONTRACT CALL: ${meta.name} - PREVIEW\n`);
  const child=spawn('script',['-q','-e','-f','-E','never','-c',command,'/dev/null'],{
    cwd:APP,env:{...process.env,...env},stdio:['pipe','pipe','pipe'],windowsHide:true});
  action=child;
  child.stdout.on('data',d=>append(d));child.stderr.on('data',d=>append(d));
  child.once('error',e=>{append('\nCALL_OPERATOR_START_ERROR: '+String(e.code||'UNKNOWN')+'\n');outputStage='FAILED_TO_START';action=null;});
  child.once('exit',code=>{append('\nLocal contract caller exited: '+code+'. Verify Preview transaction and recipient SDK independently.\n');
    outputStage=code===0?'CONTRACT_CALL_SUBMITTED_RECONCILE':'CONTRACT_CALL_NOT_CONFIRMED';action=null;});
}
function startCustomCompile(name){
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  const job=workspace.beginCustomCompile(name);
  const compact=process.env.COXY_STUDIO_COMPACT_BIN||'compact';
  if(compact.includes('/')&&(!compact.startsWith('/')||compact.includes('/public_html/')))throw new Error('UNSAFE_COMPACT_EXECUTABLE');
  transcript='';outputStage='STARTING';operationMeta={kind:'compile',name,mode:'direct-compact'};
  append(`LOCAL COMPACT COMPILER: ${name} - Preview toolchain 0.37 / language 0.29.\n`);
  append('No wallet unlock, signing, or blockchain transaction in this step.\n');
  const child=spawn(compact,['compile',job.source,job.stage],{cwd:APP,
    env:{...process.env,COXY_ISSUER_APP_DIR:APP},stdio:['ignore','pipe','pipe'],windowsHide:true});
  action=child;outputStage='RUNNING';
  child.stdout.on('data',d=>append(d));child.stderr.on('data',d=>append(d));
  child.once('error',e=>{append(`\nCOMPILER_NOT_STARTED: ${e.code||'UNKNOWN'}\n`);
    outputStage='COMPILER_UNAVAILABLE';action=null;});
  child.once('exit',code=>{
    if(code===0){
      try{const result=workspace.finishCustomCompile(job);
        append(`\nCOMPILED: ${result.name} | source SHA256 ${result.sourceSha256}\n`);
        append(`Circuits: ${result.circuits.join(', ')||'none'}; witnesses: ${result.witnessNames.length}\n`);
        append('Local compiled artifacts only; no deployment or wallet operation occurred.\n');
        outputStage='COMPILE_VERIFIED';
      }catch(e){append(`\nCOMPILE_POSTCHECK_BLOCKED: ${e.message}\n`);outputStage='COMPILE_POSTCHECK_FAILED';}
    }else{append(`\nCompact compiler exited ${code}. Existing compiled artifacts were preserved.\n`);outputStage='COMPILE_FAILED';}
    action=null;
  });
}
function startCustomDeploy(name){
  if(!CUSTOM_ADAPTER)throw new Error('CUSTOM_DEPLOY_ADAPTER_REQUIRED_FOR_ARBITRARY_CONTRACTS');
  const status=workspace.summary(name);
  if(status.lock)throw new Error(status.lock);
  if(!status.compiledFresh)throw new Error('COMPILE_CURRENT_SOURCE_BEFORE_DEPLOY');
  // The adapter is trusted, explicitly installed by the local operator. No arbitrary path from HTTP.
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  const command=['node',shellQuote(CUSTOM_ADAPTER),'--contract',shellQuote(name),'--workspace',shellQuote(APP),'--network','preview','--execute'].join(' ');
  transcript='';operationMeta={kind:'deploy',name,mode:'private-adapter'};
  append(`CUSTOM CONTRACT OPERATOR: ${name}\n`);
  append('Trusted private adapter must check witnesses, signer, DUST, proof keys, nonce/guard and receipt.\n');
  const child=spawn('script',['-q','-e','-f','-E','never','-c',command,'/dev/null'],{
    cwd:APP,env:{...process.env,COXY_ISSUER_APP_DIR:APP,COXY_STUDIO_LOCAL_ONLY:'1'},stdio:['pipe','pipe','pipe'],windowsHide:true});
  action=child;outputStage='RUNNING';child.stdout.on('data',d=>append(d));child.stderr.on('data',d=>append(d));
  child.once('error',e=>{append(`\nCUSTOM_ADAPTER_START_FAILED: ${e.code||'UNKNOWN'}\n`);action=null;outputStage='FAILED_TO_START';});
  child.once('exit',code=>{append(`\nAdapter exited ${code}; independently verify on-chain before retrying.\n`);
    action=null;outputStage=code===0?'ADAPTER_EXITED_VERIFY_ONCHAIN':'CUSTOM_DEPLOY_NOT_CONFIRMED';});
}
// Isolated issuer-compatible contracts have the SAME verified witness/circuit ABI
// as Coxy's Preview test issuer. Each project uses a distinct app directory and
// wallet vault. NEVER point this at the existing CMT issuer profile.
function issuerEnv(name){
  const p=issuerProfiles.status(name);
  if(!p.compatible||!p.prepared||!p.matching)throw new Error('PREPARE_MATCHING_ISOLATED_ISSUER_PROFILE_FIRST');
  return {COXY_ISSUER_APP_DIR:p.folder,COXY_ISSUER_CONTRACT_NAME:name,COXY_ISSUER_VAULT_DIR:p.vaultFolder};
}
function openSecureWalletTerminal(name,mode='wallet-init'){
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  if(!['wallet-init','wallet-recovery'].includes(mode))throw new Error('UNKNOWN_PRIVATE_WALLET_ACTION');
  const p=issuerProfiles.status(name);
  if(!p.compatible||!p.prepared||!p.matching)throw new Error('ISSUER_PROFILE_PREPARE_FIRST');
  if(mode==='wallet-init'&&p.walletReadyForCheck)throw new Error('DEDICATED_ISSUER_WALLET_ALREADY_EXISTS');
  if(mode==='wallet-recovery'&&!p.walletReadyForCheck)throw new Error('DEDICATED_ISSUER_WALLET_NOT_YET_CREATED');
  const terminal=process.env.COXY_STUDIO_TERMINAL_BIN||'x-terminal-emulator';
  if(terminal.includes('/')&&(!terminal.startsWith('/')||terminal.includes('/public_html/')))
    throw new Error('UNSAFE_LOCAL_TERMINAL_BINARY');
  // Never attach this terminal's stdout/stderr/stdin to the HTTP server or browser.
  // The original CLI handles encrypted wallet unlock and recovery on this workstation.
  const env=issuerEnv(name);
  const cli='bash '+shellQuote(join(TOOLKIT,'coxy-issuer.sh'));
  const assigned='env '+Object.entries(env).map(([key,value])=>`${key}=${shellQuote(value)}`).join(' ');
  const run=command=>assigned+' '+cli+' '+command;
  let script;
  if(mode==='wallet-init'){
    script=`umask 077; cd ${shellQuote(TOOLKIT)} || exit 1; ${run('wallet-init')}; rc=$?; `+
      `if [ "$rc" -eq 0 ]; then printf '\nWALLET CREATED. BACK UP YOUR 24 WORDS BEFORE FUNDING.\n'; `+
      `read -r -p 'View recovery words IN THIS PRIVATE TERMINAL? Type SHOW to proceed: ' choice; `+
      `if [ "$choice" = SHOW ]; then ${run('wallet-recovery')}; rc=$?; fi; fi; `+
      `printf '\nPrivate wallet terminal finished (code %s).\n' "$rc"; `+
      `read -r -p 'Press Enter to close...' _; exit "$rc"`;
  }else{
    script=`umask 077; cd ${shellQuote(TOOLKIT)} || exit 1; `+
      `printf 'PRIVATE WALLET RECOVERY for ${name}. Do not share, screenshot, or paste recovery words.\n'; `+
      `${run('wallet-recovery')}; rc=$?; `+
      `printf '\nRecovery utility exited with code %s.\n' "$rc"; `+
      `read -r -p 'Press Enter to close...' _; exit "$rc"`;
  }
  const child=spawn(terminal,['-e','bash','-lc',script],{cwd:TOOLKIT,
    env:{...process.env,...env},stdio:'ignore',detached:true,windowsHide:false});
  child.on('error',()=>{outputStage='SECURE_TERMINAL_LAUNCH_FAILED';append('\nPrivate terminal could not open. Check your local terminal emulator.\n');});
  child.unref();
  operationMeta={kind:mode,name,mode:'separate-private-terminal'};
  outputStage=mode==='wallet-init'?'WALLET_INIT_IN_SEPARATE_TERMINAL':'PRIVATE_WALLET_RECOVERY_TERMINAL_OPENED';
  transcript='';append('A PRIVATE local terminal opened for '+(mode==='wallet-init'?'wallet creation.':'recovery backup.')+'\n');
  append('No recovery words, wallet password, or terminal output are sent to this browser.\n');
}
function openPrivateFundingTerminal({phase,donor,recipient=null,amountNight=null,amountStar=null}){
  if(action)throw new Error('OPERATION_ALREADY_RUNNING');
  const terminal=process.env.COXY_STUDIO_TERMINAL_BIN||'x-terminal-emulator';
  if(terminal.includes('/')&&(!terminal.startsWith('/')||terminal.includes('/public_html/')))
    throw new Error('UNSAFE_LOCAL_TERMINAL_BINARY');
  const env={...process.env,COXY_ISSUER_VAULT_DIR:donor.folder,COXY_ISSUER_APP_DIR:donor.app,
    COXY_ISSUER_CONTRACT_NAME:donor.build,COXY_STUDIO_LOCAL_ONLY:'1'};
  let run;
  if(phase==='check'){
    run='bash '+shellQuote(join(TOOLKIT,'coxy-issuer.sh'))+' wallet-ready';
  }else{
    if(!FUNDING_RUNTIME_READY)throw new Error('TRUSTED_FUNDING_SDK_RUNTIME_NOT_CONFIGURED');
    run='node '+shellQuote(join(HERE,'funding-operator.mjs'))+
      ' --phase '+shellQuote(phase)+' --vault '+shellQuote(donor.folder)+
      ' --app '+shellQuote(donor.app)+' --build '+shellQuote(donor.build)+
      ' --recipient '+shellQuote(recipient)+
      (phase==='send-night'?' --amount-night '+shellQuote(amountNight):'');
  }
  // Passwords, wallet sync details and signature prompts stay in PRIVATE terminal.
  const script=`umask 077; cd ${shellQuote(TOOLKIT)} || exit 1; `+
    `printf 'COXY PRIVATE FUNDING WALLET\\nWallet: ${donor.label.replaceAll("'",'')}\\n' ; `+
    run+`; rc=$?; printf '\\nPrivate operation exited: %s. Reconcile on Preview BEFORE retrying.\\n' "$rc"; `+
    `read -r -p 'Press Enter to close...' _; exit "$rc"`;
  const child=spawn(terminal,['-e','bash','-lc',script],{cwd:TOOLKIT,env,stdio:'ignore',detached:true,windowsHide:false});
  child.on('error',()=>{outputStage='PRIVATE_FUNDING_TERMINAL_FAILED';append('Private funding terminal could not open. Check your local terminal emulator.\n');});
  child.unref();
  operationMeta={kind:'funding-'+phase,mode:'private-terminal',source:donor.id};
  outputStage=phase==='check'?'DONOR_WALLET_CHECK_IN_PRIVATE_TERMINAL':'FUNDING_APPROVAL_IN_PRIVATE_TERMINAL';
  transcript='';append('Separate PRIVATE Linux terminal launched for '+phase+'.\n');
  append('No wallet passwords, phrases, keys or private terminal output enter this browser.\n');
  append('Transaction results must be checked on Preview and by the recipient SDK.\n');
}

async function main(req,res){
  securityHeaders(res);
  if(!HOSTS.has(req.headers.host)){sendJson(res,403,{error:'HOST_NOT_ALLOWED'});return;}
  const path=new URL(req.url,ORIGIN).pathname;
  if(req.method==='GET'&&['/','/index.html','/studio.css','/studio.mjs','/playground.mjs','/wallet.mjs','/wallet-qr.mjs','/dapp','/dapp.html','/dapp.mjs','/dialogs.mjs'].includes(path)){
    const file=path==='/dapp'||path==='/dapp.html'?'dapp.html':path.endsWith('.css')?'studio.css':path==='/dapp.mjs'?'dapp.mjs':path==='/playground.mjs'?'playground.mjs':path==='/wallet.mjs'?'wallet.mjs':path==='/wallet-qr.mjs'?'wallet-qr.mjs':path==='/dialogs.mjs'?'dialogs.mjs':path.endsWith('.mjs')?'studio.mjs':'index.html';
    const payload=readFileSync(join(HERE,file));
    res.writeHead(200,{'Content-Type':file.endsWith('css')?'text/css; charset=utf-8':file.endsWith('.mjs')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Content-Length':payload.length});
    res.end(payload);return;
  }
  // Serve pinned local SweetAlert2 only. No remotely hosted JS can access the local signer.
  if(req.method==='GET'&&['/vendor/sweetalert2.all.min.js','/vendor/sweetalert2.min.css'].includes(path)){
    const filename=path.slice('/vendor/'.length);
    const file=join(HERE,'vendor',filename);
    if(!existsSync(file)){sendJson(res,404,{error:'SWEETALERT2_NOT_INSTALLED_RUN_INSTALL_DIALOGS_SH'});return;}
    const payload=readFileSync(file);
    res.writeHead(200,{'Content-Type':filename.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Content-Length':payload.length});
    res.end(payload);return;
  }
  const auth=session(req);
  if(req.method==='GET'&&path==='/api/session'){
    sendJson(res,200,{authenticated:!!auth,csrf:auth?.csrf||null});return;
  }
  if(req.method==='POST'&&path==='/api/pair'){
    if(req.headers.origin!==ORIGIN){sendJson(res,403,{error:'FOREIGN_ORIGIN'});return;}
    if(Date.now()-pairFailureWindow>60_000){failedPairings=0;pairFailureWindow=Date.now();}
    if(failedPairings>=6){sendJson(res,429,{error:'PAIRING_RATE_LIMIT'});return;}
    const body=await readJson(req);
    if(typeof body.code!=='string'||!compare(body.code,pairCode)){
      failedPairings++;sendJson(res,403,{error:'INVALID_LOCAL_PAIR_CODE'});return;
    }
    failedPairings=0;
    const token=randomBytes(32).toString('hex');const csrf=randomBytes(24).toString('hex');
    sessions.set(token,{csrf,created:Date.now()});
    sendJson(res,200,{authenticated:true,csrf},{'Set-Cookie':`coxy_studio_session=${token}; HttpOnly; SameSite=Strict; Path=/`});return;
  }
  if(!auth){sendJson(res,401,{error:'PAIR_LOCALLY_FIRST'});return;}
  if(req.method==='GET'&&path==='/api/summary'){
    sendJson(res,200,{network:'preview',deployment:publicDeployment(),compiled:availableContracts(),operation:operationMeta,stage:outputStage,
      console:trimTranscript(),active:!!action,customDeployAdapterReady:!!CUSTOM_ADAPTER,
      fundingSignerReady:FUNDING_RUNTIME_READY,contractCallSignerReady:CALL_RUNTIME_READY,shieldedBalanceReaderReady:BALANCE_RUNTIME_READY,
      prompt:classifyPrompt(trimTranscript(),!!action),pendingInput:pendingInput(),explorer:previewLinks(trimTranscript()),
      issuerPublic:readIssuerPublicStatus(CMT_VAULT),
      projects:workspace.list().map(p=>({...p,issuerProfile:issuerProfiles.status(p.name)}))});return;
  }
  if(req.method==='GET'&&path==='/api/wallet/overview'){
    const id=new URL(req.url,ORIGIN).searchParams.get('id')||'cmt';
    const w=fundingWallets.get(id);
    const pub=readPublicFundingSnapshot(w.folder);
    const recent=checkedWallets.get(id)||null;
    sendJson(res,200,{id,label:w.label,network:'preview',walletPresent:true,
      unshieldedAddress:pub.nightAddress,shieldedAddress:pub.shieldedAddress,
      dustAddress:pub.dustAddress,balances:recent,cmtBalance:checkedCmtWallets.get(id)||null,shieldedBalanceReaderReady:BALANCE_RUNTIME_READY,
      nightUnit:'tNIGHT',dustUnit:recent?.dust?'tDUST':recent?.dustRawSpeck?'raw SPECK':null,
      fundingSignerReady:FUNDING_RUNTIME_READY,
      note:'This uses ONLY public checkpoint addresses and the most recent read-only wallet SDK readiness result. The private shielded-token balance is not available through this route.'});return;
  }
  if(req.method==='POST'&&path==='/api/wallet/cmt-balance'){
    requirePost(req,auth);const b=await readJson(req);const id=String(b.id||'');
    const w=fundingWallets.get(id);
    startShieldedBalanceCheck(w,id);
    sendJson(res,202,{stage:'RUNNING',note:'Read-only synchronized CMT balance check started in the trusted LOCAL SDK runtime. No transaction is submitted.'});return;
  }
  if(req.method==='POST'&&path==='/api/wallet/cmt-hide'){
    requirePost(req,auth);const b=await readJson(req);const id=String(b.id||'');
    fundingWallets.get(id);checkedCmtWallets.delete(id);requestedCmtBalanceReveals.delete(id);
    sendJson(res,200,{hidden:true});return;
  }
  if(req.method==='POST'&&path==='/api/wallet/check'){
    requirePost(req,auth);const b=await readJson(req);const id=String(b.id||'');
    const w=fundingWallets.get(id);
    startOperation(['wallet-ready'],{kind:'wallet-check',walletId:id,mode:'read-only'},
      {COXY_ISSUER_APP_DIR:w.app,COXY_ISSUER_VAULT_DIR:w.folder,COXY_ISSUER_CONTRACT_NAME:w.build});
    sendJson(res,202,{stage:'RUNNING',note:'Synchronizing the selected local Preview wallet through the original Wallet SDK. No transaction is submitted.'});return;
  }
  if(req.method==='GET'&&path==='/api/contract/receipt'){
    const name=new URL(req.url,ORIGIN).searchParams.get('name')||'';
    if(!NAME.test(name))throw Error('INVALID_CONTRACT_NAME');
    sendJson(res,200,publicContractReceipts.get(name)||{status:'NO_LOCAL_HELLO_CALL_RECEIPT',transactionId:null,
      note:'No correlated Hello World receipt is available from this Studio session.'});return;
  }
  if(req.method==='GET'&&path==='/api/workspace/tree'){
    sendJson(res,200,{root:'issuer-app',files:workspace.publicTree()});return;
  }
  if(req.method==='GET'&&path==='/api/workspace/public-file'){
    const q=new URL(req.url,ORIGIN).searchParams;
    sendJson(res,200,workspace.publicFile(q.get('name'),q.get('kind')));return;
  }
  if(req.method==='GET'&&path==='/api/contract/interface'){
    const name=new URL(req.url,ORIGIN).searchParams.get('name');
    sendJson(res,200,inspectContract(workspace,name));return;
  }
  if(req.method==='GET'&&path==='/api/contract/pending'){
    const name=new URL(req.url,ORIGIN).searchParams.get('name');
    workspace.paths(name);
    const file=join(APP,'.coxy-studio-call-guards',name+'.pending.json');
    if(!existsSync(file)){sendJson(res,200,{pending:false});return;}
    if(!lstatSync(file).isFile()||lstatSync(file).isSymbolicLink())throw Error('UNSAFE_PENDING_GUARD');
    let g;try{g=JSON.parse(readFileSync(file,'utf8'));}catch{throw Error('PENDING_GUARD_INVALID');}
    sendJson(res,200,{pending:true,name,contractAddress:HASH.test(g.contractAddress??'')?g.contractAddress:null,
      circuit:typeof g.circuit==='string'?g.circuit:null,
      transactionId:HASH.test(g.transactionId??'')?g.transactionId:null,status:g.status||'UNKNOWN',
      note:'An uncertain submitted call must not be retried; independently reconcile its public receipt first.'});return;
  }
  if(req.method==='POST'&&path==='/api/contract/reconcile'){
    requirePost(req,auth);if(action)throw Error('OPERATION_ALREADY_RUNNING');
    const b=await readJson(req);const name=b.name;workspace.paths(name);
    const file=join(APP,'.coxy-studio-call-guards',name+'.pending.json');
    if(!existsSync(file)||!lstatSync(file).isFile()||lstatSync(file).isSymbolicLink())throw Error('NO_SAFE_PENDING_CALL_GUARD');
    const g=JSON.parse(readFileSync(file,'utf8'));
    if(g.status!=='SUBMITTED_VERIFY_INCLUSION'||!HASH.test(g.transactionId??''))throw Error('PENDING_CALL_HAS_NO_PUBLIC_HASH_MANUAL_REVIEW_REQUIRED');
    if(b.transactionId!==g.transactionId||b.confirm!==`RECONCILE ${name} PREVIEW`)throw Error('PUBLIC_TX_CONFIRMATION_MISMATCH');
    const endpoint='https://indexer.preview.midnight.network/api/v4/graphql';
    const hashes=JSON.stringify(g.transactionId),address=JSON.stringify(g.contractAddress);
    const query=`{transactions(offset:{hash:${hashes}}){hash ... on RegularTransaction{transactionResult{status}}} contractAction(address:${address}){__typename ... on ContractCall {entryPoint} transaction{hash}}}`;
    let d;try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)});
      d=await response.json();if(!response.ok||d.errors?.length)throw Error('INDEXER_UNAVAILABLE');
    }catch{throw Error('PUBLIC_PREVIEW_RECONCILIATION_UNAVAILABLE_KEEP_GUARD');}
    const tx=d.data?.transactions?.find(t=>String(t.hash||'').replace(/^0x/i,'')===g.transactionId);
    const a=d.data?.contractAction;
    if(tx?.transactionResult?.status!=='SUCCESS'||String(a?.transaction?.hash??'').replace(/^0x/i,'')!==g.transactionId||a.entryPoint!==g.circuit)
      throw Error('CALL_TX_OR_CONTRACT_ACTION_NOT_CONFIRMED_KEEP_GUARD');
    const confirmed=file.replace(/\.pending\.json$/,'.confirmed-'+Date.now()+'.json');
    renameSync(file,confirmed);
    sendJson(res,200,{status:'ONCHAIN_CALL_SUCCESS_GUARD_ARCHIVED',transactionId:g.transactionId,
      note:'Public receipt and latest circuit match. Private state and wallet balances must still be verified before further use.'});return;
  }
  if(req.method==='GET'&&path==='/api/contract/public-action'){
    const name=new URL(req.url,ORIGIN).searchParams.get('name');
    const info=inspectContract(workspace,name);
    if(!info.contractAddress){sendJson(res,200,{found:false,note:'No recorded public Preview deployment.'});return;}
    try{
      const endpoint='https://indexer.preview.midnight.network/api/v4/graphql';
      const query=`{contractAction(address: "${info.contractAddress}"){__typename ... on ContractCall {entryPoint} transaction {hash block {height}}}}`;
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)});
      const body=await response.json();
      if(!response.ok||body.errors?.length)throw Error('PUBLIC_INDEXER_ERROR');
      const a=body.data?.contractAction;
      const tx=String(a?.transaction?.hash??'').replace(/^0x/i,'');
      sendJson(res,200,{found:!!a,contractAddress:info.contractAddress,entryPoint:String(a?.entryPoint??'').slice(0,100),
        transactionId:HASH.test(tx)?tx:null,blockHeight:a?.transaction?.block?.height??null,
        note:'Public latest action only; does not reveal private amounts or wallet state.'});
    }catch{sendJson(res,503,{found:false,error:'PREVIEW_INDEXER_READ_UNAVAILABLE'});}return;
  }
  if(req.method==='POST'&&path==='/api/contract/action'){
    requirePost(req,auth);if(action)throw Error('OPERATION_ALREADY_RUNNING');
    const b=await readJson(req);
    const info=inspectContract(workspace,b.name);
    if(b.action==='artifacts'){
      if(!workspace.summary(b.name).compiled)throw Error('PROJECT_NOT_COMPILED');
      startOperation(['artifacts',b.name,'--open','code'],{kind:'artifacts',name:b.name});
      sendJson(res,202,{stage:'RUNNING',note:'Opening generated artifacts with the original toolkit from its correct working directory.'});return;
    }
    if(b.action==='state'){
      if(!info.contractAddress)throw Error('PUBLIC_CONTRACT_DEPLOYMENT_RECORD_REQUIRED');
      startOperation(['contract-state',b.name],{kind:'contract-state',name:b.name});
      sendJson(res,202,{stage:'RUNNING',note:'Reading public contract state in original local CLI.'});return;
    }
    if(b.action==='guided-message'){
      const p=workspace.summary(b.name);
      const {circuit,arguments:args}=validateArgs(info,b.circuit,b.args);
      if(!info.guidedHello||p.kind!=='template'||p.witnessNames.length||!p.compiledFresh||
         circuit.name!=='storeMessage'||circuit.args.length!==1||circuit.args[0].type.kind!=='text')
        throw Error('ONLY_ORIGINAL_HELLO_STOREMESSAGE_IS_GUIDED');
      const message=args[0];
      if(typeof message!=='string'||!message.trim()||message==='0'||/[\r\n\x00-\x1f]/.test(message)||
        Buffer.byteLength(message,'utf8')>240)throw Error('HELLO_PUBLIC_MESSAGE_MUST_BE_1_TO_240_UTF8_BYTES_ONE_LINE');
      if(b.contractAddress!==info.contractAddress||b.confirm!==`CALL ${b.name}.storeMessage ON PREVIEW`)
        throw Error('EXPLICIT_HELLO_CALL_CONFIRMATION_REQUIRED');
      // Capture the previous action. A later DIFFERENT action is needed for a correlated receipt.
      let before=null;try{before=await publicContractAction(info.contractAddress);}catch{}
      let supplied=false;
      publicContractReceipts.set(b.name,{status:'AWAITING_LOCAL_APPROVAL',transactionId:null,
        note:'Message will be entered at the original CLI prompt. Separate on-chain approval remains required.'});
      startOperation(['contract-call',b.name],{kind:'contract-call',name:b.name,circuit:'storeMessage',mode:'guided-message'}, {},
        ()=>{
          // This callback starts a read-only indexer reconciliation, never a retry or second call.
          void (async()=>{
            try{
              const a=await publicContractAction(info.contractAddress);
              const fresh=before?.found&&a.transactionId!==before.transactionId;
              const valid=fresh&&a.entryPoint==='storeMessage'&&a.status==='SUCCESS';
              publicContractReceipts.set(b.name,{status:valid?'ONCHAIN_CALL_SUCCESS':'LATEST_ACTION_NOT_CORRELATED',
                transactionId:valid?a.transactionId:null,blockHeight:valid?a.blockHeight:null,
                note:valid?'New public storeMessage call in a different transaction from the recorded prior action. Check on-chain public contract state to verify the message.':'Latest public action could not be correlated safely. Read contract state and independently inspect Explorer; do not resubmit an uncertain call.'});
            }catch{publicContractReceipts.set(b.name,{status:'PUBLIC_INDEXER_UNAVAILABLE',transactionId:null,
              note:'CLI finished but no independent transaction receipt was recovered. Do not submit again until reconciled.'});}
          })();
        },(child,output)=>{
          if(supplied)return;
          // Match the real original Hello World input prompt; do NOT inject into any other prompt.
          if(/New Hello World message\s*\[0=Cancel\]\s*:\s*$/i.test(output)){
            supplied=true;child.stdin.write(message+'\n');
            append('\n[STUDIO] Public Hello World message supplied to original CLI; check final 1/0 approval below.\n');
          }
        });
      sendJson(res,202,{stage:'RUNNING',note:'The Hello World public message is passed to the original CLI at its matching input prompt. You must still approve the transaction. A public receipt will be checked after exit.'});return;
    }
    if(b.action==='guided-call'){
      const project=workspace.summary(b.name);
      if(!info.contractAddress||!project.compiledFresh)throw Error('VERIFIED_DEPLOYED_COMPILED_BUILD_REQUIRED');
      if(project.kind!=='template'||project.witnessNames.length)throw Error('ORIGINAL_GUIDED_CALL_ONLY_SUPPORTS_TOOLKIT_TEMPLATES');
      startOperation(['contract-call',b.name],{kind:'contract-call',name:b.name});
      sendJson(res,202,{stage:'RUNNING',note:'The original toolkit will select the circuit and request input and approval. Review its local terminal prompts.'});return;
    }
    if(b.action==='signed-call'){
      if(!CALL_RUNTIME_READY)throw Error('TRUSTED_LOCAL_CONTRACT_CALL_ADAPTER_REQUIRED');
      const {circuit,arguments:args}=validateArgs(info,b.circuit,b.args);
      if(b.contractAddress!==info.contractAddress||b.confirm!==`CALL ${b.name}.${circuit.name} ON PREVIEW`)throw Error('CALL_CONFIRMATION_MISMATCH');
      // Fixed, allowlisted project and compiled circuit; Accept only developer-typed local inputs; never expose their values in logs.
      const requests=join(APP,'.coxy-studio-call-requests');
      if(!existsSync(requests))mkdirSync(requests,{recursive:true,mode:0o700});
      if(!lstatSync(requests).isDirectory()||lstatSync(requests).isSymbolicLink())throw Error('UNSAFE_CALL_REQUEST_DIRECTORY');
      const request=join(requests,`${b.name}-${randomBytes(9).toString('hex')}.json`);
      writeFileSync(request,JSON.stringify({schema:'coxy-studio-contract-call-v1',network:'preview',
        name:b.name,contractAddress:info.contractAddress,circuit:circuit.name,args})+'\n',{flag:'wx',mode:0o600});
      startShellOperation(['node',shellQuote(join(HERE,'contract-call-operator.mjs')),shellQuote(request)].join(' '),
        {kind:'contract-call',name:b.name,circuit:circuit.name,mode:'trusted-runtime'},
        {COXY_STUDIO_CALL_RUNTIME:CALL_RUNTIME,COXY_ISSUER_APP_DIR:APP});
      sendJson(res,202,{stage:'RUNNING',note:'A local CLI will ask for explicit YES approval before invoking the trusted private SDK runtime. This submission must be independently verified.'});return;
    }
    throw Error('UNKNOWN_CONTRACT_ACTION');
  }
  if(req.method==='GET'&&path==='/api/project'){
    const name=new URL(req.url,ORIGIN).searchParams.get('name');
    sendJson(res,200,{...workspace.read(name),issuerProfile:issuerProfiles.status(name)});return;
  }
  if(req.method==='POST'&&path==='/api/project/create'){
    requirePost(req,auth);if(action)throw new Error('OPERATION_ALREADY_RUNNING');
    const b=await readJson(req);
    if(b.mode==='template'){
      const name=String(b.name||'');const tpl=String(b.template||'');
      if(!NAME.test(name)||!['hello','counter','vote','escrow','auction'].includes(tpl))throw new Error('INVALID_CONTRACT_TEMPLATE');
      const paths=workspace.paths(name);
      if(existsSync(paths.source)||existsSync(paths.template)||existsSync(paths.build)||workspace.locked(name))
        throw new Error('CONTRACT_NAME_ALREADY_EXISTS');
      startOperation(['new',name,'--template',tpl],{kind:'create',name,template:tpl},{},()=>workspace.markTemplate(name,tpl));
      sendJson(res,202,{stage:'RUNNING',name,note:'Creating a toolkit template. Then load and compile it. No blockchain transaction.'});return;
    }
    if(b.mode!=='blank'&&b.mode!=='import')throw new Error('INVALID_PROJECT_CREATION_MODE');
    const result=workspace.create({name:b.name,source:b.source});
    sendJson(res,201,{project:result});return;
  }
  if(req.method==='POST'&&path==='/api/issuer-profile/prepare'){
    requirePost(req,auth);if(action)throw new Error('OPERATION_ALREADY_RUNNING');
    const b=await readJson(req);
    sendJson(res,201,{profile:issuerProfiles.prepare(String(b.name||''))});return;
  }
  if(req.method==='POST'&&path==='/api/issuer-profile/wallet-init'){
    requirePost(req,auth);
    const b=await readJson(req);openSecureWalletTerminal(String(b.name||''));
    sendJson(res,202,{stage:'WALLET_SETUP_IN_PRIVATE_TERMINAL',note:'Private wallet setup is handled outside this browser. Do not copy recovery words here.'});return;
  }
  if(req.method==='POST'&&path==='/api/issuer-profile/wallet-recovery'){
    requirePost(req,auth);const b=await readJson(req);
    openSecureWalletTerminal(String(b.name||''),'wallet-recovery');
    sendJson(res,202,{stage:'PRIVATE_RECOVERY_TERMINAL_OPENED',note:'Unlock and back up the recovery words privately in the separate terminal; nothing is sent here.'});return;
  }
  if(req.method==='GET'&&path==='/api/funding-wallets'){
    sendJson(res,200,{wallets:fundingWallets.list(workspace.list()),signerReady:FUNDING_RUNTIME_READY,
      note:FUNDING_RUNTIME_READY?'A local SDK signer runtime is configured; actual Preview acceptance must be verified.':'Wallet linking and private balance checks work; live sending/redesignation requires a reviewed local funding SDK runtime, or use the existing Coxy Wallet send UI.'});return;
  }
  if(req.method==='POST'&&path==='/api/funding-wallet/import'){
    requirePost(req,auth);const b=await readJson(req);
    sendJson(res,201,{wallet:fundingWallets.import({label:b.label,folder:b.folder,build:b.build||'coxy-test'}),
      note:'Linked existing encrypted local wallet by REFERENCE only. No vault bytes, wallet passwords or keys were read or copied.'});return;
  }
  if(req.method==='POST'&&path==='/api/funding-wallet/check'){
    requirePost(req,auth);const b=await readJson(req);
    const donor=fundingWallets.get(b.walletId);
    openPrivateFundingTerminal({phase:'check',donor});
    sendJson(res,202,{stage:'PRIVATE_WALLET_BALANCE_CHECK',note:'Wallet SDK synchronization and balance checks run only in the separate private Linux terminal.'});return;
  }
  if(req.method==='POST'&&path==='/api/funding-wallet/fund'){
    requirePost(req,auth);const b=await readJson(req);
    const phase=String(b.phase||'');
    const destinationName=String(b.destinationProject||'');
    let prof=null;
    if(destinationName){
      const p=workspace.summary(destinationName);prof=issuerProfiles.status(p.name);
      if(!prof.compatible||!prof.prepared||!prof.walletReadyForCheck)throw new Error('SELECT_FUNDED_TARGET_ISSUER_WALLET');
    }
    const donor=fundingWallets.ensureDistinct(b.walletId,prof?.vaultFolder);
    const fund=validateFundingAction({phase,recipient:b.recipient,amountNight:b.amountNight});
    const donorPublic=readPublicFundingSnapshot(donor.folder);
    if((phase==='send-night'?donorPublic.nightAddress:donorPublic.dustAddress)===fund.recipient)
      throw new Error('CANNOT_FUND_SOURCE_WALLET_OWN_ADDRESS');
    if(b.confirm!==(phase==='send-night'?'SEND PREVIEW NIGHT':'REDIRECT PREVIEW DUST'))
      throw new Error('EXPLICIT_FUNDING_APPROVAL_REQUIRED');
    if(!FUNDING_RUNTIME_READY)throw new Error('TRUSTED_FUNDING_SDK_RUNTIME_NOT_CONFIGURED');
    // No destination matching from private contents. Compare against PUBLIC checkpoint when it exists.
    if(prof){
      const snapshot=readPublicFundingSnapshot(prof.vaultFolder);
      const publicTarget=phase==='send-night'?snapshot.nightAddress:snapshot.dustAddress;
      if(publicTarget&&publicTarget!==fund.recipient)throw new Error('RECIPIENT_DOES_NOT_MATCH_SELECTED_TARGET_PUBLIC_CHECKPOINT');
    }
    openPrivateFundingTerminal({...fund,donor,amountNight:b.amountNight});
    sendJson(res,202,{stage:'PRIVATE_APPROVAL_REQUIRED',note:'Private funding terminal launched. Separate wallet SDK authorization and receipt checks are mandatory. Never retry an uncertain send.'});return;
  }

  if(req.method==='GET'&&path==='/api/issuer-profile/funding'){
    const name=new URL(req.url,ORIGIN).searchParams.get('name');
    const profile=issuerProfiles.status(name);
    if(!profile.prepared)throw new Error('ISSUER_PROFILE_PREPARE_FIRST');
    sendJson(res,200,{project:name,walletExists:profile.walletReadyForCheck,
      ...readPublicFundingSnapshot(profile.vaultFolder)});return;
  }
  if(req.method==='GET'&&path==='/api/funding/receipt'){
    const hash=new URL(req.url,ORIGIN).searchParams.get('hash')||'';
    if(!PUBLIC_TX.test(hash))throw new Error('PREVIEW_TRANSACTION_HASH_REQUIRED');
    try{sendJson(res,200,await lookupPublicFundingTransaction(hash));}
    catch(e){sendJson(res,503,{error:e.message==='PREVIEW_INDEXER_QUERY_FAILED'?e.message:'PREVIEW_INDEXER_UNAVAILABLE_NO_ACTION_SENT'});}
    return;
  }
  if(req.method==='POST'&&path==='/api/issuer-profile/readiness'){
    requirePost(req,auth);const b=await readJson(req),name=String(b.name||'');
    const profile=issuerProfiles.status(name);
    if(!profile.walletReadyForCheck)throw new Error('DEDICATED_WALLET_NOT_CREATED_YET');
    startOperation(['wallet-ready'],{kind:'readiness',name,mode:'isolated-issuer'},issuerEnv(name));
    sendJson(res,202,{stage:'RUNNING',note:'Checking only the isolated Preview wallet. No transaction is sent.'});return;
  }
  if(req.method==='POST'&&path==='/api/issuer-profile/register-dust'){
    requirePost(req,auth);const b=await readJson(req),name=String(b.name||'');
    const profile=issuerProfiles.status(name);
    if(!profile.walletReadyForCheck)throw new Error('DEDICATED_WALLET_NOT_CREATED_YET');
    if(b.confirm!==`REGISTER DUST ${name}`)throw new Error('DUST_REGISTRATION_CONFIRMATION_REQUIRED');
    startOperation(['register-dust','--execute'],{kind:'register-dust',name,mode:'isolated-issuer'},issuerEnv(name));
    sendJson(res,202,{stage:'RUNNING',note:'Preview DUST registration: explicit CLI approval and wallet synchronization required.'});return;
  }
  if(req.method==='POST'&&path==='/api/project/save'){
    requirePost(req,auth);if(action)throw new Error('OPERATION_ALREADY_RUNNING');
    const b=await readJson(req);
    sendJson(res,200,{project:workspace.save(b)});return;
  }
  if(req.method==='POST'&&path==='/api/project/compile'){
    requirePost(req,auth);if(action)throw new Error('OPERATION_ALREADY_RUNNING');
    const b=await readJson(req);const project=workspace.summary(b.name);
    if(project.lock)throw new Error(project.lock);
    if(project.kind==='template'){
      startOperation(['compile',project.name],{kind:'compile',name:project.name,mode:'toolkit'});
    }else startCustomCompile(project.name);
    sendJson(res,202,{stage:'RUNNING',name:project.name,note:'Compiles locally. No fee, signature, or transaction.'});return;
  }
  if(req.method==='POST'&&path==='/api/issuer/check'){
    requirePost(req,auth);
    const b=await readJson(req);
    const d=publicDeployment();
    if(d?.network!=='preview'||!d?.contractAddress||!d?.artifactName)
      throw new Error('VALID_EXISTING_PREVIEW_ISSUER_REQUIRED');
    if(b.mode==='contract'){
      startOperation(['status'],{kind:'issuer-status',mode:'read-only'},
        {COXY_ISSUER_CONTRACT_NAME:d.artifactName,COXY_ISSUER_VAULT_DIR:CMT_VAULT});
      sendJson(res,202,{stage:'RUNNING',note:'Reading existing public issuer contract. No transaction submitted.'});return;
    }
    if(b.mode==='wallet'){
      fundingWallets.get('cmt'); // owner, symlink and private-root checks
      startOperation(['wallet-ready'],{kind:'issuer-wallet',mode:'read-only'},
        {COXY_ISSUER_CONTRACT_NAME:d.artifactName,COXY_ISSUER_VAULT_DIR:CMT_VAULT});
      sendJson(res,202,{stage:'RUNNING',note:'Checking issuer wallet synchronization and DUST. This is not a CMT balance proof.'});return;
    }
    throw new Error('UNKNOWN_ISSUER_CHECK');
  }
  if(req.method==='POST'&&path==='/api/issuer/send'){
    requirePost(req,auth);
    const b=await readJson(req);
    const d=publicDeployment();
    if(b.contractAddress!==d?.contractAddress)throw new Error('ISSUER_CONTRACT_CONFIRMATION_MISMATCH');
    fundingWallets.get('cmt'); // checks owner, no symlinks, safe private vault path
    const transfer=validateIssuerTransfer({deployment:d,recipient:b.recipient,amount:b.amount,
      confirm:b.confirm,walletExists:true});
    // The original issuer CLI holds the pending/recipient-confirmation guard and checks
    // spendable CMT in its synchronized, PRIVATE SDK wallet before any submission.
    startOperation(['transfer',transfer.recipient,transfer.amount,'--execute'],
      {kind:'issuer-transfer',contractAddress:d.contractAddress},
      {COXY_ISSUER_CONTRACT_NAME:d.artifactName,COXY_ISSUER_VAULT_DIR:CMT_VAULT});
    sendJson(res,202,{stage:'RUNNING',note:'The original CMT issuer wallet is preparing a REAL shielded transfer. Check full recipient, amount and fees at its separate CLI 1/0 approval. No automatic retries.'});return;
  }
  if(req.method==='GET'&&path==='/api/latest-issuer-action'){
    try{sendJson(res,200,await latestPublicIssuerAction());}
    catch{sendJson(res,503,{found:false,error:'PUBLIC_INDEXER_LOOKUP_UNAVAILABLE_NO_TRANSACTION_SENT'});}
    return;
  }
  if(req.method==='POST'&&path==='/api/start'){
    requirePost(req,auth);
    const b=await readJson(req);
    if(b.operation==='mint'){
      const d=publicDeployment();
      if(d?.network!=='preview'||!d?.contractAddress||!d?.artifactName)throw new Error('VALID_EXISTING_PREVIEW_ISSUER_REQUIRED');
      if(b.contractAddress!==d.contractAddress)throw new Error('CONTRACT_CONFIRMATION_MISMATCH');
      const amount=String(b.amount??'');
      if(!/^[1-9][0-9]{0,3}$/.test(amount)||Number(amount)>1000)throw new Error('MINT_AMOUNT_MUST_BE_1_TO_1000');
      if(!existsSync(join(CMT_VAULT,'wallet.enc.json')))throw new Error('ISOLATED_ISSUER_WALLET_MISSING');
      startOperation(['mint',amount,'--execute'],{kind:'mint',contractAddress:d.contractAddress,amount},
        {COXY_ISSUER_CONTRACT_NAME:d.artifactName,COXY_ISSUER_VAULT_DIR:CMT_VAULT});
      sendJson(res,202,{stage:'RUNNING',note:'Original CLI retains password/approval prompts and nonce guard. Do not retry if submission becomes uncertain.'});return;
    }
    if(b.operation==='deploy'){
      const name=String(b.name||'');
      const p=workspace.summary(name);
      if(p.lock)throw new Error(p.lock);
      if(!p.compiledFresh)throw new Error('COMPILE_CURRENT_SOURCE_BEFORE_DEPLOY');
      if(publicDeployment()?.artifactName===name)throw new Error('EXISTING_ISSUER_REDEPLOY_DENIED');
      const profile=issuerProfiles.status(name);
      if(p.deploySafe)startOperation(['deploy',name,'--execute'],{kind:'deploy',name,mode:'toolkit'},
        {COXY_ISSUER_VAULT_DIR:DEFAULT_VAULT});
      else if(profile.compatible){
        if(!profile.deployReady)throw new Error(profile.deploymentRecorded?'ISSUER_DEPLOYMENT_ALREADY_RECORDED':
          profile.pending?'PENDING_DEPLOYMENT_GUARD':!profile.prepared?'PREPARE_ISOLATED_ISSUER_PROFILE_FIRST':
          !profile.matching?'ISSUER_PROFILE_SOURCE_OR_ARTIFACT_CHANGED':
          !profile.walletReadyForCheck?'CREATE_AND_FUND_DEDICATED_ISSUER_WALLET_FIRST':'ISSUER_PROFILE_NOT_READY');
        startOperation(['deploy','--execute'],{kind:'deploy',name,mode:'isolated-issuer'},issuerEnv(name));
      }else startCustomDeploy(name);
      sendJson(res,202,{stage:'RUNNING',note:'Local signer requires separate confirmation; deploy is not automatically verified.'});return;
    }
    throw new Error('UNKNOWN_OPERATION');
  }
  if(req.method==='POST'&&path==='/api/input'){
    requirePost(req,auth);
    if(!action)throw new Error('NO_RUNNING_CLI');
    const b=await readJson(req);
    const value=String(b.value??'');
    if(value.length<1||value.length>256||/[\r\n\x00]/.test(value))throw new Error('INVALID_LOCAL_INPUT');
    // The CLI prompt defines allowed numeric answers; reject any other number server-side.
    const live=pendingInput();
    if(!live)throw new Error('CLI_NOT_AWAITING_NEW_INPUT');
    const prompt=classifyPrompt(trimTranscript(),true);
    if(prompt.mode==='choice'&&!prompt.choices.includes(Number(value)))throw new Error('CLI_CHOICE_NOT_ALLOWED');
    if(prompt.mode==='choice'&&!/^(?:0|[1-9][0-9]?)$/.test(value))throw new Error('CLI_CHOICE_MUST_BE_INTEGER');
    if(live.mode==='password'&&value.length>256)throw new Error('PASSWORD_INPUT_TOO_LONG');
    // Write ONLY to the local PTY; never retain or echo input in this service.
    // Reserve this exact prompt before writing: a double-click or delayed
    // browser poll must not submit the same approval/password a second time.
    lastInputPromptKey=live.key;
    action.stdin.write(value+'\n');
    sendJson(res,200,{accepted:true});return;
  }
  if(req.method==='POST'&&path==='/api/unpair'){
    requirePost(req,auth);
    const token=cookie(req,'coxy_studio_session');sessions.delete(token);checkedCmtWallets.clear();requestedCmtBalanceReveals.clear();
    sendJson(res,200,{unpaired:true},{'Set-Cookie':'coxy_studio_session=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/'});return;
  }
  sendJson(res,404,{error:'NOT_FOUND'});
}
const server=createServer((req,res)=>{
  main(req,res).catch(e=>{
    const code=e.message==='OPERATION_ALREADY_RUNNING'?409:
      ['CSRF_CHECK_FAILED','FOREIGN_ORIGIN','OPERATOR_PAIRING_REQUIRED'].includes(e.message)?403:400;
    sendJson(res,code,{error:String(e.message).slice(0,120)});
  });
});
server.listen(PORT,'127.0.0.1',()=>{
  console.log(`COXY LOCAL OPERATOR STUDIO: ${ORIGIN}`);
  console.log(`PAIR CODE (never enter in cPanel or a public page): ${pairCode}`);
  console.log(`Original toolkit: ${TOOLKIT}`);
  console.log(`Local workspace: ${APP}`);
  console.log('Only local browser sessions can connect. No wallet material or inputs are saved by this service.');
});
