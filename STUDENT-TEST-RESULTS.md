## v2.1.8 funding-display verification

- PASS: 30 offline assertions for exact STAR/SPECK formatting, correct native NIGHT balance, unrelated-token exclusion, UTXO registration counts, public address/balance layout and transport-warning classification.
- PASS: full offline regression suite (Bash and JS syntax, wallet retry safeguards, Guided/Express stages, compiled artifact menus).
- UNVERIFIED: live Wallet SDK synced balance on a funded Preview wallet and full on-chain student deployment.

## v2.1.7 wallet-first acceptance (offline)

- PASS: wallet metadata alone never marks the wallet as ready for Preview deployment.
- PASS: no DUST => Stage I is blocked and no deployment prompt is offered.
- PASS: wallet-ready is a read-only check with no transaction broadcast.
- PASS: restart after faucet via `start.sh --resume NAME` skips A-G without recompilation.
- PASS: numeric visible `1. DEPLOY NAME` / `0. Cancel` confirmation.
- PASS: ordinary student SDK wallet loading no longer requires unrelated issuer compile artifacts.
- NOT VERIFIED: real Preview sync, DUST confirmation, on-chain deployment or Windows WSL UI.

# v2.1.3 staged onboarding — offline verification

- PASS: initial `0` exit makes no file changes or prerequisite calls.
- PASS: `1` launches the A–H student stages, with accurate 7/8 progress when Preview is not deployed.
- PASS: new workspace paths with spaces are handled; sources and compiled directories are shown separately.
- PASS: built `managed/NAME` artifacts are located and opened via mock VS Code or Windows Explorer.
- PASS: invalid/missing paths are rejected; deployment never occurs by default.
- PASS: existing CLI suites (issuer, compilation, guided picker, editor) preserved.

These tests simulate the compiler, Linux file manager, wallet and deployment actions. Live Preview deployment, fresh Windows WSL, and real GUI launching remain **unverified**.

# Coxy Midnight Developer Toolkit v2.1.0 - test evidence (2026-12-06)

## Passed in the release-building container

- **109 offline assertions PASS:** 51 inherited issuer assertions, 22 compiler CLI assertions, and 36 v2.1.0 student assertions.
- Bash syntax and Node.js module syntax checks PASS.
- `npm pack` generated a release tarball and dry-run metadata for 42 included files; key lesson files and the CLI entrypoint are present.
- The npm tarball was installed **offline into an isolated test prefix**. Its `coxy-midnight templates` and `--help` commands returned the expected results. The test environment uses a synthetic non-root `id` response because the build container runs as root; it is not a fresh real-user acceptance test.
- The package file list contains none of the known wallet-vault, `.env`, private-state, or mnemonic path patterns.
- The ZIP was checked for extraction integrity and its bundled test suite was rerun from a fresh extracted directory.

## Not verified: mandatory before students rely on deployment

- Real Compact 0.37.0 compilation for **each** of the five templates; offline compiler tests use a fake compiler, so source-level compatibility remains unverified.
- Fresh Ubuntu install with `sudo` and network package retrieval; Windows 10/11 + WSL2 + Docker Desktop on a student computer.
- Full Docker image build, Nix devShell evaluation, full local Midnight node/indexer, and official Hello World on-chain deployment. The upstream sample currently advertises older SDK versions and the toolkit blocks it.
- Any funded Midnight Preview deployment, mint or transfer. Test issuer-wallet provider bridges and save independently verified public receipts first.
- GitHub or npm **publication**. The tarball is locally built; maintainers must claim and publish the package under a trusted account.

See `docs/TESTING.md` for the complete fresh-student acceptance matrix.

## v2.1.2 editor workflow acceptance (2026-12-06)

- PASS: 21 offline editor assertions using a mock VS Code command and pseudo-TTY (where available).
- PASS: Editor CLI rejects shell metacharacters, invalid contract paths, missing files, and failed editor process.
- PASS: Existing build stays unchanged when simply reopening its source.
- PENDING: Real VS Code GUI launch on Ubuntu Linux and Windows WSL2.
- PENDING: Real student edit/save/recompile acceptance on both platforms.


## v2.1.5 wallet stage (offline)

- PASS: separate wallet Stage H before Preview deployment Stage I; progress 9 stages.
- PASS: existing encrypted wallet recognized, source files untouched, public address and faucet only from wallet stage.
- PASS: legacy raw-seed wallets identified as having no BIP-39 recovery phrase.
- PASS: optional encrypted backup safe path, no overwrite, file permissions 0600, symlink refusal.
- PASS: simulated student Guided and Express journeys and numeric deployment guard.
- PENDING: real SDK 2.0.1 + @scure/bip39 2.4.0 mnemonic derivation, new wallet restore, encrypted vault unlock, Preview synchronization, DUST and live deployment. No production-ready security claim.
