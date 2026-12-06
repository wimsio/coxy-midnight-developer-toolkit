#!/usr/bin/env node
/** Read-only Preview funding readiness. Distinguishes pending on-chain registration. */
import { join } from 'node:path';
import { openIssuerVault } from './issuer-vault.mjs';
import { inspectFundingState, printFundingStatus } from './funding-display.mjs';
import { readRegistrationAttempt, classifyFunding, showFundingGuidance, syncConnectionIssue,
  REGISTRATION_STATUSES } from './registration-state.mjs';

const VAULT = process.env.COXY_ISSUER_VAULT_DIR || join(process.env.HOME, '.local/share/coxy-midnight-issuer/preview');
let ctx, seed, sdk, address;
try {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('LOCAL_INTERACTIVE_TERMINAL_REQUIRED');
  sdk = await import('./issuer-engine.mjs');
  const user = await openIssuerVault();
  seed = user.seed;
  address = user.address;
  ctx = await sdk.openConnectedWallet(seed, address);
  const state = await sdk.syncWallet(ctx, {brief:true});
  const { unshieldedToken } = await import('@midnight-ntwrk/midnight-js-protocol/v9');
  const info = inspectFundingState(state, unshieldedToken().raw);
  const attempt = readRegistrationAttempt(VAULT);
  const classification = classifyFunding(info,attempt);
  printFundingStatus(address, info);
  showFundingGuidance(classification,info,attempt);
  switch (classification) {
    case REGISTRATION_STATUSES.READY: process.exitCode=0;break;
    case REGISTRATION_STATUSES.REGISTER: process.exitCode=3;break;
    case REGISTRATION_STATUSES.UNKNOWN: process.exitCode=23;break;
    case REGISTRATION_STATUSES.ACCRUAL: process.exitCode=25;break;
    case REGISTRATION_STATUSES.FUND: process.exitCode=26;break;
    default: process.exitCode=2;
  }
} catch (error) {
  const exhausted = error?.code === 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED';
  const cancelled = error?.message === 'PROMPT_CANCELLED';
  const rpcIssue = syncConnectionIssue(error);
  console.error('\n  --------------------------------------------------------');
  console.error('  COXY MIDNIGHT | WALLET READINESS UNVERIFIED');
  console.error('  --------------------------------------------------------');
  if (address) console.error('  Public address:',address);
  if (rpcIssue) {
    console.error('  Status: PREVIEW CONNECTION INTERRUPTED / RPC DISCONNECTED');
    console.error('  Action: check Preview RPC/indexer health, then choose a READ-ONLY reconnect.');
    console.error('  A websocket disconnect is not a reason to resubmit any transaction.');
  } else if (exhausted) console.error('  Status: WALLET LOCKED after three attempts.');
  else if (cancelled) console.error('  Status: WALLET UNLOCK CANCELLED.');
  else console.error('  Reason:',String(error?.message || 'Wallet SDK error').slice(0,240));
  console.error('  No blockchain transaction was submitted by this check.');
  process.exitCode=exhausted?21:(cancelled?22:(rpcIssue?24:2));
} finally {
  if (ctx && sdk) {
    try { await sdk.closeWallet(ctx); }
    catch (error) { console.warn('  Wallet checkpoint warning:',String(error?.message||'unknown').slice(0,120)); }
  }
  seed?.fill(0);
}
