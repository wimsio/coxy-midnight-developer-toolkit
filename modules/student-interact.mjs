#!/usr/bin/env node
/**
 * Coxy Midnight v2.2.2: read public state or make one independently verified
 * storeMessage call against an EXISTING deployed Preview classroom contract.
 * No wallet secrets, passwords or private state are placed in CLI args/logs.
 * Read/status/history never open the wallet or submit transactions.
 */
import { existsSync, readFileSync, readdirSync, mkdirSync, openSync, closeSync, writeFileSync, unlinkSync, lstatSync, fsyncSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import * as readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { openIssuerVault, privateStatePass } from './issuer-vault.mjs';
import { confirmPublicAction } from './confirm-action.mjs';
import { safeAtomicJSON, withLock } from './issuer-spec.mjs';
import {
  loadDeploymentRecord, validatePublicMessage, publicMessage, renderLedgerState,
  textSha256, extractTransaction, assessInteraction, waitForMatchingState,
  PREVIEW_INDEXER, PREVIEW_INDEXER_WS
} from './student-interaction-core.mjs';

const app = process.env.COXY_ISSUER_APP_DIR || process.cwd();
const vault = process.env.COXY_ISSUER_VAULT_DIR || join(process.env.HOME, '.local/share/coxy-midnight-issuer/preview');
const command = process.argv[2];
const name = process.argv[3];
const flags = process.argv.slice(4);
const pendingFile = name && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ? join(vault, `${name}.storeMessage.pending`) : null;
const historyDir = name && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ? join(app, 'student-interactions', name) : null;

function text(error) {
  // Never print SDK object dumps, seed material, password values, or stack traces.
  const code = String(error?.message || 'INTERACTION_FAILED');
  return code.replace(/[\r\n\x1b\x00-\x1f]/g, ' ').slice(0, 270);
}
function heading(title) {
  console.log('\n  ------------------------------------------------------------');
  console.log(`  COXY MIDNIGHT | ${title}`);
  console.log('  ------------------------------------------------------------');
}
function ensureNoSymlink(file) {
  if (existsSync(file) && lstatSync(file).isSymbolicLink())
    throw new Error('PENDING_GUARD_SYMLINK_FORBIDDEN');
}
function readPending() {
  ensureNoSymlink(pendingFile);
  if (!existsSync(pendingFile)) return null;
  const bytes = readFileSync(pendingFile);
  if (bytes.length > 16_000) throw new Error('PENDING_GUARD_UNREADABLE');
  const entry = JSON.parse(bytes.toString('utf8'));
  if (entry?.schema !== 'coxy-preview-student-call-pending-v1' || entry.name !== name)
    throw new Error('PENDING_GUARD_NOT_RECOGNIZED');
  return entry;
}
function recentReceipts() {
  if (!historyDir || !existsSync(historyDir)) return [];
  const dir = lstatSync(historyDir);
  if (!dir.isDirectory() || dir.isSymbolicLink()) throw new Error('INTERACTION_HISTORY_DIRECTORY_UNSAFE');
  const found = [];
  for (const entry of readdirSync(historyDir).filter(f => /^tx-[0-9TZ-]+-[0-9a-f]{12}\.json$/.test(f)).sort().reverse().slice(0, 20)) {
    const file = join(historyDir, entry);
    if (lstatSync(file).isSymbolicLink() || !lstatSync(file).isFile()) continue;
    const raw = readFileSync(file);
    if (raw.length > 20_000) continue;
    try {
      const result = JSON.parse(raw.toString('utf8'));
      if (result.schema === 'coxy-preview-student-interaction-v1' && result.name === name) found.push(result);
    } catch { /* malformed metadata is never treated as verified */ }
  }
  return found;
}
async function indexerAndLedger(record) {
  // The student can inspect PUBLIC state without unlocking a wallet.
  const [{ indexerPublicDataProvider }, { ContractState }] = await Promise.all([
    import('@midnightntwrk/midnight-js-indexer-public-data-provider'),
    import('@midnight-ntwrk/compact-runtime')
  ]);
  const provider = indexerPublicDataProvider({queryURL: PREVIEW_INDEXER, subscriptionURL: PREVIEW_INDEXER_WS});
  const generated = await import(pathToFileURL(join(record.build, 'contract/index.js')).href);
  if (typeof generated.ledger !== 'function') throw new Error('COMPILED_LEDGER_DECODER_MISSING');
  const readLedger = async () => {
    const result = await provider.queryContractState(record.contractAddress);
    if (!result) throw new Error('DEPLOYED_CONTRACT_NOT_FOUND_ON_PREVIEW');
    const state = result.contractState?.deserialize({v9: ContractState});
    if (!state?.data) throw new Error('LEDGER9_PUBLIC_STATE_NOT_DECODABLE');
    return generated.ledger(state.data);
  };
  return {provider, generated, readLedger};
}
function showState(record, state) {
  heading('PREVIEW PUBLIC CONTRACT STATE (READ ONLY)');
  console.log(`  Contract : ${record.name}`);
  console.log(`  Template : ${record.template}`);
  console.log(`  Network  : Midnight Preview`);
  console.log(`  Address  : ${record.contractAddress}`);
  console.log('  Public ledger data:');
  for (const line of renderLedgerState(state).split('\n')) console.log(`    ${line}`);
  console.log('  NO transaction submitted. NO wallet password required.');
}
async function watchTransaction(provider, txId, timeout=12000) {
  if (!txId || typeof provider.watchForTxData !== 'function')
    return {status:'UNKNOWN',blockHeight:null};
  try {
    const watch = await provider.watchForTxData(txId, {maxWaitMs:timeout});
    const status = String(watch?.status ?? watch?.transaction?.status ?? 'UNKNOWN');
    const rawHeight = watch?.blockHeight ?? watch?.block?.height;
    const blockHeight = Number.isSafeInteger(Number(rawHeight)) && Number(rawHeight) > 0 ? Number(rawHeight) : null;
    return {status,blockHeight};
  } catch {
    return {status:'UNKNOWN',blockHeight:null};
  }
}
async function readState(record) {
  const {readLedger} = await indexerAndLedger(record);
  const state = await readLedger();
  showState(record,state);
}
async function showStatus(record) {
  heading('POST-DEPLOYMENT TRANSACTION STATUS (READ ONLY)');
  console.log('  Contract:',record.name);
  console.log('  Address :',record.contractAddress);
  const guard = readPending();
  const receipts = recentReceipts();
  if (guard) {
    console.log('  WARNING: Previous storeMessage attempt is unresolved.');
    console.log('  Local journal state:',guard.status);
    if (guard.txId) console.log('  Transaction ID:',guard.txId);
    const {provider,readLedger} = await indexerAndLedger(record);
    const chain = await readLedger();
    const observed = publicMessage(chain);
    const matches = observed !== null && textSha256(observed) === guard.expectedMessageSha256;
    console.log('  Latest public state matches intended message:', matches ? 'YES' : 'NO');
    const check = await watchTransaction(provider,guard.txId,7000);
    console.log('  Independent indexer transaction status:',check.status);
    if (check.blockHeight) console.log('  Confirmed block:',check.blockHeight);
    console.log('  This is READ ONLY. The pending guard is preserved.');
    console.log('  A current matching state ALONE does not prove the intended transaction was confirmed.');
    console.log('  Inspect the public transaction and receipt before any manual reconciliation.');
    process.exitCode=23;
  } else {
    console.log('  No unresolved local storeMessage submission.');
    if (receipts.length) {
      const item = receipts[0];
      console.log('  Last verified transaction:',item.txId);
      console.log('  Last verified block:',item.blockHeight);
      console.log('  Verified at:',item.verifiedAt);
    } else console.log('  No locally verified interaction receipt yet.');
  }
  console.log('  No transaction was submitted by this command.');
}
async function history(record) {
  heading('VERIFIED INTERACTION RECEIPTS (READ ONLY)');
  console.log('  Contract:',record.name);
  const items = recentReceipts();
  if (!items.length) console.log('  No verified interaction receipts.');
  for (const receipt of items) {
    console.log(`  ${receipt.verifiedAt} | block ${receipt.blockHeight} | tx ${receipt.txId}`);
  }
  console.log('  Only independently verified receipts are listed.');
}
async function askVisibleMessage() {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('LOCAL_INTERACTIVE_TERMINAL_REQUIRED');
  console.log('\n  PUBLIC MESSAGE: This text will be readable on-chain by everyone.');
  console.log('  Never type passwords, recovery phrases, keys or personal information.');
  console.log('  Maximum 240 UTF-8 bytes. 0 cancels.');
  const rl = readline.createInterface({input:stdin,output:stdout,terminal:true});
  try {
    const answer = await rl.question('  New Hello World message [0=Cancel]: ');
    return validatePublicMessage(answer);
  } finally {rl.close();}
}
function pendingRecord(record, before, expected) {
  return {schema:'coxy-preview-student-call-pending-v1',network:'preview',name:record.name,
    template:'hello', contractAddress:record.contractAddress,operation:'storeMessage',
    status:'SUBMISSION_POSSIBLE',expectedMessageSha256:textSha256(expected),
    beforeMessageSha256:textSha256(before ?? ''),createdAt:new Date().toISOString()};
}
function createPending(data) {
  mkdirSync(vault,{recursive:true,mode:0o700});
  ensureNoSymlink(pendingFile);
  const fd = openSync(pendingFile,'wx',0o600);
  try {
    writeFileSync(fd,JSON.stringify(data,null,2)+'\n');
    fsyncSync(fd); // Flush the duplicate-submission guard BEFORE any chain call.
  } finally {closeSync(fd);}
}
function storeVerifiedReceipt(record,{txId,blockHeight,beforeHash,afterHash}) {
  const receipt={schema:'coxy-preview-student-interaction-v1',name:record.name,
    network:'preview',template:'hello',operation:'storeMessage',
    contractAddress:record.contractAddress,sourceSha256:record.sourceSha256,
    txId,blockHeight,beforeMessageSha256:beforeHash,afterMessageSha256:afterHash,
    status:'PUBLIC_MESSAGE_CHANGE_VERIFIED',
    verification:'independent indexer transaction receipt + decoded public state',
    verifiedAt:new Date().toISOString()};
  mkdirSync(historyDir,{recursive:true,mode:0o700});
  const receiptPath=join(historyDir, `tx-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomBytes(6).toString('hex')}.json`);
  safeAtomicJSON(receiptPath,receipt,{exclusive:true});
  unlinkSync(pendingFile);
  return receiptPath;
}

// Reconciliation is *not* a new contract call; it only confirms the previously
// recorded public tx and its resulting ledger state before unlocking the guard.
async function reconcile(record) {
  heading('RECONCILE PREVIOUS STOREMESSAGE CALL (NO TRANSACTION)');
  const guard=readPending();
  if (!guard) {
    console.log('  No unresolved interaction is recorded. No changes made.');
    return;
  }
  if (guard.contractAddress !== record.contractAddress || guard.template !== 'hello' ||
      !/^[a-f0-9]{64}$/.test(guard.expectedMessageSha256||'') ||
      !/^[a-f0-9]{64}$/.test(guard.beforeMessageSha256||''))
    throw new Error('PENDING_GUARD_DOES_NOT_MATCH_DEPLOYMENT');
  if (!guard.txId) throw new Error('SUBMISSION_OUTCOME_UNKNOWN_NO_TRANSACTION_ID: inspect chain manually; guard preserved');
  const {provider,readLedger}=await indexerAndLedger(record);
  const independent=await watchTransaction(provider,guard.txId,12000);
  const state=await readLedger();
  const observed=publicMessage(state);
  const changed=observed !== null && textSha256(observed) === guard.expectedMessageSha256 &&
    guard.expectedMessageSha256 !== guard.beforeMessageSha256;
  if (!changed || independent.status !== 'SucceedEntirely' || !independent.blockHeight) {
    console.log('  Transaction status:',independent.status);
    console.log('  Public state matches intended message:',changed?'YES':'NO');
    console.log('  NOT VERIFIED. No guard was removed and no new transaction was submitted.');
    process.exitCode=23;
    return;
  }
  const receiptPath=storeVerifiedReceipt(record,{txId:guard.txId,blockHeight:independent.blockHeight,
    beforeHash:guard.beforeMessageSha256,afterHash:guard.expectedMessageSha256});
  console.log('  PASS: Previous transaction independently confirmed on chain.');
  console.log('  Block:', independent.blockHeight);
  console.log('  Receipt:',receiptPath);
  console.log('  Old guard cleared; NO new transaction was submitted.');
}

async function callStoreMessage(record) {
  if (record.template !== 'hello') throw new Error('V222_ONLY_HELLO_STOREMESSAGE_SUPPORTED: other templates have read-only inspection');
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('LOCAL_INTERACTIVE_TERMINAL_REQUIRED');
  if (readPending()) throw new Error('PRIOR_STOREMESSAGE_SUBMISSION_UNRESOLVED: use interaction-status; do not submit twice');
  const {readLedger} = await indexerAndLedger(record);
  const current = await readLedger();
  const before = publicMessage(current);
  if (!current || typeof current !== 'object' || !Object.hasOwn(current,'message'))
    throw new Error('HELLO_PUBLIC_MESSAGE_FIELD_MISSING: contract interface mismatch');
  showState(record,current);
  const message = await askVisibleMessage();
  if (message === before) throw new Error('MESSAGE_IS_ALREADY_CURRENT_PUBLIC_STATE: choose a different message');
  console.log('\n  The new message will replace the current PUBLIC Hello World message.');
  console.log('  There is no authorization in this classroom template: others can overwrite it.');
  console.log('  We will verify the on-chain transaction and the resulting public state.');
  let ctx, seed;
  try {
    const user = await openIssuerVault();
    seed = user.seed;
    const engine = await import('./issuer-engine.mjs');
    ctx = await engine.openConnectedWallet(seed,user.address);
    const synced = await engine.syncWallet(ctx,{brief:true});
    if (BigInt(synced.dust.balance(new Date())) <= 0n) throw new Error('DUST_NOT_AVAILABLE: check wallet-ready before calling contract');
    const privatePassword = await privateStatePass(user.password);
    const providers = engine.createIssuerProviders(ctx,privatePassword,record.build);
    const generated = await import(pathToFileURL(join(record.build,'contract/index.js')).href);
    if (typeof generated?.Contract !== 'function') throw new Error('COMPILED_CONTRACT_CLASS_MISSING');
    const [{CompiledContract},{findDeployedContract}] = await Promise.all([
      import('@midnightntwrk/compact-js'),import('@midnightntwrk/midnight-js/contracts')
    ]);
    const compiled = CompiledContract.make(`CoxyStudent_${record.name}`,generated.Contract).pipe(
      CompiledContract.withVacantWitnesses,CompiledContract.withCompiledFileAssets(record.build)
    );
    // Reconnect using the EXACT compiled artifacts and deployed verifier keys.
    // DO NOT pass initialPrivateState: witness-free hello has none and doing so
    // could overwrite previously stored contract private state.
    const deployed = await findDeployedContract(providers, {
      compiledContract:compiled, contractAddress:record.contractAddress
    });
    if (typeof deployed?.callTx?.storeMessage !== 'function')
      throw new Error('DEPLOYED_CONTRACT_STOREMESSAGE_NOT_AVAILABLE');
    // Avoid approving a call if state changed while the wallet was syncing.
    const freshLedger = await readLedger();
    if (!freshLedger || typeof freshLedger !== 'object' || !Object.hasOwn(freshLedger,'message'))
      throw new Error('PUBLIC_MESSAGE_FIELD_MISSING');
    const fresh = publicMessage(freshLedger);
    if (fresh === message) throw new Error('MESSAGE_ALREADY_ON_CHAIN: no call needed');
    if (fresh !== before) throw new Error('CONTRACT_STATE_CHANGED_WHILE_PREPARING: inspect current state and review before retry');
    const approved = await confirmPublicAction(`CALL storeMessage ON ${record.name}`,
      `MIDNIGHT PREVIEW; PUBLIC message SHA-256 ${textSha256(message)}; DUST fees apply.`);
    if (!approved) {console.log('  CANCELLED: No transaction was submitted.'); return;}
    const recordGuard = pendingRecord(record,before,message);
    // Durable local guard written before any possible submission. An RPC timeout
    // cannot authorize an automatic second call; status inspection is read-only.
    await withLock(join(vault, `${record.name}.interaction.running`), async () => {
      if (readPending()) throw new Error('PRIOR_INTERACTION_UNRESOLVED');
      createPending(recordGuard);
      console.log('\n  Submitting storeMessage; if a connection fails, do NOT repeat this call.');
      const returned = await deployed.callTx.storeMessage(message);
      const transaction = extractTransaction(returned);
      const pending = {...recordGuard,status:'SDK_CALL_RETURNED_NOT_VERIFIED',
        txId:transaction.txId, sdkBlockHeight:transaction.blockHeight};
      safeAtomicJSON(pendingFile,pending);
      console.log('  SDK transaction ID:',transaction.txId || 'NOT RETURNED (verification required)');
      const indexer = await watchTransaction(providers.publicDataProvider,transaction.txId,12000);
      const after = await waitForMatchingState(async () => publicMessage(await readLedger()), message,
        {attempts:10,pauseMs:2000});
      const assessed = assessInteraction({beforeMessage:before,afterMessage:after.observed,
        expectedMessage:message,
        transaction:{txId:transaction.txId,blockHeight:indexer.blockHeight},
        observedStatus:indexer.status});
      if (!assessed.verified) {
        safeAtomicJSON(pendingFile,{...pending,status:assessed.status,
          indexerStatus:indexer.status, indexerBlockHeight:indexer.blockHeight,
          stateMatchesExpected:after.matched});
        console.error('  PENDING:',assessed.status);
        console.error('  Existing transaction status must be reconciled; do NOT repeat storeMessage.');
        process.exitCode=23;
        return;
      }
      const receiptPath=storeVerifiedReceipt(record,{txId:transaction.txId,blockHeight:indexer.blockHeight,
        beforeHash:textSha256(before),afterHash:textSha256(message)});
      heading('STOREMESSAGE ON-CHAIN VERIFICATION PASSED');
      console.log('  Contract:',record.name);
      console.log('  Transaction:',transaction.txId);
      console.log('  Block:',indexer.blockHeight);
      console.log('  Public message changed and independently read back.');
      console.log('  Verified receipt:',receiptPath);
    });
  } finally {
    if (ctx) {
      try { const engine=await import('./issuer-engine.mjs'); await engine.closeWallet(ctx); }
      catch { console.warn('  Wallet shutdown/checkpoint warning; inspect wallet-ready before next action.'); }
    }
    if (seed) seed.fill(0);
  }
}
async function main() {
  if (!['state','status','history','call','reconcile'].includes(command) || flags.length || !name) {
    throw new Error('USAGE: student-interact.mjs state|status|history|call|reconcile CONTRACT_NAME');
  }
  const record=loadDeploymentRecord(resolve(app),name);
  if (command==='state') return readState(record);
  if (command==='status') return showStatus(record);
  if (command==='history') return history(record);
  if (command==='reconcile') return reconcile(record);
  return callStoreMessage(record);
}
main().catch(error => {
  const cancelled = error?.message === 'MESSAGE_CANCELLED_OR_EMPTY' || error?.message === 'PROMPT_CANCELLED';
  console.error(cancelled ? '  CANCELLED: No transaction authorized.' : `\n  INTERACTION NOT VERIFIED: ${text(error)}`);
  if (pendingFile && existsSync(pendingFile))
    console.error('  Previous submission may exist. Check interaction-status BEFORE any further call.');
  else console.error('  No local call guard was created by this attempt.');
  if (error?.code === 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED') process.exitCode=21;
  else if (cancelled) process.exitCode=22;
  else process.exitCode=1;
});
