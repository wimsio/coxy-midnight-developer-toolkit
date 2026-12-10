/** PRIVATE LOCAL ADAPTER CONTRACT. Documentation only; NOT A SIGNER.
 * Never put this under public_html or in a public Git repository with local settings.
 * All imports are deliberately omitted: the reviewed deployment-specific integration
 * must use the precise original Compact, runtime and Midnight.js versions.
 *
 * To enable the real Call button, a trusted locally installed module must export:
 *
 *  export async function createContractSession({network,appFolder,buildFolder,contractName,contractAddress}) {
 *    // Locally inspect compiled executable/prover/verifier; check its source hash
 *    // and verify deployed contract keys through findDeployedContract.
 *    // Configure the ORIGINAL encrypted wallet and original private witnesses.
 *    // Confirm SDK wallet sync and DUST; never write secrets to stdout.
 *    return {
 *      async call({circuit,args}) {
 *        // Validate the circuit name and exact argument types against generated ABI.
 *        // Convert Uint to bigint, Bytes to Uint8Array, handle structs per contract.
 *        // Example conceptual flow: await found.callTx[circuit](...converted);
 *        // The caller already obtained explicit local YES approval and pending guard.
 *        // Return { txId: '<real 64-hex SDK public identifier>', blockHeight: ... }.
 *        throw Error('NOT_IMPLEMENTED_NEEDS_CONTRACT_SPECIFIC_PRIVATE_RUNTIME');
 *      },
 *      async close(){ close SDK providers and persist state safely }
 *    };
 *  }
 *
 * This file intentionally exports no live createContractSession implementation.
 */
export const ADAPTER_NOT_CONFIGURED=true;
