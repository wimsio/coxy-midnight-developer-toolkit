# Coxy Midnight Developer Toolkit v2.1.7 — Three Password Attempts

## Why this update exists

The v2.1.6 wallet-unlock routine terminated immediately after one incorrect wallet encryption password. This update adds three local attempts before safely ending the command. A failed password no longer triggers a confusing suggestion that a blockchain registration may have failed.

## Apply to an existing v2.1.6 local Git checkout (Ubuntu / Windows WSL2)

1. Download **Coxy-Midnight-v2.1.7-Password-Retry.patch** to `~/Downloads`.
2. From your **toolkit Git checkout** (not `~/midnight/issuer-app`), run:

   ```bash
   git status --short
   git apply --check ~/Downloads/Coxy-Midnight-v2.1.7-Password-Retry.patch
   git apply ~/Downloads/Coxy-Midnight-v2.1.7-Password-Retry.patch
   npm test
   bash ./coxy-issuer.sh upgrade-local
   ```

3. Confirm that the last command reports updates to the stock modules. `upgrade-local` backs up exact known versions and **does not install SDK packages, recompile, recreate or delete wallet data**. If it reports that it preserved a locally edited issuer module, review that file instead of overwriting your custom changes blindly.
4. Resume your existing contract **without recompiling**:

   ```bash
   bash start.sh --resume my-escrow
   ```

   Replace `my-escrow` with your real compiled contract name.

## What students see

```text
Local encrypted issuer wallet password (hidden, attempt 1/3):
  Wallet unlock not accepted (wrong password or vault damage). 2 attempts remaining.
Local encrypted issuer wallet password (hidden, attempt 2/3):
  Wallet unlock not accepted (wrong password or vault damage). 1 attempt remaining.
Local encrypted issuer wallet password (hidden, attempt 3/3):
```

A correct password on any of the three attempts proceeds to the existing synchronization and funding checks. Three failures return `WALLET_UNLOCK_ATTEMPTS_EXHAUSTED`, with **exit code 21**. The existing wallet remains encrypted and unchanged, and no wallet registration, mint, transfer or deployment is submitted.

The password is never echoed. Use `Ctrl+C` to cancel input immediately. Invalid vault metadata and corrupted vault structure do **not** trigger three retries; they fail immediately for safety. Damaged authenticated ciphertext can be indistinguishable from an incorrect password.

## Test coverage

- Correct on first and third attempts; wrong password twice then success
- Exactly three attempts and no fourth prompt after failure
- Cancellation and malformed-vault fail-fast
- Empty/missing DUST and SDK sync errors do not trigger registration when unlock failed
- Terminal-level local pseudo-TTY acceptance with synthetic encrypted vaults
- Git patch application and local npm package build

**Not included:** No live Midnight network, real wallet, or deployment operation is exercised by the tests. A three-attempt limit applies to each command invocation, not an irreversible wallet lockout. Protect encrypted backups and use a strong local password.
