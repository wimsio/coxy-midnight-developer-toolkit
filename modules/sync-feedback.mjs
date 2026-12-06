/** Public-only diagnostics for transient Midnight Preview wallet sync errors. */
export const PREVIEW_FAUCET = 'https://midnight-tmnight-preview.nethermind.dev/';
export function syncTimeoutSeconds(raw = process.env.COXY_SYNC_TIMEOUT_SECONDS) {
  const value = raw === undefined || raw === '' ? 240 : Number(raw);
  if (!Number.isSafeInteger(value) || value < 30 || value > 7200) {
    throw new Error('COXY_SYNC_TIMEOUT_SECONDS must be 30..7200 seconds');
  }
  return value;
}
export function isRoutineSdkSyncWarning(args) {
  const first=String(args?.[0] ?? '');
  return first.includes('Wallet.Sync:') || first.includes('Wallet.Sync ');
}
export function isRoutineTransportNotice(args) {
  // Only one known, repeated Preview WebSocket disconnection form is summarized.
  // A 1006 disconnect is abnormal; it remains counted and SDK sync must still complete.
  const line = args.map(arg => String(arg)).join(' ');
  return /(?:RPC-CORE:|API-WS:).*disconnected from wss:\/\/rpc\.preview\.midnight\.network\/.*(?:1000|1006)/.test(line);
}
export function syncAdvice(reason = 'pending') {
  return [
    `Wallet synchronization ${reason}; a transaction has NOT been verified.`,
    'Check Preview network connectivity and indexer health.',
    'A normal websocket closure (1000) is not by itself proof of a wallet failure.',
    'To check again safely, run: bash coxy-issuer.sh sync',
    'Do not retry a deployment if a transaction was already submitted or its status is uncertain.',
    'Set COXY_SYNC_TIMEOUT_SECONDS=600 for a longer initial sync if needed.'
  ].join(' ');
}
