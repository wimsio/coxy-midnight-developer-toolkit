/** Public-only registration journal and live funding classification. */
import { existsSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

export const REGISTRATION_STATUSES = Object.freeze({
  READY:'DUST_READY', FUND:'FUND_NIGHT', REGISTER:'NIGHT_UNREGISTERED',
  UNKNOWN:'REGISTRATION_STATUS_UNKNOWN', ACCRUAL:'DUST_ACCRUAL_PENDING',
  RPC:'RPC_DISCONNECTED'
});
export function readRegistrationAttempt(vaultDir) {
  const file=join(vaultDir,'issuer-events.jsonl');
  if (!existsSync(file)) return null;
  if (lstatSync(file).isSymbolicLink()) throw new Error('REGISTRATION_JOURNAL_SYMLINK_FORBIDDEN');
  const raw=readFileSync(file,'utf8');
  if (raw.length>10_000_000) throw new Error('REGISTRATION_JOURNAL_TOO_LARGE');
  const lines=raw.split('\n');
  for (let i=lines.length-1;i>=0;i--) {
    if (!lines[i].trim()) continue;
    let entry;
    try {entry=JSON.parse(lines[i]);}
    catch {throw new Error('UNREADABLE_REGISTRATION_JOURNAL_REVIEW_BEFORE_RETRY');}
    if (entry.operation==='register-dust') {
      return {
        status: String(entry.status||'UNKNOWN'),
        transactionId: typeof entry.transactionId==='string' ? entry.transactionId : null,
        recordedAt: typeof entry.at==='string' ? entry.at : null
      };
    }
  }
  return null;
}
export function isRegistrationUnresolved(attempt) {
  return !!attempt && ['ACTION_STARTED','SUBMITTED_NOT_YET_VERIFIED', 'TRANSACTION_RETURNED'].includes(attempt.status);
}
export function classifyFunding(info,attempt=null) {
  if (info.rawDust>0n) return REGISTRATION_STATUSES.READY;
  if (isRegistrationUnresolved(attempt)) return REGISTRATION_STATUSES.UNKNOWN;
  if (info.rawNight===0n) return REGISTRATION_STATUSES.FUND;
  if (info.unregisteredNightUtxos>0) return REGISTRATION_STATUSES.REGISTER;
  return REGISTRATION_STATUSES.ACCRUAL;
}
export function syncConnectionIssue(error) {
  const description=String(error?.message || error || '');
  return /(WALLET_SYNC_(PENDING|UNVERIFIED|INCOMPLETE)|WebSocket is not connected|Abnormal Closure|(?:RPC|API)-WS|ECONNRESET|ETIMEDOUT|Connection refused|indexer.+unreachable|1006)/i.test(description);
}
export function showFundingGuidance(status, info, attempt, print=console.log) {
  print('');print('  --------------------------------------------------------');
  print(`  WALLET READINESS: ${status.replaceAll('_',' ')}`);
  print('  --------------------------------------------------------');
  if (status===REGISTRATION_STATUSES.READY) {
    print('  DUST is visible in this synchronized SDK snapshot.');
    print('  Stage I deployment can be offered with separate approval and fee checks.');
  } else if (status===REGISTRATION_STATUSES.FUND) {
    print('  No verified native tNIGHT. Use the Preview faucet in Stage H.');
  } else if (status===REGISTRATION_STATUSES.REGISTER) {
    print(`  ${info.unregisteredNightUtxos} native NIGHT UTXO(s) need DUST registration.`);
    print('  Stage H may offer a single explicitly approved registration.');
  } else if (status===REGISTRATION_STATUSES.UNKNOWN) {
    print('  Registration was started/submitted; outcome NOT confirmed.');
    print(`  Journal status: ${attempt?.status ?? 'unknown'}`);
    if (attempt?.transactionId) print(`  Public transaction ID: ${attempt.transactionId}`);
    print('  Check status READ-ONLY. Do not submit another registration yet.');
    print('  Command: bash ./coxy-issuer.sh registration-status');
  } else if (status===REGISTRATION_STATUSES.ACCRUAL) {
    print('  NIGHT UTXOs appear registered but DUST is not yet available.');
    print('  Wait for DUST accrual, then check the wallet again (read-only).');
  }
  print('  No transaction was submitted by this readiness check.');
}

/**
 * Optional read-only indexer verification. Never infer success from an HTTP 200,
 * a timeout, a missing receipt or a truthy SDK return object.
 */
export async function lookupRegistrationReceipt(transactionId, watchForTxData) {
  if (!/^[a-zA-Z0-9_-]{12,160}$/.test(String(transactionId||'')))
    return {status:'UNKNOWN',reason:'NO_VALID_PUBLIC_TRANSACTION_ID'};
  if (typeof watchForTxData!=='function') return {status:'UNKNOWN',reason:'INDEXER_TRANSACTION_LOOKUP_UNAVAILABLE'};
  try {
    const data=await watchForTxData(transactionId,{maxWaitMs:7000});
    const result=String(data?.status??data?.transaction?.status??'');
    if (result==='SucceedEntirely' && Number.isFinite(Number(data?.blockHeight ?? data?.block?.height))) {
      return {status:'CONFIRMED',blockHeight:String(data.blockHeight??data.block.height)};
    }
    if (['FailEntirely','FailFallible'].includes(result)) return {status:'FAILED',reason:result};
    return {status:'UNKNOWN',reason:`INDEXER_STATUS_${result||'NOT_AVAILABLE'}`};
  } catch {return {status:'UNKNOWN',reason:'INDEXER_UNAVAILABLE_OR_TX_NOT_FOUND'};}
}
