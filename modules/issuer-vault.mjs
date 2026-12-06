/** Coxy Midnight Issuer v2.0 — reuse the encrypted vault created by v1 installer. */
import { readFileSync, existsSync } from 'node:fs';
import { randomBytes, scryptSync, createDecipheriv, createHmac } from 'node:crypto';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { privatePasswordOkay } from './issuer-spec.mjs';

const vaultDir = process.env.COXY_ISSUER_VAULT_DIR || join(homedir(), '.local/share/coxy-midnight-issuer/preview');
export const VAULT_PATH = join(vaultDir, 'wallet.enc.json');

export async function readHidden(prompt) {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) throw new Error('LOCAL_TERMINAL_REQUIRED_FOR_PASSWORD');
  process.stdout.write(prompt);
  const s = process.stdin, previous = s.isRaw;
  return new Promise((resolve, reject) => {
    const chars = [];
    const cleanup = () => { s.removeListener('data', onData); s.setRawMode(Boolean(previous)); s.pause(); process.stdout.write('\n'); };
    const onData = bytes => {
      for (const c of bytes) {
        if (c === 3 || c === 4) { cleanup(); reject(new Error('PROMPT_CANCELLED')); return; }
        if (c === 10 || c === 13) { cleanup(); resolve(Buffer.from(chars).toString('utf8')); return; }
        if (c === 127 || c === 8) { chars.pop(); continue; }
        if (chars.length < 2048 && (c >= 32 || c >= 128)) chars.push(c);
      }
    };
    s.setRawMode(true); s.resume(); s.on('data', onData);
  });
}
export function decryptVault(vault, pw) {
  if (!['coxy-midnight-preview-issuer-wallet-v1','coxy-midnight-preview-issuer-wallet-v2-bip39'].includes(vault?.schema) || vault.network !== 'preview' ||
      vault.kdf?.name !== 'scrypt' || vault.kdf?.N !== 32768 || vault.kdf?.r !== 8 || vault.kdf?.p !== 1 ||
      vault.cipher?.name !== 'aes-256-gcm' || !/^mn_addr_preview1[a-z0-9]+$/.test(vault.address)) {
    throw new Error('INCOMPATIBLE_ENCRYPTED_ISSUER_VAULT');
  }
  const salt = Buffer.from(vault.kdf.salt, 'base64');
  const iv = Buffer.from(vault.cipher.iv, 'base64');
  const tag = Buffer.from(vault.cipher.tag, 'base64');
  const data = Buffer.from(vault.cipher.data, 'base64');
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16 || data.length !== 32) throw new Error('CORRUPT_WALLET_VAULT');
  const key = scryptSync(pw, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  try {
    const d = createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    const payload = Buffer.concat([d.update(data), d.final()]);
    if (payload.length !== 32) throw new Error('CORRUPT_WALLET_PAYLOAD_LENGTH');
    return payload; // v1 raw SDK seed, v2 BIP39 entropy (never reinterpret v1 as words)
  } catch {
    const error = new Error('WALLET_UNLOCK_FAILED: incorrect password or damaged encrypted vault');
    error.code = 'WALLET_UNLOCK_FAILED';
    throw error;
  }
  finally { key.fill(0); }
}

// Three chances PER LOCAL COMMAND. This is not a permanent account lockout:
// anyone with a copy of an encrypted vault can try passwords offline.
export const MAX_UNLOCK_ATTEMPTS = 3;
export async function unlockVaultWithRetries(vault, {
  askPassword = readHidden,
  notify = message => console.error(message),
  label = 'Local encrypted issuer wallet password'
} = {}) {
  for (let attempt = 1; attempt <= MAX_UNLOCK_ATTEMPTS; attempt++) {
    // Only the local terminal reads this value; never echo, journal or transmit it.
    const password = await askPassword(`${label} (hidden, attempt ${attempt}/${MAX_UNLOCK_ATTEMPTS}): `);
    try {
      return { payload: decryptVault(vault, password), password };
    } catch (error) {
      // Bad metadata, missing files, or unsafe execution should fail immediately.
      if (error?.code !== 'WALLET_UNLOCK_FAILED') throw error;
      const remaining = MAX_UNLOCK_ATTEMPTS - attempt;
      if (remaining > 0) {
        notify(`  Wallet unlock not accepted (wrong password or vault damage). ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`);
      } else {
        const exhausted = new Error('WALLET_UNLOCK_ATTEMPTS_EXHAUSTED: 3 failed attempts. Wallet remains locked; no blockchain action was submitted. You may safely restart this command later.');
        exhausted.code = 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED';
        throw exhausted;
      }
    }
  }
}
export async function openIssuerVault() {
  if (!existsSync(VAULT_PATH)) throw new Error('ISSUER_WALLET_MISSING: run setup');
  const vault = JSON.parse(readFileSync(VAULT_PATH, 'utf8'));
  const { payload, password } = await unlockVaultWithRetries(vault);
  if (vault.schema === 'coxy-midnight-preview-issuer-wallet-v1') {
    return { seed: payload, password, address: vault.address };
  }
  try {
    // Dynamic import keeps offline legacy tests independent of npm packages.
    const { seedForEntropy } = await import('./wallet-derivation.mjs');
    const seed = await seedForEntropy(payload);
    return { seed, password, address: vault.address };
  } finally { payload.fill(0); }
}
export async function privateStatePass(walletPassword) {
  if (privatePasswordOkay(walletPassword)) return walletPassword;
  console.log('The existing wallet password does not meet the private-state store rules.');
  const pass = await readHidden('Separate PRIVATE STATE password (16+, 3 classes, hidden): ');
  if (!privatePasswordOkay(pass)) throw new Error('PRIVATE_STATE_PASSWORD_TOO_WEAK');
  return pass;
}
export function witnessState(seed) {
  if (!(seed instanceof Uint8Array) || ![32,64].includes(seed.length)) throw new Error('ISSUER_SEED_NOT_32_OR_64_BYTES');
  // Domain separation; same wallet can recover the same issuer authorization keys.
  // A different deployment should use a different issuer wallet, not the same secrets.
  const derive = label => Uint8Array.from(createHmac('sha256', seed).update(`coxy:issuer:v2:preview:${label}`).digest());
  return Object.freeze({ issuerMinterSecret: derive('minter'), issuerNonceSeed: derive('nonce') });
}
export const issuerWitnesses = Object.freeze({
  issuerMinterSecret: ({ privateState }) => {
    const bytes = privateState?.issuerMinterSecret;
    if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw new Error('ISSUER_MINTER_SECRET_MISSING');
    return [privateState, bytes];
  },
  issuerNonceSeed: ({ privateState }) => {
    const bytes = privateState?.issuerNonceSeed;
    if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw new Error('ISSUER_NONCE_SEED_MISSING');
    return [privateState, bytes];
  }
});
