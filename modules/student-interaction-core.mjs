/**
 * Coxy Midnight v2.2.2 public-only post-deployment verification helpers.
 * This module has NO wallet SDK imports and never reads any vault/password.
 */
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const PREVIEW_INDEXER = 'https://indexer.preview.midnight.network/api/v4/graphql';
export const PREVIEW_INDEXER_WS = 'wss://indexer.preview.midnight.network/api/v4/graphql/ws';
export const SOURCE_TEMPLATES = new Set(['hello', 'counter', 'vote', 'escrow', 'auction']);
export const MAX_PUBLIC_MESSAGE_BYTES = 240;

export const textSha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');

function regular(path) {
  if (!existsSync(path) || !lstatSync(path).isFile() || lstatSync(path).isSymbolicLink())
    throw new Error(`MISSING_OR_UNSAFE_FILE: ${path}`);
  return path;
}
function jsonFile(path, limit = 64_000) {
  regular(path);
  const content = readFileSync(path);
  if (content.length > limit) throw new Error('PROJECT_METADATA_TOO_LARGE');
  return JSON.parse(content.toString('utf8'));
}
export function validName(name) {
  if (typeof name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name))
    throw new Error('INVALID_STUDENT_CONTRACT_NAME');
  return name;
}
export function loadDeploymentRecord(app, name) {
  validName(name);
  if (!app?.startsWith('/') || app === '/' || /(?:public_html|wwwroot)/i.test(app))
    throw new Error('UNSAFE_STUDENT_WORKSPACE');
  const source = regular(join(app, 'contract', `${name}.compact`));
  const template = jsonFile(join(app, 'contract', `${name}.template.json`));
  const build = join(app, 'managed', name);
  const manifest = jsonFile(join(build, '.coxy-build.json'));
  const compiler = jsonFile(join(build, 'compiler/contract-info.json'));
  regular(join(build, 'contract/index.js'));
  regular(join(build, 'contract/index.d.ts'));
  const deployed = jsonFile(join(app, 'student-deployments', `${name}.preview.json`));
  if (!SOURCE_TEMPLATES.has(template.template) || template.schema !== 'coxy-student-template-1' ||
      deployed.schema !== 'coxy-classroom-deployment-v1' || deployed.name !== name ||
      deployed.template !== template.template || deployed.network !== 'preview')
    throw new Error('DEPLOYMENT_RECORD_INVALID_OR_WRONG_NETWORK');
  const sha = createHash('sha256').update(readFileSync(source)).digest('hex');
  if (template.sourceSha256 !== sha || manifest.sha256 !== sha || deployed.sourceSha256 !== sha)
    throw new Error('SOURCE_OR_BUILD_CHANGED_SINCE_DEPLOYMENT: use the original compiled files');
  if (manifest.compiler !== '0.37.0' || manifest.compactRuntime !== '0.22.0' || compiler['runtime-version'] !== '0.22.0')
    throw new Error('COMPACT_COMPILER_RUNTIME_MISMATCH');
  if (!/^[a-fA-F0-9]{64}$/.test(deployed.contractAddress || ''))
    throw new Error('DEPLOYMENT_CONTRACT_ADDRESS_INVALID');
  // A signed SDK response alone is insufficient. Only a previously verified
  // deployment with a locally retained matching build may call circuits.
  if (deployed.status !== 'CONTRACT_STATE_READ_CONFIRMED')
    throw new Error('DEPLOYMENT_NOT_YET_VERIFIED_ON_CHAIN: inspect Preview before interaction');
  if (template.template === 'hello') {
    const src = readFileSync(source, 'utf8');
    if (!/export\s+circuit\s+storeMessage\s*\(/.test(src) || !/export\s+ledger\s+message\s*:/.test(src))
      throw new Error('HELLO_CONTRACT_INTERFACE_NOT_RECOGNIZED');
  }
  return { name, app, template:template.template, build, sourceSha256:sha,
    contractAddress:deployed.contractAddress, deploymentStatus:deployed.status };
}
export function validatePublicMessage(message) {
  if (typeof message !== 'string') throw new Error('MESSAGE_REQUIRED');
  const value = message.normalize('NFC').trim();
  if (!value || value === '0') throw new Error('MESSAGE_CANCELLED_OR_EMPTY');
  if (Buffer.byteLength(value, 'utf8') > MAX_PUBLIC_MESSAGE_BYTES)
    throw new Error(`PUBLIC_MESSAGE_TOO_LONG: maximum ${MAX_PUBLIC_MESSAGE_BYTES} UTF-8 bytes`);
  if (/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value))
    throw new Error('MESSAGE_HAS_CONTROL_OR_INVISIBLE_CHARACTERS');
  return value;
}
export function publicMessage(ledgerState) {
  return typeof ledgerState?.message === 'string' ? ledgerState.message : null;
}
export function renderLedgerState(ledgerState) {
  const seen = new WeakSet();
  let text;
  try {
    text = JSON.stringify(ledgerState, (_key, value) => {
      if (typeof value === 'bigint') return value.toString();
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) return '[circular]';
        seen.add(value);
        if (value instanceof Map) return Object.fromEntries(value);
        if (value instanceof Set) return Array.from(value);
      }
      return value;
    }, 2);
  } catch { text = undefined; }
  if (typeof text !== 'string') text = String(ledgerState ?? 'unavailable');
  return text.length > 3000 ? `${text.slice(0,3000)} ... [truncated]` : text;
}
export function extractTransaction(result) {
  const item = result?.public ?? result?.callTxData?.public;
  const txId = item?.txId ?? item?.transactionId ?? null;
  const height = item?.blockHeight ?? item?.block?.height ?? null;
  return {
    txId: typeof txId === 'string' && /^[a-zA-Z0-9_-]{12,160}$/.test(txId) ? txId : null,
    blockHeight: Number.isSafeInteger(Number(height)) && Number(height) > 0 ? Number(height) : null
  };
}
export function assessInteraction({beforeMessage, afterMessage, expectedMessage, transaction, observedStatus}) {
  if (typeof expectedMessage !== 'string' || !expectedMessage) throw new Error('EXPECTED_PUBLIC_MESSAGE_MISSING');
  if (beforeMessage === expectedMessage) return {status:'UNCHANGED_BEFORE_SUBMISSION',verified:false};
  if (observedStatus === 'FailEntirely' || observedStatus === 'FailFallible')
    return {status:'CHAIN_TRANSACTION_FAILED',verified:false};
  if (!transaction?.txId || !transaction?.blockHeight || observedStatus !== 'SucceedEntirely')
    return {status:'TRANSACTION_CONFIRMATION_PENDING',verified:false};
  if (afterMessage !== expectedMessage)
    return {status:'PUBLIC_STATE_NOT_YET_MATCHING',verified:false};
  return {status:'PUBLIC_MESSAGE_CHANGE_VERIFIED',verified:true};
}
export async function waitForMatchingState(readMessage, expected, {attempts=8, pauseMs=2000, sleep=ms=>new Promise(r=>setTimeout(r,ms))} = {}) {
  let latest = null;
  for (let n=0; n<attempts; n++) {
    try { latest = await readMessage(); } catch { /* A read failure is never confirmation. */ }
    if (latest === expected) return {matched:true,observed:latest,attempts:n+1};
    if (n+1 < attempts) await sleep(pauseMs);
  }
  return {matched:false,observed:latest,attempts};
}
