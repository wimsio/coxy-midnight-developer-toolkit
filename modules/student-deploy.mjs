#!/usr/bin/env node
/**
 * Experimental on-chain Preview deploy for five *unchanged* witness-free classroom templates.
 * Never broadcasts without a local interactive confirmation, or reports missing confirmation as PASS.
 * Wallet seed and passwords never come from CLI args and are never logged.
 */
import { existsSync, readFileSync, mkdirSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openIssuerVault, privateStatePass } from './issuer-vault.mjs';
import { confirmPublicAction } from './confirm-action.mjs';
import { safeAtomicJSON } from './issuer-spec.mjs';
import * as engine from './issuer-engine.mjs';

const app=process.env.COXY_ISSUER_APP_DIR || process.cwd();
const vault=process.env.COXY_ISSUER_VAULT_DIR || join(process.env.HOME,'.local/share/coxy-midnight-issuer/preview');
const name=process.argv[2];
const approved=process.argv[3]==='--execute' && process.argv.length===4;
const allowed=new Set(['hello','counter','vote','escrow','auction']);
function die(text){throw new Error(text)}
async function runStudentDeploy() {
if(!name || !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(name) || !approved) die('USAGE: deploy NAME --execute');
const source=join(app,'contract',`${name}.compact`);
const meta=join(app,'contract',`${name}.template.json`);
const build=join(app,'managed',name);
const manifest=join(build,'.coxy-build.json');
const outputDir=join(app,'student-deployments');
const output=join(outputDir,`${name}.preview.json`);
const lock=join(vault,`${name}.deploy.pending`);
if(existsSync(output)||existsSync(lock)) die('DUPLICATE_DEPLOYMENT_GUARD: deployment already recorded/pending; inspect before retrying.');
for(const p of [source,meta,manifest,join(build,'contract/index.js'),join(build,'compiler/contract-info.json')]){
  if(!existsSync(p)) die(`MISSING_DEPLOY_PREREQUISITE: ${p}`);
}
const template=JSON.parse(readFileSync(meta,'utf8'));
const compiled=JSON.parse(readFileSync(manifest,'utf8'));
if(!allowed.has(template.template) || template.schema!=='coxy-student-template-1') die('UNKNOWN_OR_UNTRUSTED_TEMPLATE');
const hash=createHash('sha256').update(readFileSync(source)).digest('hex');
if(hash!==template.sourceSha256||hash!==compiled.sha256) die('TEMPLATE_MODIFIED_SINCE_BUILD: recompile then use a reviewed deployment adapter; never auto-deploy changed source.');
if(compiled.compiler!=='0.37.0'||compiled.compactRuntime!=='0.22.0') die('LEDGER9_VERSION_REQUIRED');
const contractInfo=JSON.parse(readFileSync(join(build,'compiler/contract-info.json'),'utf8'));
if(contractInfo['runtime-version']!=='0.22.0') die('COMPACT_RUNTIME_MISMATCH');
// Keep this generic adapter restricted to no-witness classroom contracts.
const typeData=readFileSync(join(build,'contract/index.d.ts'),'utf8');
if(/\bwitness\s*\(/i.test(typeData)) die('CUSTOM_WITNESSES_REQUIRE_MANUAL_PROVIDER_ADAPTER');
if(!process.stdin.isTTY) die('LOCAL_INTERACTIVE_APPROVAL_REQUIRED');
console.log(`CLASSROOM ONLY. About to deploy "${template.template}" (${name}) to PUBLIC Midnight PREVIEW.`);
console.log('This consumes DUST and makes public contract state visible. No funds should be deposited into student templates.');
const confirmation=await confirmPublicAction(`DEPLOY ${name}`, 'Public Preview deployment; DUST will be consumed.');
if(!confirmation){console.log('CANCELLED: No contract deployment was authorized.'); process.exit(10);}
mkdirSync(outputDir,{recursive:true,mode:0o700});
mkdirSync(vault,{recursive:true,mode:0o700});
let ctx, seed;
try {
  const user=await openIssuerVault();
  seed=user.seed;
  console.log('  Public unshielded issuer address:',user.address);
  ctx=await engine.openConnectedWallet(seed,user.address);
  const state=await engine.syncWallet(ctx);
  if(BigInt(state.dust.balance(new Date()))<=0n) die('DUST_NOT_AVAILABLE: request Preview tNIGHT and register it for DUST before deploying.');
  const privatePassword=await privateStatePass(user.password);
  const providers=engine.createIssuerProviders(ctx,privatePassword,build);
  const ContractModule=await import(pathToFileURL(join(build,'contract/index.js')).href);
  const { CompiledContract }=await import('@midnightntwrk/compact-js');
  const { deployContract }=await import('@midnightntwrk/midnight-js/contracts');
  const built=CompiledContract.make(`CoxyStudent_${name}`,ContractModule.Contract).pipe(
    CompiledContract.withVacantWitnesses,
    CompiledContract.withCompiledFileAssets(build)
  );
  // Durable guard is created immediately before the first possible chain submission.
  // Durable guard must survive crashes. Never delete after a submission attempt automatically.
  const fd=openSync(lock,'wx',0o600);
  writeFileSync(fd,JSON.stringify({schema:'coxy-student-pending-1',name,network:'preview',createdAt:new Date().toISOString()}));
  closeSync(fd);
  const deployed=await deployContract(providers,{compiledContract:built});
  const address=deployed?.deployTxData?.public?.contractAddress;
  if(typeof address!=='string'||!address) die('DEPLOY_RETURNED_NO_CONTRACT_ADDRESS: inspect Preview before retrying.');
  let result='TRANSACTION_RETURNED_NOT_INDEPENDENTLY_VERIFIED';
  try {
    const chain=await providers.publicDataProvider.queryContractState(address);
    if(chain) result='CONTRACT_STATE_READ_CONFIRMED';
  } catch(err){ console.warn('Indexer read not yet confirmed:',err.message); }
  safeAtomicJSON(output,{schema:'coxy-classroom-deployment-v1',name,template:template.template,network:'preview',contractAddress:address,sourceSha256:hash,status:result,verifiedAt:new Date().toISOString()},{exclusive:true});
  console.log(`Contract address: ${address}\nStatus: ${result}`);
  console.log('BACK UP encrypted wallet and private-state store before making further changes.');
} finally {
  if(ctx) try { await engine.closeWallet(ctx); } catch(err){ console.warn('Wallet checkpoint/stop warning:',err.message); }
  if(seed) seed.fill(0);
  console.log(`Durable deployment guard: ${lock}`);
  console.log('If a submission failed or timed out, verify Preview indexer/explorer before trying again.');
}

}
runStudentDeploy().catch(error=>{
  console.error('\n  DEPLOYMENT INCOMPLETE:',error?.message || 'Preview deployment did not complete');
  const pending=existsSync(lock);
  if(pending) console.error('  A deployment may have been submitted. Inspect the pending guard and chain before any retry.');
  else console.error('  No transaction was submitted by this attempt; inspect wallet sync and DUST funding.');
  if (error?.code === 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED') process.exitCode=21;
  else if (error?.message === 'PROMPT_CANCELLED') process.exitCode=22;
  else process.exitCode=1;
});
