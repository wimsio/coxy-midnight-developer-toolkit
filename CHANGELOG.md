# Changelog — Coxy Midnight Developer Toolkit

Project steward: **Coxygen Global Pty Ltd**. The entries below document toolkit source changes and verification evidence, **not** a claim of public GitHub or npm publication.

## [Unreleased] — GitHub policy documentation

### Documentation

- Adapted the supplied `SUPPORT.md`, `SECURITY.md`, `MAINTAINERS.md`, `GOVERNANCE.md`, `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` for the Coxy Midnight CLI, YAD GUI, Preview blockchain, wallet and developer distribution workflows.
- Aligned the MIT license notice with the company name supplied by the project steward.
- Preserved the release history that follows rather than replacing it with unrelated project boilerplate.

This documentation update does not itself change wallet code, deploy a contract, run Preview acceptance or publish to GitHub/npm. The maintainer contacts, support commitments and reporting channels still require approval.

## Recorded toolkit releases

## v2.2.3 (6 December 2026) — Interaction desktop & distributions

- Added standalone YAD deployed-contract inspector (public state, status, receipts, reconciliation, terminal-delegated Hello call).
- Improved Compose CLI/proof-server layout, separate persistent work/wallet/progress volumes and non-root container defaults.
- Updated Nix devShell and CLI wrapper (lockfile generation and real Nix acceptance remain pending).
- Added numbered technical specification, beginner manual, publishing workflow/guide and release hygiene checks.
- No automatic signing, wallet reset, background deployment or new on-chain contract semantics.

## v2.2.2 — Post-Deployment Contract Interaction, State Inspection and Verification

- Numbered Command Center actions **12–16** select an existing deployed Preview
  contract without typing its name, inspect public state, call Hello World
  `storeMessage`, check status, view receipts and reconcile completed calls.
- Public state reads do not open a wallet or submit a transaction; deployed source
  SHA-256, manifest, network, ABI and verified deployment record are checked.
- Hello World calls require verified DUST, exact compiled verifier keys and a
  separate visible **1/0 approval**. No auto-redeploy, auto-call or implicit retry.
- Durable `NAME.storeMessage.pending` journal blocks duplicate unknown submissions.
  A successful indexer transaction receipt **plus** decoded changed public state
  are required before a success receipt is recorded or the guard is cleared.
- Read-only status and history; explicit independent reconciliation. No stored
  passwords, recovery phrases, wallet seeds or private-state bytes.
- Added 125 offline assertions plus simulated public-indexer and terminal-menu
  tests. **Live Preview call acceptance not yet performed.**

## v2.2.1 — Numbered Command Center (2026-12-06)

- Add `bash start.sh --menu` and quick-menu aliases, accessible as option 3/4 in the welcome screen.
- Select compiled contracts by number; resume at Stage H/I without retyping names or recompiling.
- Put saved-stage resume, Guided/Express restart, wallet readiness, registration status, NIGHT registration, faucet, project list, developer precheck and YAD GUI on one screen.
- Run actions as fixed argument arrays; no eval, shell injection or unrestricted user command strings.
- Keep separate numeric 1/0 approval for NIGHT registration and deployment; read-only checks never submit transactions.
- Confirm before replacing saved course progress; do not modify wallets, compiled assets or transaction history.
- Add pseudo-TTY menu tests for branching, cancellations, failed actions, contract selection and launcher integration.

## v2.2.0 — YAD Desktop Companion and safe sync-export repair (2026-12-06)

- Added `bash start.sh --gui`, `bash gui.sh`, `npm run gui`, and WSL2 `./start.ps1 -Gui`.
- Local YAD/GTK menu for templates, compile progress, open source and generated build directory.
- Wallet/readiness/registration/deploy still require the existing local terminal and explicit authorization.
- Added `repair-sync-feedback` command: back up and restore the missing transport export in an older locally modified installation.
- Added fake-YAD and mock-compiler tests; no live Preview transactions executed.

## v2.1.9 — Resumable student journey & five-state wallet readiness (2026-12-06)

- Persist safe public-only progress checkpoints after every stage and before interactive prompts.
- Add `bash start.sh --resume` (no contract name needed), a restart menu, and `--new`.
- Selecting `0` at Stage D now saves the Counter/Hello/etc. template instead of losing progress.
- Differentiate wallet readiness: unregistered NIGHT, unknown registration outcome, RPC disconnect, DUST accruing, DUST available.
- Add read-only `registration-status` transaction lookup and block duplicate unresolved registration attempts.
- Retain explicit numeric approval for real blockchain operations; never auto-retry a transaction after disconnect.
- Offline session/checkpoint, regression and classification tests; live Preview acceptance pending.

## v2.1.8 — Readable Preview Funding and Accurate tNIGHT Balance

- Reorganize Stage H read-only funding screen into separate sync, wallet, DUST readiness and next-step sections.
- Show public address immediately followed by actual SDK tNIGHT balance; use native NIGHT token type and exact STAR-to-tNIGHT conversion.
- Exclude other unshielded tokens from NIGHT UTXO registration count.
- Summarize repeated known Preview transport/synchronization notices; retain verbose diagnostics using `COXY_DEBUG=1`.
- Make registration choice more readable, and never report a numeric balance when sync is incomplete.
- Preserve encrypted wallets and locally modified modules during `upgrade-local`; add protocol package only when missing.
- Add 30 focused offline balance/formatting regression assertions; no live Preview deployment is asserted.

## 2.1.7 (2026-12-06)
- Stage H requires synchronized wallet with DUST before it can pass; Stage I fails closed when funds are pending.
- `start.sh --resume CONTRACT` safely returns to Stage H/I without recompiling.
- Read-only `wallet-ready` SDK sync and DUST check; no automatic tx or funding.
- Numeric visible `1. DEPLOY NAME` / `0. Cancel` confirmations everywhere (one menu selection and one final transaction approval). No hidden action phrases.
- Classroom wallet sync no longer requires an unrelated compiled issuer contract to exist.
- Existing wallets, contract artifacts and encryption formats unchanged.

## v2.1.5 — Secure wallet onboarding before deployment (2026-12-06)

- Move wallet creation, recovery, encrypted backup, address discovery and faucet/DUST education into dedicated Stage H. Deployment moves to Stage I, and the progress bar now covers nine stages.
- New wallet format supports BIP-39 24-word recovery with locally encrypted entropy. Old 32-byte raw-seed wallets remain intact and are clearly labeled as having NO mnemonic.
- Add `wallet-info`, `wallet-verify`, `wallet-recovery`, `wallet-restore`, `wallet-funding`, and optional `wallet-backup` commands.
- Show private-key storage locations without exporting keys; never put backups in web directories or Git.
- Move the faucet link out of generic deploy/setup prompts into Stage H wallet funding.
- Preserve known pristine existing issuer modules with local backups; never overwrite modified modules automatically.
- Add offline tests for wallet stage and safe read-only wallet actions. BIP-39 SDK and live Preview acceptance are still pending.


## v2.1.4 — Express, visible approval and funding guidance (6 December 2026)

- Add one-key Express workflow A–G with safe defaults and explicit deployment pause at H.
- Add visible numeric 1/0 approval for Preview deploy/mint/transfer; preserve separate wallet password concealment.
- Show public issuer funding address and official Preview tNIGHT faucet, plus DUST registration guidance.
- Add bounded, actionable wallet synchronization status/error reporting and COXY_DEBUG diagnostics.
- Add PowerShell -Express support for Windows WSL2.
- Preserve existing vault and compiled files; back up known original 2.1.3 modules on controlled migration.
- Extend offline tests for Express, cancellation, wallet-missing guards and prompts.
- Do not claim live Preview deployment success without independent confirmation.


## v2.1.3 — A–H staged student onboarding and compiled-folder explorer (6 December 2026)

- Added exact welcome messages and a safe `1 start / 0 exit` screen before any prerequisite check.
- Introduced A–H guided student stages with a progress bar after each finished stage.
- Added workspace selection (default `~/midnight/issuer-app`, alternate `~/midnight/coxy-app`, or a custom absolute path), always showing explicit source and compiled paths and remembering the path locally in ignored `.coxy-workspace`.
- Added `coxy-issuer.sh artifacts NAME [--open code|xdg-open|explorer.exe|FILE_MANAGER]` to locate, list and open generated contract files.
- Added **8. Open compiled files directory** and **9. A–H guided course** to the existing menu without removing other options.
- Made optional source editing follow compilation and trigger recompile.
- Kept Preview deployment explicitly authorized and never marked complete without an independent SDK indexer confirmation.
- Added offline pseudo-TTY tests for welcome, exit, stages, progress, source/build directories, editor/folder integration and no unauthorized deployment.
- No Node wallet, cryptographic proof assets, or Midnight SDK integrations were replaced.

## v2.1.2 - Student contract editor selection

- After compiling a new template through the guided menu, offer to open its actual `.compact` source in VS Code or another installed editor.
- Add guided menu option 7 to edit an existing contract without recompiling.
- Add `edit NAME` and `edit NAME --editor EXECUTABLE` CLI commands, plus `npm run edit -- NAME`.
- Provide WSL2 VS Code integration guidance and terminal editor instructions.
- Never execute arbitrary shell command strings or install editors without consent.
- Preserve wallet secrets, compiled artifacts and explicit deploy transaction safeguards.
- Add offline pseudo-terminal editor selection and security regression tests.

## v2.1.1 — Interactive student menu fix

- Fix option 1 returning immediately to the menu: it now allows students to pick a numbered template and creates/compiles it.
- Protects existing student contracts from overwrites, validates contract names, and supports returning with 0.
- Shows source/artifact locations and explicitly distinguishes compilation from deployment.
- Adds a simulated-terminal regression test for the actual menu flow.


## v2.1.0 (2026-12-06) - Student bootstrap and templated development

- Added guided `start.sh` for Linux and Windows WSL2 launcher `start.ps1`.
- Added prerequisite installation and version verification for Git, curl, Node/npm, Compact 0.37 and optional Docker/Compose.
- Added five educational Compact templates and `templates`, `new NAME --template KIND` commands.
- Added isolated compiled outputs, existing-artifact rollback and source/version validation.
- Added experimental `deploy NAME --execute` for unchanged witness-free classroom templates only, with an explicit approval and durable pending marker.
- Added compatible-upstream guard for the official local Hello World Docker example; known stale upstream dependencies fail visibly.
- Added Dockerfile/Compose (compilation and local proof server only) and an unlocked Nix dev shell draft; both need fresh-platform acceptance and supply-chain pinning.
- Prepared npm CLI package, offline CI workflow, and a disabled npm trusted-publish example.
- Added full beginner tutorial, maintainer publication guide, security notes and a test plan.
- **No npm/GitHub publication or live Preview deployment was performed.**

## v2.0.1 (2026-12-06)

- Added per-name Compact compiler, WSL launcher, beginner checker and offline tests.

### Release candidate QA and upgrade migration

- Added a `START-HERE.txt` quickstart for students using Linux and Windows.
- npm tarball smoke-tested offline; the command-line `templates` and `--help` commands execute from an isolated package installation.
- Existing unmodified v2.0.1 issuer-engine bridges are backed up and migrated; locally edited bridges are preserved instead of overwritten.
- Windows WSL launcher now passes the project directory as a separate argument, avoiding unsafe shell interpolation of folder paths.

### v2.1.7 — Three-attempt wallet unlock and registration messaging
- Allow up to three local password attempts for wallet sync, readiness, recovery display, verification, DUST registration and deployment; no retries for malformed vault metadata or cancelled input.
- Distinguish a locked wallet from network/DUST readiness failures; do not offer registration when the wallet did not unlock or sync.
- Keep raw passwords out of logs; preserve existing encrypted wallets, seeds, deployment guards, and transaction semantics.
- Migrate only exact-checksum stock v2.1.6 issuer modules when running `setup`.
