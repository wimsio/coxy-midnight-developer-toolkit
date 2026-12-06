# Coxy Midnight Toolkit v2.1.6 — Wallet-first deployment

## Upgrade an existing Git checkout

1. **Exit** any older running toolkit session (`Ctrl+C` if it is waiting for `DEPLOY ...`), without transmitting a deployment.
2. Download `Coxy-Midnight-v2.1.6-Wallet-First.patch` into `~/Downloads`.
3. Run in the **Git checkout** where `git status` shows the current branch:

```bash
git status
git apply --check ~/Downloads/Coxy-Midnight-v2.1.6-Wallet-First.patch
git apply ~/Downloads/Coxy-Midnight-v2.1.6-Wallet-First.patch
npm test
bash start.sh --help
```

If `git apply --check` fails, stop: the local checkout may not be v2.1.5 or may contain custom changes. Do **not** force it.

## Run the toolkit

```bash
bash start.sh
# create/compile, then wallet H before deployment I
```

When prompted in Stage H, create a new encrypted wallet **only if one is not already available**. The CLI preserves the existing wallet. View its recovery instructions locally; make a recovery backup offline before funding (USB copy of the encrypted vault is optional). The faucet accepts only the PUBLIC unshielded Preview address. Do not put a mnemonic/seed/password in ChatGPT, shell arguments or Git.

After the faucet has funded the address, choose **1** in Stage H to synchronize and check DUST. If needed, register funded NIGHT for DUST with a separate approved transaction and recheck.

To return after funding **without repeating stages A–G**:

```bash
bash start.sh --resume my-escrow
```

Replace `my-escrow` with your compiled contract's filename without `.compact`. If the toolkit source lives in Git and the contract is under `~/midnight/issuer-app`, use the **Git checkout's** `start.sh`; it will load the saved `.coxy-workspace`.

## Deployment approval

Approval is always visible and numeric. There is a deployment menu selection, then a single final confirmation:

```text
TRANSACTION APPROVAL: DEPLOY my-escrow
1. DEPLOY my-escrow
0. Cancel (default)
Choose [0]:
```

No hidden `DEPLOY my-escrow` phrase. The only hidden entries are sensitive passwords/recovery input. A read-only `wallet-ready` check does not broadcast.

## Limits

This is an offline-tested Preview student toolkit, not production escrow. SDK/Preview acceptance, actual wallet sync, token registration and deployment still require live checks on the user's machine. Do not send funds to a classroom contract.
