/**
 * Contract for a PRIVATE, locally installed, reviewed adapter.
 * THIS IS A SPECIFICATION, NOT A WORKING WALLET SDK IMPLEMENTATION.
 * Never configure COXY_STUDIO_SHIELDED_BALANCE_RUNTIME to this example file.
 * Copy your real implementation outside Studio's public served files.
 * It must reuse the original encrypted issuer wallet and official Wallet SDK,
 * and must NOT print private keys, passwords, recovery words, private states or
 * per-coin identifiers. There must be no signing or transaction submission.
 */
export async function createShieldedBalanceSession({network,vaultFolder,appFolder,buildName,tokenColor}){
  if(network!=='preview')throw Error('PREVIEW_ONLY');
  // Obtain a local, private wallet SDK session and securely unlock it on the PTY.
  // Do not send password/seed/private data in any return value.
  throw Error('CONNECT_ORIGINAL_ISSUER_WALLET_SDK_TO_BALANCE_ADAPTER');
  // The real adapter must provide:
  // return {
  //   async sync(){ await sdk.syncToTip(); return {synchronized:true}; },
  //   async getBalance({tokenColor}){
  //     const coins = await sdk.availableShieldedCoinsByColor(tokenColor);
  //     return {rawUnits: sumActualSpendableCoins(coins).toString()};
  //   },
  //   async close(){ await sdk.close(); }
  // };
}
