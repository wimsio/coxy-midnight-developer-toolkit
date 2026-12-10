# Coxy Midnight Local Compact Playground v2.6.0.4.2.3.25

**Midnight Preview only | 10 December 2026 | Linux workstation, 127.0.0.1**

## What this fixes

1. **Repeated `RUNNING` messages.** Old `syncPlayground()` fed `RUNNING · ` plus the *previous* notice back into the same notice variable every poll. This was an exponential/repetitive UI-state bug, not a blockchain transaction. A poll now renders a single operation-stage label without modifying the last meaningful message.
2. **Duplicate / expired CLI responses.** The original local PTY prompt now gets an identity based on the operation and the actual occurrence of that prompt, not a hash of the whole growing transcript. The server allows **one response per exact prompt**. If it expires, the browser says so and never submits another password, mint or approval response automatically. The SweetAlert2 dialog already reviews `0/1`; an extra second browser `Confirm 1` dialog was removed to avoid approval races. The original CLI's transaction confirmation is unchanged.
3. **Private CMT balance control.** Wallet now offers **Show private CMT balance** and **Hide balance**, distinct from NIGHT/DUST. The local server refuses to display a guessed number. It accepts only a signed-off, local **synchronized Wallet SDK** result for the exact CMT token color. Zero is valid if the SDK actually confirms zero; otherwise it remains **Hidden · not verified**.
4. **Title.** The brand and page title now say **Coxy Midnight Local Compact Playground**.

## Install the hotfix

Do not install in cPanel/public_html. Back up the existing local Studio application files only; do **not** include or share wallet secrets.

Stop the running Studio (`Ctrl+C`), then:

```bash
STUDIO_ROOT="$HOME/midnight/coxy-studio-v15"
unzip -o "$HOME/Downloads/Coxy-Midnight-v2.6.0.4.2.3.25-Status-CMT-Hotfix.zip" -d "$STUDIO_ROOT"
cd "$STUDIO_ROOT/developer/operator-studio"
bash ./start-local-studio.sh
```

Open `http://127.0.0.1:8765/`, pair locally and hard-refresh. Existing compiled contracts, private-state storage, issuer wallet, DUST registration and deployed CMT contract are unchanged.

## Important: real private CMT balance requires the original issuer's SDK loader

The original Studio package includes the signed `coxy-issuer.sh mint/transfer` CLI, but **does not contain the private Wallet SDK balance-loader implementation**. The default `/api/wallet/check` only reads and filters `wallet-ready` NIGHT and DUST output. It cannot derive CMT holdings from the public indexer or journal.

This release provides the secured *integration*, **not a fabricated SDK result**:

- `Wallet → Show private CMT balance` starts a trusted **read-only** local Wallet SDK adapter when configured.
- `developer/operator-studio/shielded-balance-operator.mjs` calls `createShieldedBalanceSession(...)` from a reviewed private module. That session must unlock the existing encrypted issuer vault through a local PTY, fully synchronize Wallet SDK, read **spendable shielded coins** of CMT color, sum raw units and close cleanly.
- The localhost Studio logs neither wallet unlock input nor arbitrary adapter output; only a validated result containing Preview network, matching token color, synchronized status and nonnegative integer balance is accepted. A verified 0 is displayed as 0.
- The SDK adapter must provide `async sync()` returning `{synced:true}` or `{synchronized:true}`, `async getBalance({tokenColor})` returning `{rawUnits:'...'}` (integer decimal string), and `async close()`. Example interface: `shielded-balance-runtime.example.mjs` (deliberately NOT a working signer).
- A private, reviewed SDK module on this same workstation can be enabled with:

```bash
export COXY_STUDIO_SHIELDED_BALANCE_RUNTIME="$HOME/midnight/private-operator/read-cmt-balance.mjs"
bash ./start-local-studio.sh
```

The module must be a regular user-owned, non-world-writable file at an absolute path outside `public_html`. Do **not** set this variable to an untrusted script or the example file. The Studio cannot provide real issuer CMT balances until the adapter is correctly implemented against the original issuer's exact Wallet SDK version. No wallet recovery words, passwords, seeds, keys or private states are included in these ZIPs; never upload them to get help.

If you are checking your **personal Coxy browser wallet**, the already-working `https://morf.africa/coxy-midnight-poc/` has a separate **Reveal private balances locally** capability. This is **not** a substitute for the issuer's own encrypted vault.

## Midnight Preview Explorer shielded transaction interpretation

- `ContractCall` / `mintToIssuer` identifies the public issuer circuit invocation, not the issuer's current private token balance.
- `Created Outputs (0)` / `Spent Outputs (0)` are zero in the Explorer's ordinary output sections. ZSwap shielded events are a **separate ledger** and are not itemized as ordinary transparent outputs.
- `ZSwap Ledger Events (3)` means 3 event entries in that transaction; it does **not** prove 3 CMT minted, 3 transfers, or reveal private participants/amounts.
- `Dust Ledger Events (1)` represents fee-resource activity, not a DUST token transfer.
- `Identifiers` may list multiple transaction/protocol identifiers. Use the single `Transaction Hash` URL as the main public receipt; none of the identifiers should be assumed to be a wallet address or token color.
- `Index Range`, e.g. `12179 → 12181`, is an event/index interval, **not** token supply or a balance.
- Verify `SUCCESS` status and contract/entrypoint independently; for shielded asset receipt, a synchronized receiving Wallet SDK must recognize the expected CMT color and balance.

Existing issuer contract:
`35fdade4bc505a06835cf0a6bc0ceaf622f73e2338da4862ef924557402c74bb`

CMT color:
`8b0d853a7b35412e82767b493b1cc72edd435e2e6c1d6d99b79250ce90c57d50`

## Validation

`node --test developer/tests/*.test.mjs`: **52/52 passing** (46 existing plus 6 new). All `.mjs` files passed Node syntax checks. Tests cover: stable prompts, duplicate denial, verified zero and positive private SDK response (mock), protected password input, non-leaking adapters, title/control presence. No real Preview transaction or issuer wallet unlock was performed. Headless browser full-page visual acceptance timed out; verify visually on your workstation.

**Never repeat an unresolved mint or transfer.** This update changes only the local Studio UI/backend and private-read interface. It does not alter your original issuer toolkit, signing keys, encrypted vault or browser wallet app.
