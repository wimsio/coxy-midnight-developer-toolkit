# Coxy Midnight Developer Toolkit v2.1.8 — Clear Funding Dashboard

## What changed

Wallet Stage H now displays a dedicated, readable Preview funding status:

- SDK synchronization is reported in one section; repeated known WebSocket closure notices are summarized instead of overwhelming students. Set `COXY_DEBUG=1` to view the raw SDK messages when troubleshooting.
- The full public `mn_addr_preview1...` address sits on its own line, immediately followed by the **verified tNIGHT balance**.
- Balances are read from the **native NIGHT token ID** in the synced Midnight SDK state, never calculated from the number of UTXOs or from unrelated unshielded tokens.
- Raw SDK NIGHT amounts are STAR (1,000,000 STAR = 1 tNIGHT); DUST amounts are SPECK (1,000,000,000,000,000 SPECK = 1 tDUST).
- NIGHT registration uses only native NIGHT UTXOs and appears in its own clearly separated, optional Stage H action.
- A failed sync shows **balance unavailable**, not an invented zero; deployment remains blocked.

## Upgrade an existing local Git checkout (2.1.7 only)

1. Download `Coxy-Midnight-v2.1.8-Funding-Screen.patch` to `~/Downloads`.
2. Open the Linux terminal in your toolkit source Git checkout (NOT the issuer wallet vault):

```bash
git status --short
git apply --check ~/Downloads/Coxy-Midnight-v2.1.8-Funding-Screen.patch
git apply ~/Downloads/Coxy-Midnight-v2.1.8-Funding-Screen.patch
npm test
bash ./coxy-issuer.sh upgrade-local
```

`upgrade-local` backs up and replaces only known, unmodified v2.1.7 issuer modules; any student-edited module stays unchanged. The new Ledger 9 protocol import is pinned to `@midnight-ntwrk/midnight-js-protocol@5.0.1` and is installed automatically only when missing. This operation **does not recreate the wallet**, change its recovery words or submit a transaction.

3. Recheck the synchronized wallet, from the toolkit directory:

```bash
bash ./coxy-issuer.sh wallet-ready
```

If Stage H needs to resume for a compiled contract:

```bash
bash start.sh --resume my-escrow
```

Replace `my-escrow` with the contract name used on your machine.

## New student / fresh install

Extract the complete `Coxy-Midnight-Toolkit-v2.1.8-Funding-Screen.zip` and follow `READ-ME-FIRST.md`. From its source directory run `bash start.sh` or `bash start.sh --express`. No wallet is created without local consent. Funding, DUST registration and deployment are separate steps.

## Safety and limitations

- No private keys, recovery words, wallet password or unencrypted seed is printed or stored in the Git repository by this feature.
- `wallet-ready` is read-only and does not sign or submit a blockchain transaction.
- Sync may be slow or fail; unknown errors remain visible. Repeated recognized `Wallet.Sync` and Preview reconnect notices are counted, never mistaken for success.
- A positive DUST balance does not prove that all future transaction fees can be paid. Deployment must still check actual fee coverage.
- Automated tests are offline; live Preview SDK/faucet operation on the student's device remains to be verified.
