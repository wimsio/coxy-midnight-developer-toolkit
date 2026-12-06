#!/usr/bin/env node
/**
 * Student wallet onboarding. All cryptographic operations happen locally.
 * No password, raw private key or recovery phrase may be supplied as an argv
 * parameter or recorded in a log. Encrypted v1 wallets remain untouched.
 */
import { randomBytes, scryptSync, createCipheriv, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync, mkdirSync, chmodSync, openSync, writeFileSync, closeSync,
  statSync, lstatSync, constants, realpathSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { readHidden, unlockVaultWithRetries } from './issuer-vault.mjs';
import { mnemonicForEntropy, seedForEntropy, entropyForMnemonic, walletRoleSeeds } from './wallet-derivation.mjs';

const network = 'preview';
const vaultDir = process.env.COXY_ISSUER_VAULT_DIR || join(homedir(),'.local/share/coxy-midnight-issuer/preview');
const path = join(vaultDir, 'wallet.enc.json');
const schemaV1 = 'coxy-midnight-preview-issuer-wallet-v1';
const schemaV2 = 'coxy-midnight-preview-issuer-wallet-v2-bip39';
const faucet = 'https://midnight-tmnight-preview.nethermind.dev/';
async function readVisible(prompt) {
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try {return (await rl.question(prompt)).trim();}
  finally {rl.close();}
}

const vaultFile = () => {
  if (!existsSync(path)) throw new Error('WALLET_NOT_CREATED: run wallet-init from the toolkit');
  if (lstatSync(path).isSymbolicLink()) throw new Error('SYMLINKED_WALLET_VAULT_REFUSED');
  const data = JSON.parse(readFileSync(path,'utf8'));
  if (![schemaV1,schemaV2].includes(data.schema) || data.network!==network ||
      !/^mn_addr_preview1[a-z0-9]+$/.test(data.address)) throw new Error('INVALID_WALLET_VAULT_METADATA');
  return data;
};
function privateDirectory() {
  if (vaultDir.includes('public_html') || vaultDir.includes('wwwroot') || vaultDir.includes('/var/www/'))
    throw new Error('WEB_SERVED_VAULT_LOCATION_REFUSED');
  mkdirSync(vaultDir,{recursive:true,mode:0o700});
  if (lstatSync(vaultDir).isSymbolicLink()) throw new Error('SYMLINKED_VAULT_DIRECTORY_REFUSED');
  chmodSync(vaultDir,0o700);
}
async function passwordTwice() {
  const first = await readHidden('Create wallet encryption password (16+ characters, hidden): ');
  if (first.length<16 || first.length>1024) throw new Error('ENCRYPTION_PASSWORD_MUST_BE_16_TO_1024_CHARACTERS');
  const again = await readHidden('Confirm encryption password (hidden): ');
  const a=Buffer.from(first),b=Buffer.from(again);
  const same = a.length===b.length && timingSafeEqual(a,b);
  a.fill(0);b.fill(0);
  if (!same) throw new Error('ENCRYPTION_PASSWORD_CONFIRMATION_FAILED');
  return first;
}
async function publicAddressFromSeed(seed) {
  const { createKeystore } = await import('@midnightntwrk/wallet-sdk');
  const roles = await walletRoleSeeds(seed);
  const keystore = createKeystore({kind:'schnorr',secret:roles.unshielded},network);
  const result = String(keystore.getBech32Address());
  for (const value of Object.values(roles)) value.fill?.(0);
  if (!/^mn_addr_preview1[a-z0-9]+$/.test(result)) throw new Error('PREVIEW_WALLET_ADDRESS_INVALID');
  return result;
}
function encryptEntropy(entropy,password,address) {
  const salt=randomBytes(16),iv=randomBytes(12);
  const key=scryptSync(password,salt,32,{N:32768,r:8,p:1,maxmem:128*1024*1024});
  try {
    const cipher=createCipheriv('aes-256-gcm',key,iv);
    const data=Buffer.concat([cipher.update(entropy),cipher.final()]);
    return {
      schema:schemaV2,network,createdAt:new Date().toISOString(),address,
      recovery:'bip39-english-24-hd-account0',
      kdf:{name:'scrypt',N:32768,r:8,p:1,salt:salt.toString('base64')},
      cipher:{name:'aes-256-gcm',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')}
    };
  } finally {key.fill(0);}
}
function writeNewVault(payload) {
  privateDirectory();
  const fd=openSync(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try {writeFileSync(fd,JSON.stringify(payload,null,2)+'\n','utf8');}
  finally {closeSync(fd);}
  chmodSync(path,0o600);
}
function status() {
  const v=vaultFile();
  console.log('\n  COXY MIDNIGHT | PREVIEW WALLET');
  console.log('  Network: Preview');
  console.log('  Public address:',v.address);
  console.log('  Encrypted vault:',path);
  console.log('  Encryption: scrypt + AES-256-GCM (local password)');
  console.log('  Wallet format:',v.schema===schemaV2 ? 'New BIP-39 24-word recovery wallet' : 'Legacy raw-seed wallet (NO 24-word phrase)');
  console.log('  Private signing keys: derived in memory after unlock, NOT stored as plain text');
  console.log('  Contract maintenance/private state:',join(vaultDir,'contract-private-state'));
  console.log('  Wallet sync checkpoint:',join(vaultDir,'wallet-sync-state.json'));
  console.log('  Keep the encrypted vault, its password and contract private state backups separately.');
}
function funding() {
  const v=vaultFile();
  console.log('\n  H4 | FUND MIDNIGHT PREVIEW WALLET');
  console.log('  Public UNshielded address (only this is for the faucet):');
  console.log('  '+v.address);
  console.log('  tNIGHT balance: run wallet-ready after funding to read a VERIFIED SDK balance.');
  console.log('  Faucet: '+faucet);
  console.log('  1. Request free tNIGHT at the faucet (NEVER send recovery words).');
  console.log('  2. Synchronize: bash coxy-issuer.sh sync');
  console.log('  3. Register NIGHT for DUST: bash coxy-issuer.sh register-dust --execute');
  console.log('  4. Recheck DUST before deploying. Neither funding nor registration is automatic.');
}
async function init() {
  privateDirectory();
  if (existsSync(path)) {
    console.log('Existing encrypted wallet preserved. No new wallet or recovery phrase generated.');
    status();return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('LOCAL_INTERACTIVE_TERMINAL_REQUIRED');
  console.log('\n  H1 | CREATE A NEW BIP-39 RECOVERY WALLET');
  console.log('  Generates 24 recovery words, encrypts their entropy and derives Preview keys.');
  console.log('  No secret words are written to your project or printed automatically.');
  const password=await passwordTwice();
  const entropy=randomBytes(32);
  let seed;
  try {
    seed=await seedForEntropy(entropy);
    const address=await publicAddressFromSeed(seed);
    writeNewVault(encryptEntropy(entropy,password,address));
    console.log('\n  PASS: encrypted Preview wallet created and saved locally.');
    status();
    console.log('  Recovery phrase: AVAILABLE (24 words). To view it privately, run:');
    console.log('    bash coxy-issuer.sh wallet-recovery');
    console.log('  IMPORTANT: Back up your recovery words OFFLINE before funding the wallet.');
    funding();
  } finally {entropy.fill(0);seed?.fill(0);}
}
async function verify() {
  const v=vaultFile();
  const {payload}=await unlockVaultWithRetries(v,{label:'Wallet encryption password'});
  let seed;
  try {
    seed=v.schema===schemaV2 ? await seedForEntropy(payload) : Buffer.from(payload);
    if (await publicAddressFromSeed(seed)!==v.address) throw new Error('DECRYPTED_WALLET_ADDRESS_MISMATCH');
    console.log('PASS: encrypted wallet unlocked and public address independently rederived.');
    console.log('Public Preview address:',v.address);
  } finally {payload.fill(0);seed?.fill(0);}
}
async function reveal() {
  const v=vaultFile();
  if (v.schema===schemaV1) {
    console.log('LEGACY WALLET: this wallet was generated from a raw 32-byte SDK seed.');
    console.log('It has NO BIP-39 24-word phrase. Do not fabricate words for this address.');
    console.log('Preserve an encrypted vault backup and its password.');
    return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('LOCAL_TTY_REQUIRED_TO_VIEW_RECOVERY_WORDS');
  console.log('\n  WARNING: RECOVERY WORDS CONTROL THE WALLET.');
  console.log('  Use a private terminal, never screen-share, log, screenshot or paste into chat.');
  console.log('  A terminal may retain scrollback; clearing the display cannot guarantee deletion.');
  const decision=await readVisible('  Type 1 to view locally, 0 to cancel [0]: ');
  if(decision!=='1') {console.log('Cancelled; no secret revealed.');return;}
  const {payload:entropy}=await unlockVaultWithRetries(v,{label:'Wallet encryption password'});
  try {
    const phrase=await mnemonicForEntropy(entropy);
    const words=phrase.split(' ');
    process.stdout.write('\x1b[2J\x1b[H');
    console.log('  COXY MIDNIGHT | PRIVATE RECOVERY WORDS (24)');
    console.log('  Write them down OFFLINE in order. Do not share them.');
    for(let i=0;i<24;i++) console.log(`  ${String(i+1).padStart(2,'0')}. ${words[i]}`);
    await readVisible('\n  Press Enter to clear this screen...');
    process.stdout.write('\x1b[2J\x1b[H');
    console.log('Recovery-word display closed. Terminal scrollback might still retain them.');
  } finally {entropy.fill(0);}
}
async function restore() {
  privateDirectory();
  if(existsSync(path)) throw new Error('WALLET_ALREADY_EXISTS: refusing overwrite; use a separate clean profile for recovery');
  if(!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('LOCAL_TTY_REQUIRED_TO_RESTORE');
  console.log('Paste your 24 BIP-39 words locally (hidden). Do NOT paste into chat, shell args or a file.');
  const phrase=await readHidden('24 recovery words (hidden): ');
  const entropy=await entropyForMnemonic(phrase);
  let seed;
  try {
    seed=await seedForEntropy(entropy);
    const addr=await publicAddressFromSeed(seed);
    const pass=await passwordTwice();
    writeNewVault(encryptEntropy(entropy,pass,addr));
    console.log('PASS: 24-word recovery created a new encrypted vault for address:',addr);
    console.log('No on-chain funds were moved. Restore the separately backed-up contract private-state store too.');
  } finally {entropy.fill(0);seed?.fill(0);}
}
function backup(where) {
  const v=vaultFile();
  if(!where || typeof where!=='string') throw new Error('USAGE: wallet-backup /media/YOUR_USB/issuer-wallet-preview.enc.json');
  const dest=resolve(where);
  if (dest===resolve(path) || dest.includes('public_html') || dest.includes('wwwroot') || dest.includes('/var/www/'))
    throw new Error('UNSAFE_BACKUP_DESTINATION');
  if(!existsSync(dirname(dest))) throw new Error('BACKUP_PARENT_DIRECTORY_MISSING');
  const parent=realpathSync(dirname(dest));
  if(parent.includes('public_html') || parent.includes('wwwroot') || parent.includes('/var/www/'))
    throw new Error('BACKUP_MUST_NOT_BE_WEB_ACCESSIBLE');
  const fd=openSync(dest,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try {writeFileSync(fd,JSON.stringify(v,null,2)+'\n','utf8');}
  finally {closeSync(fd);}
  chmodSync(dest,0o600);
  console.log('PASS: encrypted vault copied to:',dest);
  console.log('USB backup is OPTIONAL. Keep the password separately and back up contract private-state keys too.');
}
async function main() {
  const cmd=process.argv[2];
  if (['init','info','address','funding','verify','recovery','restore'].includes(cmd) && process.argv.length!==3)
    throw new Error('WALLET_SECRETS_NOT_ACCEPTED_ON_COMMAND_LINE');
  switch(cmd) {
    case 'init': await init(); break;
    case 'info': status(); break;
    case 'address': console.log(vaultFile().address);break;
    case 'funding': funding();break;
    case 'verify': await verify();break;
    case 'recovery': await reveal();break;
    case 'restore': await restore();break;
    case 'backup': if (process.argv.length!==4) throw new Error('WALLET_BACKUP_REQUIRES_DESTINATION');backup(process.argv[3]);break;
    default: throw new Error('UNKNOWN_WALLET_ACTION');
  }
}
main().catch(e=>{
  console.error('Wallet action incomplete:',e?.message || 'UNKNOWN_FAILURE');
  if (e?.code === 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED') process.exitCode=21;
  else if (e?.message === 'PROMPT_CANCELLED') process.exitCode=22;
  else process.exitCode=1;
});
