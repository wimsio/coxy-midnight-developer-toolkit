/**
 * Example ONLY. Copy OUTSIDE this source checkout before implementing.
 * NEVER include seed phrases, passwords, keys or signing callbacks in a public app.
 * The operator calls createFundingSession from a separate private Linux terminal.
 * It must open the imported Coxy wallet using its own pinned SDK 2.0.1 / Ledger 9
 * and decrypt the existing encrypted vault locally. Only your trusted operator
 * implementation can do this; the Studio cannot infer its private file format.
 *
 * API contract:
 *   createFundingSession({network, vaultFolder,appFolder,build}) -> {
 *     sync(): Promise<void>;
 *     transferNight({recipientUnshielded,amountStar:bigint}): Promise<{txId:string}>;
 *     redirectDustGeneration({recipientDust}): Promise<{txId:string}>;
 *     close?(): Promise<void>;
 *   }
 * Transfer: SDK transferTransaction(unshielded NIGHT), signRecipe,
 * finalizeRecipe, submitTransaction. Redesignation: call SDK
 * registerNightUtxosForDustGeneration with the receiver DustAddress, balance
 * the DUST fee, sign, finalize, submit. Do NOT substitute a normal DUST send.
 * Confirm the actual SDK signature and original wallet decryption with tests
 * before enabling either method. All transactions require local approval.
 */
export async function createFundingSession(){
  throw new Error('WIRE_TRUSTED_LOCAL_WALLET_SDK_RUNTIME_NOT_A_PLACEHOLDER');
}
