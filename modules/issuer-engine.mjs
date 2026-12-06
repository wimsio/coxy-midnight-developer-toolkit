/**
 * Coxy Midnight Issuer v2.0. Preview / Ledger 9 provider bridge.
 * Scoped to the issuer's local encrypted wallet; NEVER put in public_html.
 * The v6 adapter follows the Midnight.js 6 createLedger9*Provider and wallet-sdk 2
 * transaction-adoption conventions. Runtime/network acceptance is NOT certified.
 */
import { existsSync, readFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Rx from 'rxjs';
import { WalletSeeds, createKeystore, WalletFacade, ShieldedWallet, UnshieldedWallet, DustWallet,
  PublicKey, DefaultForkSchedule, InMemoryTransactionHistoryStorage, WalletEntrySchema,
  mergeWalletEntries, WalletTransaction, ProtocolVersion } from '@midnightntwrk/wallet-sdk';
import * as WalletLedger9 from '@midnightntwrk/wallet-sdk/ledger/v9';
import { createLedger9WalletProvider, createLedger9MidnightProvider } from '@midnightntwrk/midnight-js/types';
import { createMidnightProviders } from '@midnightntwrk/midnight-js/utils';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { CompiledContract } from '@midnightntwrk/compact-js';
// Student wallet sync must work even before the separate minting issuer is compiled.
// Load the issuer module only when its generated file exists.
let issuerModule = null;
const issuerFile = new URL('../managed/coxy-test/contract/index.js', import.meta.url);
if (existsSync(fileURLToPath(issuerFile))) issuerModule = await import(issuerFile.href);
import { ContractState } from '@midnight-ntwrk/compact-runtime';
import { issuerWitnesses } from './issuer-vault.mjs';
import { walletRoleSeeds } from './wallet-derivation.mjs';
import { syncTimeoutSeconds, isRoutineSdkSyncWarning, isRoutineTransportNotice, syncAdvice } from './sync-feedback.mjs';
import { NETWORK, PRIVATE_STATE_ID, safeAtomicJSON, readJSON, TEST_TOKEN } from './issuer-spec.mjs';

export const BASE = process.env.COXY_ISSUER_APP_DIR || process.cwd();
export const VAULT = process.env.COXY_ISSUER_VAULT_DIR || join(process.env.HOME, '.local/share/coxy-midnight-issuer/preview');
export const SNAPSHOT = join(VAULT, 'wallet-sync-state.json');
export const LOCAL_PRIVATE_DIR = join(VAULT, 'contract-private-state');
export const ZK_DIR = join(BASE, 'managed/coxy-test');
export const INDEXER = 'https://indexer.preview.midnight.network/api/v4/graphql';
export const INDEXER_WS = 'wss://indexer.preview.midnight.network/api/v4/graphql/ws';
export const RELAY_WS = 'wss://rpc.preview.midnight.network';
export const PROOF = process.env.COXY_PROOF_SERVER_URL || 'http://127.0.0.1:6300';

export function artifactsReady() {
  if (!existsSync(join(ZK_DIR,'compiler/contract-manifest.json'))) throw new Error('COMPACT_ARTIFACT_MANIFEST_MISSING');
  const info = readJSON(join(ZK_DIR,'compiler/contract-info.json'));
  if (info['runtime-version'] !== '0.22.0') throw new Error('WRONG_CONTRACT_RUNTIME_EXPECTED_0_22_0');
  for (const sub of ['keys/mintToIssuer.prover','keys/mintToIssuer.verifier','zkir/mintToIssuer.zkir']) {
    if (!existsSync(join(ZK_DIR,sub))) throw new Error(`COMPILED_ARTIFACT_MISSING: ${sub}`);
  }
}

export function compiledIssuer() {
  artifactsReady();
  if (!issuerModule?.Contract) throw new Error('ISSUER_COMPILED_MODULE_MISSING');
  return CompiledContract.make('CoxyPreviewShieldedIssuer', issuerModule.Contract).pipe(
    CompiledContract.withWitnesses(issuerWitnesses),
    CompiledContract.withCompiledFileAssets(ZK_DIR)
  );
}

export async function openConnectedWallet(masterSeed, publicAddress) {
  const seeds = await walletRoleSeeds(masterSeed);
  const keystore = createKeystore({kind:'schnorr', secret:seeds.unshielded}, NETWORK);
  if (String(keystore.getBech32Address()) !== publicAddress) throw new Error('ENCRYPTED_WALLET_ADDRESS_MISMATCH');
  const zswapKeys = WalletLedger9.ZswapSecretKeys.fromSeed(seeds.shielded);
  const dustKey = WalletLedger9.DustSecretKey.fromSeed(seeds.dust);
  const cached = existsSync(SNAPSHOT) ? readJSON(SNAPSHOT) : null;
  if (cached && (cached.network !== NETWORK || cached.address !== publicAddress ||
    !cached.shielded || !cached.unshielded || !cached.dust)) {
    throw new Error('WALLET_CHECKPOINT_BELONGS_TO_A_DIFFERENT_WALLET');
  }
  const wallet = await WalletFacade.init({
    configuration: {
      forks: DefaultForkSchedule,
      networkId: NETWORK,
      indexerClientConnection: {indexerHttpUrl:INDEXER,indexerWsUrl:INDEXER_WS},
      provingServerUrl: new URL(PROOF),
      relayURL: new URL(RELAY_WS),
      txHistoryStorage: new InMemoryTransactionHistoryStorage(WalletEntrySchema,mergeWalletEntries),
      costParameters: {additionalFeeOverhead:300_000_000_000_000n,feeBlocksMargin:5}
    },
    shielded: cfg => cached ? ShieldedWallet(cfg).restore(cached.shielded) : ShieldedWallet(cfg).startWithSeed(seeds.shielded),
    unshielded: cfg => cached ? UnshieldedWallet(cfg).restore(cached.unshielded) : UnshieldedWallet(cfg).startWithPublicKey(PublicKey.fromKeyStore(keystore)),
    dust: cfg => cached ? DustWallet(cfg).restore(cached.dust) : DustWallet(cfg).startWithSeed(seeds.dust)
  });
  await wallet.start(seeds);
  return {wallet, seeds, keystore, zswapKeys, dustKey, address: publicAddress};
}

export async function syncWallet(ctx, {brief = false} = {}) {
  const seconds = syncTimeoutSeconds();
  if (brief) {
    console.log('\n  1/3  SYNCHRONIZE WITH MIDNIGHT PREVIEW');
    console.log(`       Checking wallet state (maximum ${seconds} seconds)...`);
    console.log('       A transient reconnect is not proof that a transaction failed.');
  } else {
    console.log(`  [SYNC] Midnight Preview wallet syncing (limit: ${seconds}s).`);
    console.log('  [SYNC] This may be slow on a new wallet. No contract is deployed by syncing.');
  }
  let walletWarnings = 0;
  let transportWarnings = 0;
  const oldError = console.error, oldWarn = console.warn, oldLog = console.log;
  // Suppress ONLY known, repeated SDK sync/reconnect lines while awaiting a snapshot.
  // Leave all other errors visible; COXY_DEBUG=1 shows every original SDK warning.
  if (process.env.COXY_DEBUG !== '1') {
    const screen = original => (...args) => {
      if (isRoutineSdkSyncWarning(args)) { walletWarnings++; return; }
      if (isRoutineTransportNotice(args)) { transportWarnings++; return; }
      original(...args);
    };
    console.error = screen(oldError);
    console.warn = screen(oldWarn);
    console.log = screen(oldLog);
  }
  let clock, pulse;
  try {
    const pending = Promise.resolve().then(() => ctx.wallet.waitForSyncedState());
    const timeout = new Promise((_, reject) => {
      clock = setTimeout(() => reject(new Error('WALLET_SYNC_PENDING')), seconds * 1000);
    });
    pulse = setInterval(() => {
      if (brief) oldLog('       Still syncing; balances are not verified yet.');
      else oldLog('  [SYNC] Still syncing; no blockchain transaction has been sent.');
    }, 30_000);
    pulse.unref?.();
    let state;
    try { state = await Promise.race([pending, timeout]); }
    catch (error) {
      if (error?.message === 'WALLET_SYNC_PENDING') throw new Error(`WALLET_SYNC_PENDING: ${syncAdvice('is taking longer than expected')}`);
      throw new Error(`WALLET_SYNC_UNVERIFIED: ${syncAdvice('did not finish')}`);
    }
    if (!state || !state.dust || typeof state.dust.balance !== 'function') {
      throw new Error(`WALLET_SYNC_INCOMPLETE: ${syncAdvice('returned an incomplete state')}`);
    }
    await saveWallet(ctx);
    if (brief) oldLog('       Status: SYNC COMPLETE');
    else {
      oldLog('  PASS: issuer wallet synchronization completed.');
      oldLog('  Fee funding (DUST, SPECK):', String(state.dust.balance(new Date())));
    }
    return state;
  } finally {
    clearTimeout(clock);
    clearInterval(pulse);
    console.error = oldError;
    console.warn = oldWarn;
    console.log = oldLog;
    if (walletWarnings || transportWarnings) {
      oldLog(`  [SYNC] Connection diagnostics: ${walletWarnings} wallet sync and ${transportWarnings} transport warning(s).`);
      oldLog('         Use COXY_DEBUG=1 for raw details. Readiness is determined by SDK state.');
    }
  }
}

export async function saveWallet(ctx) {
  const snapshot = {
    schema:'coxy-issuer-wallet-sync-v2', network: NETWORK, address:ctx.address,
    shielded:await ctx.wallet.shielded.serializeState(),
    unshielded:await ctx.wallet.unshielded.serializeState(),
    dust:await ctx.wallet.dust.serializeState()
  };
  safeAtomicJSON(SNAPSHOT, snapshot);
}
export async function closeWallet(ctx) {
  if (!ctx?.wallet) return;
  try { await saveWallet(ctx); }
  finally { await ctx.wallet.stop(); }
}

async function adoption(ctx,stage,tx) {
  const state = await Rx.firstValueFrom(ctx.wallet.state());
  const txObj = WalletLedger9.Transaction.deserialize('signature','proof', stage === 'Unbound'?'pre-binding':'binding',tx.serialize());
  return WalletTransaction.adopt(stage,txObj,state.activeProtocolVersion);
}
async function fromWallet(ctx,handle) {
  const state=await Rx.firstValueFrom(ctx.wallet.state());
  const e=WalletTransaction.unwrapWithin(handle,ProtocolVersion.epochOf(state.activeProtocolVersion,DefaultForkSchedule.v9));
  if (e?._tag === 'Left' || !e?.right?.serialize) throw new Error('WALLET_SDK_FINALIZED_TRANSACTION_CONVERSION_FAILED');
  return e.right.serialize();
}

export function createIssuerProviders(ctx, privateStatePassword, contractZkDir = ZK_DIR) {
  if (!privateStatePassword || privateStatePassword.length < 16) throw new Error('PRIVATE_STATE_PASSWORD_MISSING');
  mkdirSync(LOCAL_PRIVATE_DIR,{recursive:true,mode:0o700});
  chmodSync(LOCAL_PRIVATE_DIR,0o700);
  const zkConfigProvider = new NodeZkConfigProvider(contractZkDir);
  const bridge = {
    getCoinPublicKey: () => ctx.zswapKeys.coinPublicKey,
    getEncryptionPublicKey: () => ctx.zswapKeys.encryptionPublicKey,
    balanceTx: async (tx,ttl = new Date(Date.now()+3600000)) => {
      const adopted=await adoption(ctx,'Unbound',tx);
      const recipe=await ctx.wallet.balanceUnboundTransaction(adopted,{ttl});
      const signed=await ctx.wallet.signRecipe(recipe,payload=>ctx.keystore.signDataAsync(payload));
      const final=await ctx.wallet.finalizeRecipe(signed);
      return fromWallet(ctx,final);
    }
  };
  const submit = async tx => ctx.wallet.submitTransaction(await adoption(ctx,'Finalized',tx));
  return createMidnightProviders({
    config:{networkId:NETWORK,ttlSeconds:3600},
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName:join(LOCAL_PRIVATE_DIR,'coxy-private-state'),
      signingKeyStoreName:join(LOCAL_PRIVATE_DIR,'coxy-maintenance-keys'),
      privateStoragePasswordProvider:()=>privateStatePassword,
      accountId:ctx.address
    }),
    publicDataProvider:indexerPublicDataProvider({queryURL:INDEXER, subscriptionURL:INDEXER_WS}),
    zkConfigProvider,
    proofProvider:httpClientProofProvider({url:PROOF,zkConfigProvider}),
    walletProvider:createLedger9WalletProvider(bridge),
    midnightProvider:createLedger9MidnightProvider(submit)
  });
}

export async function issuerLedger(providers,contractAddress) {
  const read = await providers.publicDataProvider.queryContractState(contractAddress);
  if (!read) throw new Error('ISSUER_CONTRACT_NOT_FOUND_ON_PREVIEW');
  const contractState = read.contractState?.deserialize({v9:ContractState});
  if (!contractState?.data) throw new Error('ISSUER_LEDGER_9_STATE_UNAVAILABLE');
  if (typeof issuerModule?.ledger !== 'function') throw new Error('ISSUER_COMPILED_LEDGER_MISSING');
  const decoded = issuerModule.ledger(contractState.data);
  return {raw:read,decoded};
}

export function domainBytes() {
  const buf=Buffer.alloc(32);buf.write(TEST_TOKEN.domain,'utf8');return Uint8Array.from(buf);
}
export function deriveColor(address) {
  // Official ledger 9 rawTokenType(domain, contract address). If the ABI differs,
  // abort rather than writing a guessed token color to a public manifest.
  const out=WalletLedger9.rawTokenType(domainBytes(),address);
  const value=typeof out==='string'?out:out?.raw;
  const hex = typeof value==='string'? value.replace(/^0x/,'').toLowerCase():null;
  if (!hex || !/^[0-9a-f]{64}$/.test(hex)) throw new Error('TOKEN_COLOR_NOT_VERIFIED_BY_SDK');
  return hex;
}
