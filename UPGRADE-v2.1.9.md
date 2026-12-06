# Coxy Midnight Developer Toolkit v2.1.9 — Upgrade Guide

## Update v2.1.8 Git checkout

From your Git toolkit repository, ensure your own edits are committed or backed up first. Download the version-specific patch and run:

```bash
git apply --check ~/Downloads/Coxy-Midnight-v2.1.9-Resume-And-DUST.patch
git apply ~/Downloads/Coxy-Midnight-v2.1.9-Resume-And-DUST.patch
npm test
bash ./coxy-issuer.sh upgrade-local
bash start.sh --resume
```

**Existing v2.1.8 installations do not yet have session checkpoints.** If you exited during uncompiled Stage D on v2.1.8, you must select that template once more. Subsequent exits on v2.1.9 will resume exactly at the saved stage. If you already compiled a contract in older versions, use `bash start.sh --resume CONTRACT_NAME`.

`upgrade-local` updates only recognized, untouched issuer modules. It preserves custom edits, wallet vaults, wallet backups, and compiled contracts. Review any module-preserved warning; otherwise the new wallet status commands may not be installed in `issuer-app`.

## Student workflow

1. `bash start.sh` — new user starts normally; returning user sees **1. Resume**.
2. Select your template, e.g., Counter.
3. At `Contract filename [my-counter] (0 pauses and saves):`, typing `0` safely exits.
4. `bash start.sh --resume` — returns to Stage D with Counter already selected.
5. Complete compilation and inspect the generated folder.
6. Stage H: see the public address, obtain tNIGHT from Preview faucet, and check readiness.
7. If registration was submitted and result is unknown, **do not resubmit**; use `bash ./coxy-issuer.sh registration-status` for a read-only lookup.
8. When DUST is present, Stage I offers deployment with a separate visible 1/0 approval.

## Security & limitations

- The saved checkpoint contains only a workspace path, template/name, stage statuses, and a timestamp, stored under the user's local state directory with mode 0600.
- No password, seed, mnemonic, public transaction receipt, or signing key is written into the checkpoint.
- There is no automatic blockchain replay or double-registration.
- RPC reconnect is a **read-only** check; an interrupted transaction remains unresolved.
- Successful offline tests do **not** establish live Preview registration or smart-contract deployment.
