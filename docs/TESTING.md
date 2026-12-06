# QA and student acceptance plan

## Evidence classes

- **OFFLINE TEST PASS** proves Bash routing, template copying, rejection checks, rollback, package contents and no unintended wallet creation. Mock Compact tests do NOT prove Compact compilation.
- **REAL COMPACT PASS** requires calling `compact compile` 0.37.0 on the student machine, and checking keys, JS, ZKIR and manifest for each template.
- **LOCAL DEPLOY PASS** requires a local node/indexer/proof server and a confirmed contract address plus a successful circuit call.
- **PREVIEW DEPLOY PASS** requires real DUST, a confirmed Preview contract state from the indexer and durable saved private state.

## Fresh Linux acceptance

Start with a new Ubuntu user (no existing Node/Compact/Docker). Record OS version, CPU architecture, free disk and internet connectivity. `bash start.sh` should check/install tools, verify versions and compile Hello World. Run `student-check`, then compile `counter`, `vote`, `escrow`, and `auction`. Do not claim all templates work until the real Compact compiler approves all of them. Introduce a syntax error in a copy; verify last-good artifacts survive.

## Fresh Windows acceptance

Use a new Windows 11 with WSL2 Ubuntu and Docker Desktop WSL integration. Run `./start.ps1`. Confirm no command executes in native Windows Node by mistake. Test compilation in a WSL home folder, not just a mounted NTFS folder; test Docker daemon access without running arbitrary package scripts under sudo. Retest same five templates and error recovery.

## Deployment acceptance

Use a dedicated test wallet (not a participant's personal wallet), privately backup encrypted seed **and** signing/private-state storage before funding. Fund via the official Preview faucet; register NIGHT for DUST and confirm a positive spendable DUST balance. Check that calling `deploy` without `--execute` fails; that noninteractive `--execute` fails; and that a submitted transaction is not automatically retried on timeout. After explicit approval, independently fetch the contract state from Preview indexer and record the real address/height. No invented receipts.

## Security fault injection

- Wrong compiler version: abort with actionable message
- Unsupported Node 20/23: abort before SDK import
- Fake Compact output missing `keys`: fails
- Invalid contract name (`../escape`): fails
- Symlinked source/build folder: fails
- Previously deployed issuer: cannot recompile in place
- Modified classroom template: generic deploy refuses
- No DUST: refuses to attempt actual deployment
- Noninteractive shell: refuses all on-chain actions
- Missing Docker on WSL: tells user to install Docker Desktop + WSL integration
- Stale upstream Ledger8 local example: fails before installing contradictory SDKs
- Wallet seed/private-state backups: never in console output, Git or npm package

## Known missing tests at package time

No machine executing this ChatGPT session has an installed Compact 0.37.0 compiler, Docker daemon, Nix, or Windows PowerShell. So the release is validated with offline Bash/Node tests and packaging checks only. The live student runs above are required next.

## v2.1.2 editor acceptance

Run `npm test` and inspect `tests/test-editor-integration.sh`. This test uses a
mock `code` binary: it verifies the source path and menu logic but **does not
open a real VS Code window**. For student acceptance on Ubuntu and WSL2,
repeat manually: create+compile a template, select VS Code, edit one line,
save, and recompile. Also test option 0 (skip), option 7 (reopen), Nano, and
a missing VS Code installation. Neither offline passing nor opening the editor
proves a chain deployment.


## v2.1.5 student acceptance
- Verify `0` exits before any installation or wallet access.
- Verify `1` or Enter selects Guided; `2` or `--express` selects Express.
- Verify Express auto-selects Hello World, creates/compiles it, and pauses at H for the wallet stage.
- Verify Stage H offers local encrypted wallet creation, distinguishes legacy seeds from new BIP39 wallets, shows the public address and faucet, and keeps USB backup optional.
- Verify deployment Stage I fails closed without a wallet, and a blank/`0` transaction confirmation cancels.
- Verify sync errors are not reported as successful deployments. A normal websocket closure line does not itself prove a failure.
- Verify no secrets, vaults, encrypted backups or node_modules enter Git/npm archives.
- Live Linux/WSL2 compile, wallet sync, DUST registration and Preview deployment are **not** covered by offline tests.
