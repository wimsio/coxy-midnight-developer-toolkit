/** Coxy Midnight Issuer v2.0 — non-secret validation and journal helpers. */
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, openSync, closeSync, unlinkSync, chmodSync, appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const NETWORK = 'preview';
export const PRIVATE_STATE_ID = 'coxy-preview-shielded-issuer-v2';
export const TEST_TOKEN = Object.freeze({ name: 'Coxy Midnight Test', symbol: 'CMT', decimals: 0, domain: 'coxy:preview:shielded-test:v1' });
export const MAX_PER_MINT = 1000n;
export const UINT128_MAX = (1n << 128n) - 1n;

export function parseAmount(value, max = MAX_PER_MINT) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,19}$/.test(value)) throw new Error('INVALID_AMOUNT: positive whole raw token units required');
  const n = BigInt(value);
  if (n > max) throw new Error(`AMOUNT_EXCEEDS_LIMIT: maximum ${max} units`);
  return n;
}
export function parseIndex(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,38}$/.test(value)) throw new Error('INVALID_MINT_NONCE_INDEX');
  const n = BigInt(value);
  if (n > UINT128_MAX) throw new Error('MINT_NONCE_INDEX_OVERFLOW');
  return n;
}
export function validateShieldedAddress(address) {
  if (typeof address !== 'string' || !/^mn_shield-addr_preview1[a-z02-9]+$/.test(address) || address.length > 220) throw new Error('INVALID_PREVIEW_SHIELDED_ADDRESS');
  return address;
}
export function tokenColor(value) {
  if (typeof value !== 'string' || !/^(?:0x)?[a-fA-F0-9]{64}$/.test(value)) throw new Error('INVALID_TOKEN_COLOR');
  return value.replace(/^0x/i, '').toLowerCase();
}
export function privatePasswordOkay(pw) {
  if (typeof pw !== 'string' || pw.length < 16 || pw.length > 1024) return false;
  const classes = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter(re => re.test(pw)).length;
  if (classes < 3 || /(.)\1\1\1/.test(pw)) return false;
  const simple = pw.toLowerCase();
  return !/(?:1234|2345|3456|abcd|bcde|cdef|qwer|asdf)/.test(simple);
}
export function ensurePrivate(path) {
  const dir = dirname(resolve(path));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
}
export function safeAtomicJSON(path, obj, { exclusive = false } = {}) {
  ensurePrivate(path);
  if (exclusive && existsSync(path)) throw new Error('REFUSING_TO_OVERWRITE_EXISTING_STATE');
  const tmp = `${path}.tmp.${process.pid}`;
  let fd;
  try {
    fd = openSync(tmp, 'wx', 0o600);
    writeFileSync(fd, JSON.stringify(obj, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2) + '\n', 'utf8');
    closeSync(fd); fd = null;
    if (exclusive && existsSync(path)) throw new Error('REFUSING_TO_OVERWRITE_EXISTING_STATE');
    renameSync(tmp, path);
  } finally {
    if (fd !== null && fd !== undefined) closeSync(fd);
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}
export function readJSON(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
export function journal(path, entry) {
  ensurePrivate(path);
  const safe = JSON.stringify({ at: new Date().toISOString(), ...entry });
  appendFileSync(path, safe + '\n', { encoding: 'utf8', mode: 0o600 });
}
export async function withLock(path, fn) {
  ensurePrivate(path);
  let fd;
  try { fd = openSync(path, 'wx', 0o600); }
  catch { throw new Error('ISSUER_OPERATION_ALREADY_RUNNING: stale locks require manual inspection before removal'); }
  try { writeFileSync(fd, String(process.pid)); return await fn(); }
  finally { closeSync(fd); unlinkSync(path); }
}
export function needBroadcastApproval(args, operation, context) {
  if (!args.includes('--execute')) throw new Error(`${operation.toUpperCase()}_NOT_SUBMITTED: pass --execute after review; setup/doctor never submit`);
  if (!process.stdin.isTTY) throw new Error('REAL_TRANSACTIONS_REQUIRE_INTERACTIVE_TTY');
  console.log(`\nNETWORK: Midnight PREVIEW only\nOPERATION: ${operation}\n${context}`);
}
