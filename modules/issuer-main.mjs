#!/usr/bin/env node
/**
 * Coxy Midnight Issuer v2.0 — explicit, local-only CLI.
 * No wallet secrets or signing material are displayed, logged, or accepted in arguments.
 * Live Preview operations are unverified until run by the user on a funded wallet.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openIssuerVault, privateStatePass, witnessState } from './issuer-vault.mjs';
import { confirmPublicAction } from './confirm-action.mjs';
import { NETWORK, PRIVATE_STATE_ID, TEST_TOKEN, MAX_PER_MINT,
  parseAmount, parseIndex, validateShieldedAddress, tokenColor,
  needBroadcastApproval, safeAtomicJSON, readJSON, journal, withLock } from './issuer-spec.mjs';

const APP = process.env.COXY_ISSUER_APP_DIR || process.cwd();
const VAULT = process.env.COXY_ISSUER_VAULT_DIR || join(process.env.HOME, '.local/share/coxy-midnight-issuer/preview');
const DEPLOYMENT = join(APP,'issuer-public.json');
const EVENTS = join(VAULT,'issuer-events.jsonl');
const LOCK = join(VAULT,'issuer-operation.lock');
const cmd = process.argv[2] || 'help';
const args = process.argv.slice(3);

function failIfUnexpected(args,allowed=[]) {
  for (const s of args) if (!allowed.includes(s)) throw new Error(`UNKNOWN_ARGUMENT: ${s}`);
}
async function confirmExactly(text) {
  const yes = await confirmPublicAction(text, 'Real Midnight Preview operation; network fees may be charged.');
  if (!yes) throw new Error('USER_CANCELLED: no approval to submit transaction');
}

function lastOperation(op) {
  if (!existsSync(EVENTS)) return null;
  // Bound the amount of journal data parsed to avoid accidental large JSON loads.
  const content=readFileSync(EVENTS,'utf8');
  if(content.length>10_000_000) throw new Error('JOURNAL_TOO_LARGE: archive after verification');
  const entries=content.trim().split('\n');
  for(let i=entries.length-1;i>=0;i--) {
    if(!entries[i]) continue;
    let event;
    try { event=JSON.parse(entries[i]); }
    catch { throw new Error('UNREADABLE_ISSUER_JOURNAL: inspect before further transactions'); }
    if(event.operation===op) return event;
  }
  return null;
}
function noUnresolvedSubmission(op) {
  const recent=lastOperation(op);
  if(recent?.status==='ACTION_STARTED' || (op==='transfer' && recent?.status==='SUBMITTED_NOT_RECIPIENT_CONFIRMED')) {
    throw new Error(`UNRESOLVED_${op.toUpperCase()}_ATTEMPT: inspect chain and local journal before retrying; never blindly resubmit`);
  }
}
function publicDeployment() {
  if (!existsSync(DEPLOYMENT)) throw new Error('ISSUER_CONTRACT_NOT_DEPLOYED: run deploy --execute');
  const data=readJSON(DEPLOYMENT);
  if (data.schema !== 'coxy-midnight-issuer-deploy-v2' || data.network !== NETWORK ||
    typeof data.contractAddress!=='string' || data.contractAddress.length<10)
    throw new Error('CORRUPT_OR_WRONG_NETWORK_ISSUER_MANIFEST');
  return data;
}
async function loadEngine() {
  try { return await import('./issuer-engine.mjs'); }
  catch (e) {
    if (e?.code==='ERR_MODULE_NOT_FOUND') throw new Error('SDK_PACKAGE_MISSING: run coxy-issuer.sh setup (Node must use installed Midnight.js 6 packages)');
    throw e;
  }
}

async function withUnlockedWallet(fn,{needsProviders=false}={}) {
  const {seed,password,address}=await openIssuerVault();
  let ctx;
  try {
    const E=await loadEngine();
    E.artifactsReady();
    console.log('\n  Public Preview issuer address:',address);
    ctx=await E.openConnectedWallet(seed,address);
    const state=await E.syncWallet(ctx);
    let providers;
    if (needsProviders) {
      const p=await privateStatePass(password);
      providers=E.createIssuerProviders(ctx,p);
    }
    return await fn({ctx,E,state,providers,issuerPrivateState:witnessState(seed)});
  } finally {
    if (ctx) {
      try { const E=await loadEngine(); await E.closeWallet(ctx); }
      catch (e) { console.error('Warning: wallet cleanup/checkpoint needs attention:', e.message); }
    }
    seed.fill(0);
  }
}

async function doctor() {
  failIfUnexpected(args,['--offline']);
  const offline=args.includes('--offline');
  console.log('Coxy Midnight Issuer Setup v2.0 | Preview (read-only doctor)');
  console.log('Node:',process.versions.node);
  let ok=true;
  const need=(name,condition)=>{ console.log(`${condition?'PASS':'FAIL'}: ${name}`);if(!condition)ok=false; };
  need('Node 22.12+',Number(process.versions.node.split('.')[0])>=23 ||
    (Number(process.versions.node.split('.')[0])===22 && Number(process.versions.node.split('.')[1])>=12));
  need('Encrypted vault exists',existsSync(join(VAULT,'wallet.enc.json')));
  const infoPath=join(APP,'managed/coxy-test/compiler/contract-info.json');
  const valid=existsSync(infoPath)&&readJSON(infoPath)['runtime-version']==='0.22.0';
  need('Ledger-9 Compact runtime 0.22.0 artifacts',valid);
  need('mintToIssuer proving key',existsSync(join(APP,'managed/coxy-test/keys/mintToIssuer.prover')));
  need('mintToIssuer verifier key',existsSync(join(APP,'managed/coxy-test/keys/mintToIssuer.verifier')));
  need('Compiled contract manifest',existsSync(join(APP,'managed/coxy-test/compiler/contract-manifest.json')));
  for (const p of ['@midnightntwrk/wallet-sdk','@midnightntwrk/midnight-js','@midnightntwrk/compact-js','@midnight-ntwrk/compact-runtime']) {
    try { await import(p); need(`SDK import ${p}`,true); }
    catch { need(`SDK import ${p}`,false); }
  }
  if (!offline) {
    for (const [title,url,options] of [
      ['Preview indexer','https://indexer.preview.midnight.network/api/v4/graphql',{method:'POST',headers:{'content-type':'application/json'},body:'{"query":"{ block { height } }"}'}],
      ['Local proof server','http://127.0.0.1:6300/health',{}]
    ]) {
      try { const res=await fetch(url,{...options,signal:AbortSignal.timeout(9000)}); need(`${title} reachable`,res.ok); }
      catch { need(`${title} reachable`,false); }
    }
  }
  console.log('NOTE: Doctor does not unlock, deploy or prove that minting works on-chain.');
  if (!ok) process.exitCode=1;
}
async function status() {
  console.log('Network: Preview');
  console.log('Token:',`${TEST_TOKEN.name} (${TEST_TOKEN.symbol})`, '| raw units, 0 display decimals');
  if (!existsSync(DEPLOYMENT)) {
    console.log('Contract deployment: NOT RECORDED');
    return;
  }
  const d=publicDeployment();
  console.log('Recorded contract:',d.contractAddress);
  console.log('Deployment verification:',d.status);
  console.log('Token color:',d.tokenColor || 'NOT VERIFIED');
  console.log('Issuance: only explicitly confirmed mint calls count; refer to local journal for attempts.');
  console.log('Live recipient balance: NOT VERIFIED by this public status command.');
}
function printFundingGuide() {
  const path=join(VAULT,'wallet.enc.json');
  if (!existsSync(path)) {
    console.log('  No issuer wallet yet. Run: bash coxy-issuer.sh wallet-init');
    return;
  }
  // The encrypted vault contains a public address, which needs no password to read.
  try {
    const saved=readJSON(path);
    if (saved.network==='preview' && /^mn_addr_preview1[a-z0-9]+$/.test(saved.address))
      console.log('  Public UNshielded issuer address:',saved.address);
    else console.log('  Public address invalid or wrong network; review wallet setup.');
  } catch { console.log('  Could not read public address from encrypted wallet.'); }
}
async function sync() {
  failIfUnexpected(args,[]);
  printFundingGuide();
  await withUnlockedWallet(async ({ctx,state})=>{
    console.log('Public issuer address:',ctx.address);
    console.log('NIGHT must be registered for DUST before deploy; funding instructions are in Stage H.');
    console.log('Current wallet sync status:',state.isSynced ? 'SYNCED' : 'CHECK_STATE');
  });
}
async function registerDust() {
  failIfUnexpected(args,['--execute']);
  needBroadcastApproval(args,'register-dust','May submit a real Preview registration transaction and consume DUST.');
  // A previous in-flight registration may have reached the chain before an RPC
  // disconnect. Do NOT submit again until the transaction has been reconciled.
  const previous = lastOperation('register-dust');
  if (previous && ['ACTION_STARTED','SUBMITTED_NOT_YET_VERIFIED','TRANSACTION_RETURNED'].includes(previous.status)) {
    throw new Error('REGISTRATION_OUTCOME_UNKNOWN: run registration-status (read-only) and verify the Preview transaction before retrying');
  }
  await withLock(LOCK,async()=>withUnlockedWallet(async ({ctx,state,E})=>{
    // Only native NIGHT UTXOs can back DUST registration. Other assets may appear
    // in the same unshielded wallet and MUST NOT be sent to this API.
    const { unshieldedToken } = await import('@midnight-ntwrk/midnight-js-protocol/v9');
    const nativeNight = unshieldedToken().raw;
    const unregistered=state.unshielded.availableCoins.filter(c=>
      c?.utxo?.type === nativeNight && c.meta?.registeredForDustGeneration !== true);
    if(!unregistered.length) {console.log('No unregistered NIGHT UTXOs were found.');return;}
    const est=await ctx.wallet.estimateRegistration(unregistered);
    console.log('NIGHT UTXOs requiring registration:',unregistered.length);
    console.log('Estimated registration fee (SPECK):',String(est.fee));
    await confirmExactly('REGISTER PREVIEW DUST');
    // Do not mark a potentially submitted action before the fee-wait and recipe
    // preparation: those are local and may timeout without a transaction.
    // The registration itself is a Preview transaction; any interruption requires
    // checking its chain inclusion before retrying with the same UTXOs.
    await ctx.wallet.waitForGeneratedDust(unregistered,est.fee);
    // Ledger 9 SDK: receiver must be a decoded DUST address, NOT an unshielded address.
    const { DustAddress, MidnightBech32m }=await import('@midnightntwrk/wallet-sdk');
    const encoded=String(DustAddress.encodePublicKey(NETWORK,state.dust.publicKey));
    const receiver=MidnightBech32m.parse(encoded).decode(DustAddress,NETWORK);
    const sign=(payload)=>ctx.keystore.signDataAsync(payload);
    const recipe=await ctx.wallet.registerNightUtxosForDustGeneration(
      unregistered,ctx.keystore.getPublicKey(),sign,receiver);
    const finalized=await ctx.wallet.finalizeRecipe(recipe);
    // From this point submission may have happened even if the RPC disconnects.
    journal(EVENTS,{operation:'register-dust',status:'ACTION_STARTED',count:unregistered.length});
    const txId=await ctx.wallet.submitTransaction(finalized);
    journal(EVENTS,{operation:'register-dust',status:'SUBMITTED_NOT_YET_VERIFIED',transactionId:String(txId)});
    console.log('Registration submitted:',String(txId));
    console.log('Check sync again to confirm registration and DUST availability.');
  }));
}
async function deploy() {
  failIfUnexpected(args,['--execute']);
  needBroadcastApproval(args,'deploy','Creates a real contract on Midnight Preview; needs funded issuer and DUST.');
  if (existsSync(DEPLOYMENT)) throw new Error('DEPLOYMENT_ALREADY_RECORDED: refusing double-deploy');
  noUnresolvedSubmission('deploy');
  await withLock(LOCK,async()=>withUnlockedWallet(async ({ctx,E,providers,issuerPrivateState,state})=>{
    if(BigInt(state.dust.balance(new Date()))<=0n) throw new Error('DUST_NOT_AVAILABLE: fund Preview NIGHT and register for DUST first');
    E.artifactsReady();
    const already=existsSync(DEPLOYMENT);
    if(already) throw new Error('DEPLOYMENT_ALREADY_RECORDED');
    await confirmExactly('DEPLOY COXY PREVIEW');
    journal(EVENTS,{operation:'deploy',status:'ACTION_STARTED'});
    const {deployContract}=await import('@midnightntwrk/midnight-js/contracts');
    const deployed=await deployContract(providers,{
      compiledContract:E.compiledIssuer(),
      privateStateId:PRIVATE_STATE_ID,
      initialPrivateState:issuerPrivateState,
      args:[]
    });
    const address=deployed?.deployTxData?.public?.contractAddress;
    if(typeof address!=='string' || !address) throw new Error('DEPLOYMENT_RESULT_MISSING_CONTRACT_ADDRESS: inspect chain before re-deploying');
    let verified=false, color=null;
    try { await E.issuerLedger(providers,address); verified=true; } catch(e) {console.error('Chain confirmation pending:',e.message);}
    try { color=E.deriveColor(address); } catch(e) { console.error('Token color not verified:',e.message); }
    const manifest={schema:'coxy-midnight-issuer-deploy-v2',network:NETWORK,
      token:{...TEST_TOKEN},contractAddress:address,tokenColor:color,
      status:verified?'CONTRACT_STATE_READ_CONFIRMED':'SUBMITTED_NOT_YET_CONFIRMED',
      verificationMethod:verified?'Preview indexer contract-state read':'not verified',
      recordedAt:new Date().toISOString()};
    safeAtomicJSON(DEPLOYMENT,manifest,{exclusive:true});
    journal(EVENTS,{operation:'deploy',status:manifest.status,contractAddress:address});
    console.log('Contract:',address,'\nStatus:',manifest.status);
    if(color) console.log('Verified shielded token color:',color);
    console.log('Back up encrypted contract private-state and maintenance signing-key store NOW.');
  },{needsProviders:true}));
}
async function mint() {
  const amountText=args[0];
  failIfUnexpected(args.slice(1),['--execute']);
  const amount=parseAmount(amountText);
  needBroadcastApproval(args,'mint',`Authorized test mint: ${amount} raw CMT units (max 1000 per call; NO global supply cap).`);
  const d=publicDeployment();
  await withLock(LOCK,async()=>withUnlockedWallet(async ({ctx,E,providers,state,issuerPrivateState})=>{
    if(BigInt(state.dust.balance(new Date()))<=0n) throw new Error('DUST_NOT_AVAILABLE: register NIGHT and wait for generated DUST first');
    const before=await E.issuerLedger(providers,d.contractAddress);
    const previous=BigInt(before.decoded.lastNonceIndex);
    const next=previous+1n;
    if(next >= (1n<<128n)) throw new Error('MINT_NONCE_INDEX_EXHAUSTED');
    parseIndex(next.toString());
    console.log(`On-chain lastNonceIndex: ${previous}; proposed next: ${next}`);
    await confirmExactly(`MINT ${amount}`);
    journal(EVENTS,{operation:'mint',status:'ACTION_STARTED',contractAddress:d.contractAddress,amount:amount.toString(),nonceIndex:next.toString()});
    // Find the actual on-chain contract and invoke its generated circuit function.
    // This is the documented Midnight.js contract API; no synthetic receipts.
    const {findDeployedContract}=await import('@midnightntwrk/midnight-js/contracts');
    const found=await findDeployedContract(providers,{
      compiledContract:E.compiledIssuer(), contractAddress:d.contractAddress,
      privateStateId:PRIVATE_STATE_ID,initialPrivateState:issuerPrivateState
    });
    if(typeof found?.callTx?.mintToIssuer!=='function') throw new Error('MINT_CIRCUIT_NOT_AVAILABLE_ON_DEPLOYED_CONTRACT');
    const result=await found.callTx.mintToIssuer(amount,next);
    const receipt=result?.public || result?.callTxData?.public || {};
    journal(EVENTS,{operation:'mint',status:'TRANSACTION_RETURNED',amount:amount.toString(),nonceIndex:next.toString(),blockHeight:String(receipt.blockHeight??'unknown')});
    // Ledger proof, not just SDK success. A swallowed or pending tx is not a mint.
    const after=await E.issuerLedger(providers,d.contractAddress);
    if(BigInt(after.decoded.lastNonceIndex)!==next) throw new Error('MINT_NOT_IN_LEDGER_YET: do not automatically retry; inspect chain and nonce index');
    journal(EVENTS,{operation:'mint',status:'ONCHAIN_NONCE_CONFIRMED',nonceIndex:next.toString(),amount:amount.toString()});
    console.log(`PASS: on-chain mint nonce advanced to ${next}.`);
    console.log('Issuer must separately confirm the shielded coin in its synced SDK wallet before transfer.');
    console.log('Token color:',d.tokenColor||'not yet verified; do not invent one');
  },{needsProviders:true}));
}
async function transfer() {
  if(args.length!==3 || args[2]!=='--execute') throw new Error('USAGE: transfer mn_shield-addr_preview1... AMOUNT --execute');
  const recipient=validateShieldedAddress(args[0]);
  const amount=parseAmount(args[1],(1n<<64n)-1n);
  needBroadcastApproval(args,'transfer',`Recipient: ${recipient}\nAmount: ${amount} raw CMT units; no automatic balance disclosure.`);
  const d=publicDeployment();
  noUnresolvedSubmission('transfer');
  const color=tokenColor(d.tokenColor);
  await withLock(LOCK,async()=>withUnlockedWallet(async ({ctx,E,state})=>{
    if(BigInt(state.dust.balance(new Date()))<=0n) throw new Error('DUST_NOT_AVAILABLE: register NIGHT before transferring');
    // Address is validated cryptographically by the SDK after prefix check.
    const {MidnightBech32m,ShieldedAddress}=await import('@midnightntwrk/wallet-sdk');
    const decoded=MidnightBech32m.parse(recipient).decode(ShieldedAddress,NETWORK);
    const owned=(state.shielded?.availableCoins||[]).filter(e=>{
      const raw=e?.coin?.type?.raw || e?.coin?.type;
      return typeof raw==='string' && raw.replace(/^0x/,'').toLowerCase()===color;
    });
    if(!owned.length) throw new Error('ISSUER_SHIELDED_CMT_NOT_DETECTED: cannot fund an empty wallet');
    console.log('Spendable CMT coin(s) detected:',owned.length);
    await confirmExactly(`TRANSFER ${amount}`);
    journal(EVENTS,{operation:'transfer',status:'ACTION_STARTED',recipient,amount:amount.toString(),color});
    const recipe=await ctx.wallet.transferTransaction(
      [{type:'shielded',outputs:[{type:color,amount,receiverAddress:decoded}]}],
      {ttl:new Date(Date.now()+30*60*1000)}
    );
    const finalized=await ctx.wallet.finalizeRecipe(recipe);
    const id=await ctx.wallet.submitTransaction(finalized);
    journal(EVENTS,{operation:'transfer',status:'SUBMITTED_NOT_RECIPIENT_CONFIRMED',txId:String(id),recipient,amount:amount.toString(),color});
    console.log('Transaction submitted:',String(id));
    console.log('NOT COMPLETE: independently check recipient Coxy Wallet SDK balance and token color.');
  }));
}
async function selftest() {
  failIfUnexpected(args,[]);
  const mod=await import('node:assert/strict');const a=mod.default;
  a.equal(parseAmount('1000'),1000n);
  a.throws(()=>parseAmount('1001'));
  a.throws(()=>parseAmount('0'));
  a.equal(parseIndex('1'),1n);
  a.throws(()=>parseIndex('0'));
  a.throws(()=>validateShieldedAddress('mn_addr_preview1wrong'));
  a.equal(tokenColor('A'.repeat(64)),'a'.repeat(64));
  console.log('PASS: issuer validators and Preview-only guards');
  console.log('PASS: no live transactions attempted by selftest');
}
async function run() {
  switch(cmd) {
    case 'doctor':return doctor();
    case 'status':failIfUnexpected(args);return status();
    case 'sync':return sync();
    case 'register-dust':return registerDust();
    case 'deploy':return deploy();
    case 'mint':return mint();
    case 'transfer':return transfer();
    case 'selftest':return selftest();
    default:throw new Error('UNKNOWN_COMMAND: use ./coxy-issuer.sh --help');
  }
}
run().catch(e=>{
  // Keep logs public-only: report stable message, do not stringify unknown SDK objects.
  console.error('FAILED:',e?.message || 'unexpected error');
  console.error('No success is recorded without an accepted SDK response and independent checks.');
  if (e?.code === 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED') process.exitCode=21;
  else if (e?.message === 'PROMPT_CANCELLED') process.exitCode=22;
  else process.exitCode=1;
});
