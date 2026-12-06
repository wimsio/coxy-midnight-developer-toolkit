# Coxy Midnight Developer Toolkit v2.2.2

## Post-Deployment Contract Interaction, State Inspection and Verification

This release extends the **working v2.2.1 Preview deployment**. It does **not**
re-create the wallet, recompile, redeploy, or remove the durable deployment guard.
The first state-changing circuit supported by this milestone is the unchanged
classroom **Hello World** template's `storeMessage(string)`.

### Upgrade from v2.2.1

From the v2.2.1 Git checkout (not the separate `issuer-app` project):

```bash
# Save Coxy-Midnight-v2.2.2-Post-Deployment.patch in ~/Downloads.
git apply --check ~/Downloads/Coxy-Midnight-v2.2.2-Post-Deployment.patch
git apply ~/Downloads/Coxy-Midnight-v2.2.2-Post-Deployment.patch
npm test
bash ./coxy-issuer.sh upgrade-local
bash start.sh --menu
```

If your current toolkit is an extracted ZIP rather than a Git checkout, **use the
complete v2.2.2 ZIP** as a separate installation, set its workspace to the same
`~/midnight/issuer-app` and run `bash ./coxy-issuer.sh upgrade-local` from the new
toolkit folder. `upgrade-local` copies the two new interaction modules into the
existing workspace without reinstalling the compiler or touching the encrypted
wallet. Do not copy any encrypted wallet or private state into the toolkit ZIP.

### GUI-like numbered terminal menu

```bash
bash start.sh --menu
```

- **12** — Inspect public state of an already deployed contract (read only)
- **13** — Call `storeMessage` for an unchanged Hello World classroom contract
- **14** — Check pending interaction receipt and current public state (read only)
- **15** — List locally verified interaction receipts (read only)
- **16** — Reconcile an unresolved call **without** submitting another transaction

The menu lists recorded Preview deployments **by number**; it does not require
students to type contract names. Existing numbered options 0–11 remain.

### Direct commands (advanced students)

```bash
bash ./coxy-issuer.sh contract-state my-hello-five
bash ./coxy-issuer.sh contract-call my-hello-five
bash ./coxy-issuer.sh interaction-status my-hello-five
bash ./coxy-issuer.sh interaction-history my-hello-five
bash ./coxy-issuer.sh interaction-reconcile my-hello-five
```

`contract-state`, `interaction-status`, and `interaction-history` never unlock the
wallet and never send a transaction. `interaction-reconcile` has no signing code;
it may write a local receipt and clear a pending guard **only** after an independent
indexer confirmation and a matching decoded public state.

### First post-deployment acceptance test

1. Back up the existing encrypted wallet and **contract-private-state** directory.
2. Start the Command Center and choose **12**, then choose `my-hello-five` by number.
   The command reads existing public state from the Midnight Preview indexer.
3. Choose **13**, select the Hello World contract, and enter a short **PUBLIC** text
   such as `Coxy Midnight v2.2.2 - Hello from Preview!`. **Do not enter secrets.**
4. Unlock the wallet locally, wait for DUST synchronization and inspect the action.
   **1 = approve, 0 = cancel (default)**. A menu selection is never an approval.
5. If and only if the transaction is independently confirmed and the new ledger
   message reads back, a `PUBLIC_MESSAGE_CHANGE_VERIFIED` receipt is written under
   `~/midnight/issuer-app/student-interactions/NAME/` (mode 0600).
6. Use **12** to read the public message again, and **15** to view its receipt.

This beginner Hello World contract is permissionless: **anyone** may call
`storeMessage` and overwrite its public message. It must not hold funds or secrets.
`counter`, `vote`, `escrow`, `auction` support **read-only public state inspection**
in this release; automatic state-changing calls for them are not enabled yet.

### Timeouts and duplicate-call safety

A durable guard is created immediately before a possible call submission:

`~/.local/share/coxy-midnight-issuer/preview/NAME.storeMessage.pending`

If a timeout, disconnect, crash, or incomplete SDK confirmation occurs, **do not
repeat the call**. Use menu option **14** to inspect transaction status and public
state without mutation. Option **16** will close an unresolved attempt only if a
known transaction ID is independently confirmed `SucceedEntirely` **and** the
public ledger message has the expected hash. Otherwise it preserves the guard.
Never delete a pending guard merely to force another call; a missing transaction
ID needs manual chain inspection. The existing `NAME.deploy.pending` guard is a
separate artifact and is NEVER removed by this upgrade.

### Security and verification

- No wallet passwords, mnemonics, raw seeds, signing keys or private-state bytes
  are accepted as CLI args, read from ChatGPT, or written to interaction receipts.
- Saved receipts contain public transaction identifiers, heights, SHA-256 hashes
  of public messages, contract metadata and a verification time.
- The original saved source hash, generated build and existing Preview deployment
  record must match exactly before the interaction adapter is allowed to run.
- Read-only operations work without the wallet; transactions require a local TTY,
  SDK DUST funding, and a second visible **1/0** approval.
- `npm test` is **offline**: it uses a simulated indexer and transaction receipt;
  it does not establish a live Preview `storeMessage` success. The deployed
  `my-hello-five` acceptance must be performed on your funded Ubuntu installation.
