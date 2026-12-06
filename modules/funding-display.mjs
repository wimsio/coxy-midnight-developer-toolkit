/** Public-only student wallet status formatting. No keys, balances from guesses or transfers. */

// NIGHT is denominated in STAR (10^6 per NIGHT); DUST in SPECK (10^15 per DUST).
export function formatTokenUnits(raw, decimals) {
  if (!Number.isSafeInteger(decimals) || decimals < 0 || decimals > 18) throw new Error('INVALID_TOKEN_DECIMALS');
  const amount = BigInt(raw);
  if (amount < 0n) throw new Error('NEGATIVE_TOKEN_BALANCE');
  const factor = 10n ** BigInt(decimals);
  const whole = (amount / factor).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (amount % factor).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Pass the canonical Ledger-9 native NIGHT type (unshieldedToken().raw).
 * NEVER add every token type or infer wallet balance from UTXO count.
 */
export function inspectFundingState(state, nightTokenType) {
  if (!state?.unshielded?.balances || !Array.isArray(state.unshielded.availableCoins) ||
      !state?.dust || typeof state.dust.balance !== 'function' ||
      typeof nightTokenType !== 'string' || !nightTokenType) {
    throw new Error('WALLET_BALANCE_STATE_INCOMPLETE');
  }
  const rawNight = BigInt(state.unshielded.balances[nightTokenType] ?? 0n);
  const rawDust = BigInt(state.dust.balance(new Date()));
  if (rawNight < 0n || rawDust < 0n) throw new Error('NEGATIVE_BALANCE_FROM_SDK');
  const nightCoins = state.unshielded.availableCoins.filter(c => c?.utxo?.type === nightTokenType);
  const unregisteredNight = nightCoins.filter(c => c.meta?.registeredForDustGeneration !== true);
  return Object.freeze({
    rawNight, rawDust,
    tNight: formatTokenUnits(rawNight, 6),
    tDust: formatTokenUnits(rawDust, 15),
    nightUtxos: nightCoins.length,
    unregisteredNightUtxos: unregisteredNight.length,
    ready: rawDust > 0n
  });
}

export function fundingNextStep(info) {
  if (info.rawNight === 0n) return 'FUND: Request test NIGHT for the public address at the Preview faucet.';
  if (info.unregisteredNightUtxos > 0) return 'REGISTER: NIGHT is present but not registered for DUST. Use Stage H approval.';
  if (!info.ready) return 'WAIT: No spendable DUST yet. Recheck after registration and synchronization.';
  return 'READY: DUST detected. Deployment still requires separate confirmation and fee checks.';
}

const rule = () => '  ' + '-'.repeat(63);
export function printFundingStatus(address, info, {write = text => console.log(text), faucet = 'https://midnight-tmnight-preview.nethermind.dev/'} = {}) {
  if (!/^mn_addr_preview1[a-z0-9]+$/.test(address)) throw new Error('INVALID_PUBLIC_PREVIEW_ADDRESS');
  write('');
  write(rule());
  write('  COXY MIDNIGHT  |  PREVIEW WALLET FUNDING');
  write(rule());
  write('');
  write('  2/3  YOUR WALLET');
  write('       Public address (unshielded):');
  write(`       ${address}`);
  write(`       tNIGHT balance: ${info.tNight} tNIGHT  (confirmed SDK balance)`);
  write('');
  write('  3/3  DUST & DEPLOYMENT READINESS');
  write(`       tDUST balance : ${info.tDust} tDUST`);
  write(`       NIGHT UTXOs   : ${info.nightUtxos}`);
  write(`       Unregistered  : ${info.unregisteredNightUtxos} NIGHT UTXO(s)`);
  write(`       Deployment    : ${info.ready ? 'DUST PRESENT (fee check still required)' : 'NOT READY - no DUST available'}`);
  write('');
  write('  NEXT STEP');
  write(`       ${fundingNextStep(info)}`);
  if (info.rawNight === 0n) write(`       Faucet: ${faucet}`);
  write('');
  write('  This check is read-only. No transaction was submitted.');
  write(rule());
}
