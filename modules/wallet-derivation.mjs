/**
 * Local issuer wallet derivation. v1 wallets use a 32-byte raw SDK master seed.
 * v2 wallets use a genuine BIP-39 English 24-word phrase -> 64-byte BIP-39
 * seed -> official HDWallet roles (Zswap, NightExternal and Dust).
 * NEVER use the v2 path for a v1 wallet: the resulting address will differ.
 */
import { Buffer } from 'node:buffer';

export async function mnemonicForEntropy(entropy) {
  if (!(entropy instanceof Uint8Array) || entropy.length !== 32) {
    throw new Error('BIP39_ENTROPY_MUST_BE_32_BYTES');
  }
  const bip39 = await import('@scure/bip39');
  const { wordlist } = await import('@scure/bip39/wordlists/english.js');
  const phrase = bip39.entropyToMnemonic(entropy, wordlist);
  if (phrase.split(' ').length !== 24) throw new Error('BIP39_24_WORD_GENERATION_FAILED');
  return phrase;
}

export async function seedForEntropy(entropy) {
  const { mnemonicToSeedSync } = await import('@scure/bip39');
  const phrase = await mnemonicForEntropy(entropy);
  const seed = Buffer.from(mnemonicToSeedSync(phrase));
  if (seed.length !== 64) throw new Error('BIP39_SEED_MUST_BE_64_BYTES');
  return seed;
}

export async function entropyForMnemonic(input) {
  if (typeof input !== 'string') throw new Error('RECOVERY_WORDS_REQUIRED');
  const phrase = input.trim().toLowerCase().split(/\s+/).join(' ');
  if (phrase.split(' ').length !== 24) throw new Error('EXACTLY_24_RECOVERY_WORDS_REQUIRED');
  const bip39 = await import('@scure/bip39');
  const { wordlist } = await import('@scure/bip39/wordlists/english.js');
  try {
    const bytes = Buffer.from(bip39.mnemonicToEntropy(phrase, wordlist));
    if (bytes.length !== 32) throw new Error('WRONG_RECOVERY_PHRASE_LENGTH');
    return bytes;
  } catch {
    throw new Error('INVALID_BIP39_RECOVERY_PHRASE_CHECKSUM');
  }
}

export async function walletRoleSeeds(masterSeed) {
  const sdk = await import('@midnightntwrk/wallet-sdk');
  if (!(masterSeed instanceof Uint8Array)) throw new Error('WALLET_SEED_REQUIRED');
  if (masterSeed.length === 32) {
    // Maintain the *exact* historical derivation for existing encrypted v1 wallets.
    return sdk.WalletSeeds.fromMasterSeed(masterSeed);
  }
  if (masterSeed.length !== 64) throw new Error('WALLET_MASTER_SEED_MUST_BE_32_OR_64_BYTES');
  const hd = sdk.HDWallet.fromSeed(masterSeed);
  if (hd.type !== 'seedOk') throw new Error('BIP39_HD_SEED_INVALID');
  try {
    const derived = hd.hdWallet.selectAccount(0)
      .selectRoles([sdk.Roles.Zswap, sdk.Roles.NightExternal, sdk.Roles.Dust])
      .deriveKeysAt(0);
    if (derived.type !== 'keysDerived') throw new Error('BIP39_HD_KEYS_NOT_DERIVED');
    const keys = derived.keys;
    return {
      shielded: Uint8Array.from(keys[sdk.Roles.Zswap]),
      unshielded: Uint8Array.from(keys[sdk.Roles.NightExternal]),
      dust: Uint8Array.from(keys[sdk.Roles.Dust])
    };
  } finally {
    hd.hdWallet.clear();
  }
}
