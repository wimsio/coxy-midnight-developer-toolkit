#!/usr/bin/env node
/** Read-only Preview transaction status reconciliation; never resubmit registration. */
import { join } from 'node:path';
import { readRegistrationAttempt, lookupRegistrationReceipt } from './registration-state.mjs';
import { journal } from './issuer-spec.mjs';

const VAULT=process.env.COXY_ISSUER_VAULT_DIR || join(process.env.HOME,'.local/share/coxy-midnight-issuer/preview');
const EVENTS=join(VAULT,'issuer-events.jsonl');
console.log('\n  COXY MIDNIGHT | REGISTRATION TRANSACTION STATUS (READ-ONLY)');
try {
  const attempt=readRegistrationAttempt(VAULT);
  if (!attempt) {
    console.log('  No local NIGHT registration submission is recorded.');
  } else {
    console.log('  Latest journal status:',attempt.status);
    if (attempt.transactionId) {
      console.log('  Public transaction ID:',attempt.transactionId);
      let watch;
      try {
        const {indexerPublicDataProvider}=await import('@midnightntwrk/midnight-js-indexer-public-data-provider');
        const provider=indexerPublicDataProvider({
          queryURL:'https://indexer.preview.midnight.network/api/v4/graphql',
          subscriptionURL:'wss://indexer.preview.midnight.network/api/v4/graphql/ws'
        });
        watch=(id,opts)=>provider.watchForTxData(id,opts);
      } catch { /* remain unknown; do not invent a status */ }
      const result=await lookupRegistrationReceipt(attempt.transactionId,watch);
      console.log('  Independent indexer status:',result.status);
      if (result.status==='CONFIRMED') {
        console.log('  Transaction observed in block:',result.blockHeight);
        if(attempt.status!=='INDEXER_CONFIRMED') journal(EVENTS,{operation:'register-dust',status:'INDEXER_CONFIRMED',transactionId:attempt.transactionId,blockHeight:result.blockHeight});
        console.log('  Next: check DUST accrual using: bash ./coxy-issuer.sh wallet-ready');
      } else {
        console.log('  Reason:',result.reason || 'not confirmed');
        console.log('  DO NOT repeat registration until its prior status is reconciled.');
        process.exitCode=23;
      }
    } else if(attempt.status==='INDEXER_CONFIRMED') {
      console.log('  Previously confirmed via indexer. Recheck current DUST state.');
    } else {
      console.log('  A transaction ID was not recorded. Check your local journal and wallet state.');
      console.log('  A send could have occurred before the process stopped; do not retry blindly.');
      process.exitCode=23;
    }
  }
  console.log('  No transaction was submitted by this command.');
} catch(error) {
  console.error('  STATUS UNKNOWN:',String(error?.message||error).slice(0,250));
  console.error('  Keep the prior attempt blocked until independently reconciled.');
  process.exitCode=23;
}
