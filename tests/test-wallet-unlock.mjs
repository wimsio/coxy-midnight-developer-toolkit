import assert from 'node:assert/strict';
import { randomBytes, scryptSync, createCipheriv } from 'node:crypto';
import { decryptVault, unlockVaultWithRetries, MAX_UNLOCK_ATTEMPTS } from '../modules/issuer-vault.mjs';

// Only synthetic random data is used. No personal wallets, seeds or passwords are read.
const password = 'Synthetic-Test-Passphrase#2026';
const payload = randomBytes(32);
const salt = randomBytes(16), iv = randomBytes(12);
const key = scryptSync(password, salt, 32, {N:32768,r:8,p:1,maxmem:128*1024*1024});
const cipher = createCipheriv('aes-256-gcm',key,iv);
const data = Buffer.concat([cipher.update(payload),cipher.final()]);
key.fill(0);
const vault = {
  schema:'coxy-midnight-preview-issuer-wallet-v2-bip39', network:'preview',
  address:'mn_addr_preview1'+'t'.repeat(45),
  kdf:{name:'scrypt',N:32768,r:8,p:1,salt:salt.toString('base64')},
  cipher:{name:'aes-256-gcm',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')}
};
let assertions=0;
function eq(a,b){assert.equal(a,b);assertions++;}
function ok(x){assert.ok(x);assertions++;}
const fakeReader = (values, seen) => async prompt => {
  seen.push(prompt);
  if(!values.length) throw new Error('UNEXPECTED_FOURTH_ATTEMPT');
  return values.shift();
};
try {
  eq(MAX_UNLOCK_ATTEMPTS,3);
  const tries=[];const notices=[];
  const result=await unlockVaultWithRetries(vault,{
    askPassword:fakeReader(['bad1','bad2',password],tries),notify:s=>notices.push(s)
  });
  eq(tries.length,3); eq(notices.length,2);
  ok(notices[0].includes('2 attempts remaining'));
  ok(notices[1].includes('1 attempt remaining'));
  ok(!notices.join(' ').includes(password));
  ok(Buffer.from(result.payload).equals(payload));
  eq(result.password,password);
  result.payload.fill(0);
  const wrong=[];const warnings=[];
  await assert.rejects(
    unlockVaultWithRetries(vault,{askPassword:fakeReader(['bad1','bad2','bad3','bad4'],wrong),notify:s=>warnings.push(s)}),
    e=>e.code==='WALLET_UNLOCK_ATTEMPTS_EXHAUSTED');
  assertions++;
  eq(wrong.length,3);
  eq(warnings.length,2);
  const first=[];
  const correct=await unlockVaultWithRetries(vault,{askPassword:fakeReader([password],first),notify:()=>{throw new Error('NOTICE_WHEN_CORRECT')}});
  eq(first.length,1);ok(Buffer.from(correct.payload).equals(payload));correct.payload.fill(0);
  const cancelled=[];
  await assert.rejects(unlockVaultWithRetries(vault,{
    askPassword:async prompt=>{cancelled.push(prompt);throw new Error('PROMPT_CANCELLED');},
    notify:()=>{throw new Error('UNEXPECTED_NOTICE');}
  }),/PROMPT_CANCELLED/);assertions++;
  eq(cancelled.length,1);
  const invalid={...vault,kdf:{...vault.kdf,N:2}};
  const broken=[];
  await assert.rejects(unlockVaultWithRetries(invalid,{
    askPassword:fakeReader(['bad1','bad2',password],broken),notify:()=>{throw new Error('INVALID_METADATA_SHOULD_NOT_RETRY');}
  }),/INCOMPATIBLE_ENCRYPTED_ISSUER_VAULT/);assertions++;
  eq(broken.length,1);
  const corrupt={...vault,cipher:{...vault.cipher,data:'Zm9v'}};
  const corruptTries=[];
  await assert.rejects(unlockVaultWithRetries(corrupt,{
    askPassword:fakeReader([password,'bad2','bad3'],corruptTries),notify:()=>{throw new Error('CORRUPT_VAULT_SHOULD_NOT_RETRY');}
  }),/CORRUPT_WALLET_VAULT/);assertions++;
  eq(corruptTries.length,1);
  assert.throws(()=>decryptVault(vault,'bad'),e=>e.code==='WALLET_UNLOCK_FAILED');assertions++;
  console.log(`PASS: ${assertions} encrypted vault retry assertions (3 attempts, retry success, exhaustion, cancellation, bad metadata, no password disclosure).`);
  console.log('No network, blockchain, wallet material from users, or real transactions accessed.');
} finally { payload.fill(0); }
