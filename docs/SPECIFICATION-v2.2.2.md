# Coxy Midnight Developer Toolkit v2.2.2
## Technical Specification, Architecture and Acceptance Criteria

**Edition:** v2.2.2 verified feature baseline · v2.2.3 desktop/distribution addendum\
**Date:** 6 December 2026 · **Network target:** Midnight Preview, Ledger 9\
**Classification:** Open-source educational development tool · **License:** MIT (subject to maintainer approval)\
**Status:** Preview classroom deployment and state read reported successful; live Hello World state-changing interaction remains a separate acceptance test.

> **Purpose.** Provide a beginner-friendly, secure, locally owned developer environment for writing Compact smart contracts, compiling proofs, creating and funding a Preview wallet, deploying, inspecting deployed state, and safely interacting with contracts. The CLI, YAD desktop, Docker and Nix routes share one documented workflow rather than independent wallet implementations.

## Table of contents

1. [🎯 Purpose, vision and objectives](#1--purpose-vision-and-objectives)
2. [🧭 Scope and non-goals](#2--scope-and-non-goals)
3. [🏗️ Architecture and component diagram](#3--architecture-and-component-diagram)
4. [🧩 Functional requirements and course stages](#4--functional-requirements-and-course-stages)
5. [🖥️ Interfaces: CLI, desktop and package launchers](#5--interfaces-cli-desktop-and-package-launchers)
6. [🔐 Wallet, signing and transaction protocol](#6--wallet-signing-and-transaction-protocol)
7. [📦 Repository structure, dependencies and installation](#7--repository-structure-dependencies-and-installation)
8. [🐳 Docker and ❄️ Nix distribution models](#8--docker-and--nix-distribution-models)
9. [🛡️ Security model and failure handling](#9--security-model-and-failure-handling)
10. [🧪 Quality assurance and acceptance](#10--quality-assurance-and-acceptance)
11. [🚀 GitHub, npm and release governance](#11--github-npm-and-release-governance)
12. [📚 Glossary and references](#12--glossary-and-references)

---

## 1. 🎯 Purpose, vision and objectives

### 1.1 Aim

Coxy Midnight enables new developers to complete an end-to-end Midnight Preview contract journey without having to design their own transaction-provider stack or understand cryptographic build artifacts at the start of their training. It remains a **locally executed** program, not a hosted key-custody service.

### 1.2 Measurable objectives

1. **Reduce setup friction:** detect tool availability; explain and, on supported Ubuntu/Debian systems, offer to install missing utilities, Node and Compact with approval. Detect Docker and guide WSL integration rather than silently escalating privilege.
2. **Teach real Compact:** supply five readable templates and generate real compiler output including contract JS, verifier/prover files and ZKIR.
3. **Preserve continuity:** resume the last incomplete learning stage and select compiled/deployed contracts by number without redoing earlier operations.
4. **Protect student assets:** encrypt local wallets; never collect recovery material through the GUI; require independently verified network state and visible 1/0 authorization for transactions.
5. **Expose accurate readiness:** report a synchronized tNIGHT balance, NIGHT UTXO registration, DUST availability, unknown submission status and transient RPC failures distinctly.
6. **Verify blockchain outcomes:** do not equate successful compilation or submission with confirmed deployment; independently query public state and record a receipt.
7. **Support diverse developer preferences:** Bash, desktop YAD, local npm command, Docker CLI and Nix devShell without spawning divergent application logic.
8. **Remain maintainable:** pinned dependency ranges, readable inline comments, tests, release checks, modular interfaces and reproducible release governance.

### 1.3 Intended audiences

Beginning developers, students, facilitators, advanced CLI/Nix users and maintainers. The five starter contracts are educational examples, **not audited production financial contracts**.

## 2. 🧭 Scope and non-goals

### 2.1 Delivered capability (v2.2.2 baseline)

- Guided and Express learning modes; saved course checkpoints; numbered Command Center.
- Hello, Counter, Vote, Escrow, Auction **classroom templates** and Compact 0.37.0 compilation.
- Generated artifact inspection and source editing through shell or desktop.
- Legacy encrypted 32-byte raw-seed wallet compatibility and new 24-word BIP-39 wallet format for newly created wallets. Legacy wallets **do not have a reconstructible 24-word phrase**.
- Preview faucet instructions; SDK verified public unshielded tNIGHT balance; DUST state classification and registration workflow.
- Preview deployment, indexer verification and durable pending-deployment guard.
- Read-only public-state inspection for all five templates; state-changing Hello `storeMessage` only, with confirmation checks, pending-call guard and verified receipts.

### 2.2 Distribution addendum (v2.2.3)

A dedicated local **YAD contract-interaction window** adds visual access to state inspection, transaction status, receipts, reconciliation and terminal-delegated Hello call. The Docker CLI and Nix devShell packaging and CI templates are improved. These wrappers **do not** change the underlying v2.2.2 contract semantics.

### 2.3 Explicit non-goals

No production token custody, secure escrow, auction payment settlement, permissioned voting or one-person-one-vote guarantees; no automatic submission; no Midnight Mainnet readiness claim; no local node/indexer in the Docker image; no cPanel Studio application in this release. Interactive operation of Counter/Vote/Escrow/Auction circuits remains future work.

## 3. 🏗️ Architecture and component diagram

### 3.1 Component relationships

```mermaid
flowchart TD
  U[Developer / student] --> M{Choose interface}
  M --> B[Bash CLI and Command Center]
  M --> G[YAD Desktop GUI]
  M --> N[npm launcher / Nix shell / Docker CLI]
  G --> B
  N --> B
  B --> C[Compact compiler 0.37.0]
  C --> A[managed/NAME artifacts]
  B --> W[Encrypted local wallet and private state]
  B --> I[Midnight.js provider adapter]
  A --> I
  W --> I
  I --> P[Local proof server 9.0.2]
  I --> X[Preview RPC and public indexer]
  X --> R[Verified state + transaction receipt]
```

**Trust boundary:** wallet vault, signer and contract private state remain in local user-controlled storage. Public state reads use the indexer; a state-changing call requires a locally unlocked signer, proving, fee balancing and separate numerical approval. YAD **does not** collect a seed phrase or sign transactions.

### 3.2 Data and storage paths

| Data | Default location | Sensitivity |
|---|---|---|
| Toolkit source | Git checkout or npm package directory | Public |
| Contract `.compact` sources | `~/midnight/issuer-app/contract/` | Developer-owned |
| Generated build | `~/midnight/issuer-app/managed/NAME/` | Version-sensitive proving artifacts |
| Deployment metadata | `~/midnight/issuer-app/student-deployments/` | Public addresses and identifiers |
| Interaction receipts | `~/midnight/issuer-app/student-interactions/NAME/` | Public identifiers and hashes |
| Encrypted issuer wallet | `~/.local/share/coxy-midnight-issuer/preview/wallet.enc.json` | **Sensitive** |
| Contract private-state store | `~/.local/share/coxy-midnight-issuer/preview/contract-private-state/` | **Sensitive** |
| Durable deploy and call guards | Same private Preview directory | Security-critical status |
| Course checkpoint | `~/.local/state/coxy-midnight-toolkit/student-session.json` | Non-secret metadata |

The paths may be configured by the toolkit environment; backups must cover both encrypted wallet and contract private state. Never move private directories into `public_html` or commit them to Git.

### 3.3 Request-to-verification sequence

```mermaid
sequenceDiagram
  participant S as Student
  participant C as CLI / YAD
  participant W as Local wallet
  participant P as Proof server
  participant M as Preview network
  participant I as Public indexer
  S->>C: Select call to storeMessage
  C->>I: Read current public ledger state
  C->>W: Verify DUST readiness
  C->>S: Show public input + fee warnings, ask 1/0
  S->>C: Enter 1 (explicit approval)
  C->>W: Unlock locally + prepare transaction
  C->>P: Generate execution proof
  C->>M: Submit transaction
  C->>I: Independently verify transaction outcome
  C->>I: Read updated public ledger message
  alt Transaction and state confirmed
    C->>S: Verified receipt, release pending guard
  else RPC uncertain or mismatch
    C->>S: Remain pending; do not resubmit
  end
```

## 4. 🧩 Functional requirements and course stages

### 4.1 Nine-stage learning flow

| Stage | Requirement | Safe completion condition |
|---|---|---|
| A · Preflight | Check Git, Node, npm, Compact, Docker | Versions detected or explicitly reported missing |
| B · Workspace | Choose reusable Linux/WSL directory | Valid path outside public hosting |
| C · Template | Select one of five examples | Choice saved in non-secret checkpoint |
| D · Source | Create/reuse named `.compact` file | Source exists; `0` pauses and saves |
| E · Compile | Build with compatible Compact | Expected generated artifacts exist |
| F · Inspect | Identify source and managed output | Source/build paths clearly displayed |
| G · Edit | Review optional editor changes | Recompile after source modifications |
| H · Wallet | Create/select, fund, register, sync | Wallet verified and DUST ready; no auto submit |
| I · Deploy | Prove, balance, submit, verify | **Independent chain state read confirmed** |

The **Express** route automates safe A–G defaults only; wallet setup, registration, deployment and contract calls always require user authorization.

### 4.2 Resume invariants

- `bash start.sh --resume` resumes the saved stage; `bash start.sh --resume NAME` resumes an existing compiled contract at H/I.
- The numbered menu lists valid contracts without requiring name typing.
- A saved stage never contains wallet passwords, seed phrases or private state.
- A restart/new lesson does not delete contracts, wallet vaults, pending guards, or on-chain receipts.

### 4.3 Readiness states

`NIGHT_UNREGISTERED`, `REGISTRATION_STATUS_UNKNOWN`, `RPC_DISCONNECTED`, `DUST_ACCRUAL_PENDING`, and `DUST_READY` are distinct states. A zero DUST balance must not be described as deployed; an uncertain transaction must not be retried merely because a WebSocket disconnected.

### 4.4 Post-deployment interaction

- `contract-state NAME` reads public ledger state without wallet unlock or submission.
- `contract-call NAME` supports the unmodified classroom Hello World `storeMessage` circuit; asks for a **public** message and separate approval.
- `interaction-status NAME`, `interaction-history NAME`, and `interaction-reconcile NAME` are non-submitting diagnostic actions.
- A guarded call becomes **verified** only after the Preview indexer confirms the transaction and the decoded on-chain state matches the intended public message.
- A malformed, changed or inconsistent compiled build must not be silently attached to a prior deployment.

## 5. 🖥️ Interfaces: CLI, desktop and package launchers

### 5.1 Bash command surface

```bash
bash start.sh                # Guided welcome
bash start.sh --menu         # Numbered Command Center
bash start.sh --resume       # Last saved unfinished stage
bash start.sh --resume NAME  # Existing compiled contract, wallet/deployment
bash start.sh --new          # New course, wallet and builds preserved
bash start.sh --express      # Safe automatic course stages A-G
bash start.sh --check        # Read-only prerequisites
bash start.sh --install-only # Offered installations, no transaction
bash start.sh --gui          # YAD desktop on Linux / WSLg
bash start.sh --interact     # Distribution addendum: deployed-contract desktop
```

Direct advanced commands run through `bash ./coxy-issuer.sh`: `wallet-ready`, `registration-status`, `register-dust --execute`, `contract-state NAME`, `contract-call NAME`, `interaction-status NAME`, `interaction-history NAME`, `interaction-reconcile NAME`, `upgrade-local`.

### 5.2 YAD desktop design

The desktop shell uses `gui.sh`; the deployed-contract window uses `gui/interaction.sh`. It supports creation, compile progress, editor/file-manager integration and one-click navigation. Public reads may display their output in a `yad --text-info` viewer. State-changing calls launch a **separate local terminal** using an allowlisted command with correctly quoted arguments; YAD itself does not handle signing secrets.

### 5.3 npm launcher

`coxy-midnight` is a thin Bash proxy. It does not bundle the full issuer SDK in the global installation. Node/npm and Linux/WSL remain prerequisites. Package publishing must not be confused with a completed runtime acceptance test.

## 6. 🔐 Wallet, signing and transaction protocol

1. **Creation:** local encrypted wallet with a strong user password; legacy raw-seed and new BIP-39 formats are handled distinctly.
2. **Funding:** show the *public unshielded Preview address* and testnet faucet. Never reveal seeds to a faucet.
3. **Synchronization:** SDK state must report a verified native NIGHT token balance; UTXO counts are not currency amounts.
4. **DUST registration:** require explicit approval; register native NIGHT UTXOs only and journal unresolved submissions.
5. **Deployment/circuit calls:** fee readiness is required but is not a promise that the exact fee can be covered; users approve separately and a pending guard is written before possible submission.
6. **Independent verification:** public indexer transaction status plus decoded contract state; never infer success solely from an SDK promise.
7. **Recovery:** use backups; no automated deletion of pending guards to force retry.

**Critical limitation:** the Hello World contract is permissionless and stores public text. It is intended for classroom demonstrations only. The Vote/Escrow/Auction sample contracts are not production-safe.

## 7. 📦 Repository structure, dependencies and installation

### 7.1 Primary source modules

- `start.sh`, `scripts/student-journey.sh`, `scripts/command-menu.sh`: course, resume and numbered navigation.
- `coxy-issuer.sh`, `lib/setup-legacy-v1.sh`: workspace provisioning, compilation and wallet-related command dispatch.
- `modules/issuer-engine.mjs`, `modules/student-deploy.mjs`: SDK provider and deployment integration.
- `modules/student-interact.mjs`, `modules/student-interaction-core.mjs`: read/write/reconcile logic and guards.
- `modules/wallet-ready.mjs`, `modules/registration-state.mjs`: funding/registration diagnostics.
- `gui.sh`, `gui/interaction.sh`, `gui/terminal-action.sh`: GTK desktop and secure terminal boundary.
- `templates/`: five example sources; `tests/`: automated offline assertions.
- `Dockerfile`, `compose.yaml`, `flake.nix`, `.github/workflows/`: distribution tooling.

### 7.2 Compatibility pins (Preview Ledger 9)

| Component | Baseline |
|---|---|
| Compact compiler | 0.37.0 / language 0.29.0 |
| Compact runtime | 0.22.0 |
| Midnight.js | 6.0.0 |
| Wallet SDK | 2.0.1 |
| Proof server | 9.0.2 |
| Node.js | 22.12+ or 24 LTS (toolkit prefers 24) |
| Docker | Engine + Compose v2, when used |
| YAD | Optional GTK desktop utility |

Use the official Midnight support matrix before updating protocol dependencies. Dependencies are installed into the student workspace in pinned versions, not embedded in the global npm CLI.

### 7.3 Installer behavior

Preflight **checks** Git, curl, tar, unzip, checksum tools, Node/npm, Compact and (when requested) Docker. On Ubuntu/Debian it **offers**, with user consent, to install missing utilities, a checksum-verified Node 24 archive and Compact 0.37.0. Docker may require OS package administration or Windows Docker Desktop integration. **YAD is separate**: `bash gui.sh --install-yad` offers `apt` installation; it is not installed by an ordinary CLI precheck. Nix itself and WSL2 are host prerequisites and are not installed by the Bash course. Do not claim every host is fully automated.

## 8. 🐳 Docker and ❄️ Nix distribution models

### 8.1 Docker Compose

The `toolkit` service uses an unprivileged Node 24 image, Compact 0.37.0 and isolated named volumes for work, wallet/private state and course progress. The optional `proof-server` service uses `midnightntwrk/proof-server:9.0.2` and communicates with the toolkit at `http://proof-server:6300`. No chain node/indexer is included. Docker Engine/Compose and network access must exist on the host; YAD is not part of the container UI.

**Current release caveat:** an external installer is fetched during the image build and the base image is not digest-pinned. A production reproducible build requires a reviewed installer SHA256 and image digest. Docker build and live wallet/Preview operations are **not** acceptance-tested in this environment.

### 8.2 Nix developer shell

The flake supplies Node 24, Git, Bash, curl, YAD, Docker CLI and utilities for the developer environment. It does not configure the Docker daemon or package the proprietary/externally installed Compact compiler as a Nix derivation. `nix flake lock` must be run, reviewed and committed for an adequately pinned Nix distribution. This environment has no Nix runtime to verify evaluation; treat the flake as **prepared but unverified** until tested.

## 9. 🛡️ Security model and failure handling

| Threat | Control or invariant |
|---|---|
| Seed/private key exposure | Encrypted vault outside Git; terminal-only passwords; no GUI secret fields |
| Public-ledger data disclosure | Explicit warning: messages are PUBLIC; no recovery data in contract inputs |
| Accidental transaction submission | Two separate safety gates and visible `1/0`; blank means cancel |
| RPC disconnect after broadcast | Durable pending guard + status/reconcile; never blind retry |
| Build/source mismatch | Verify source hash, compiler metadata and deployment record |
| Symlink/path traversal | Validate contract names and paths; refuse unsafe symlink targets |
| Repeated setup overwriting fixes | Backups, module export checks, explicit `upgrade-local` |
| Container compromise | Run non-root, isolate volumes; never bake wallet files into images |
| Package supply-chain attack | Audit dependency versions, sign/tag releases, use npm Trusted Publishing |

No classroom contract may be described as securing live finances or identity without separate audit, property-based tests and ledger conformance.

## 10. 🧪 Quality assurance and acceptance

### 10.1 Offline test expectations

Run `npm test`; the test runner verifies Bash syntax, Node module parsing and multiple simulated user journeys, wallet unlock retries, registration status, interaction guards, receipt semantics, YAD mock UI, CLI and resume logic. Use `bash scripts/release-verify.sh` before preparing a release.

### 10.2 Live acceptance gates

1. Fresh Ubuntu install confirms all dependencies and genuine Compact compilation.
2. YAD desktop launches and can create/edit/compile/inspect without wallet disclosure.
3. Fund Preview wallet, verify balance, register NIGHT, confirm DUST.
4. Deploy Hello, independently confirm address/state.
5. Read state; submit authorized `storeMessage`; confirm on-chain updated value and verified receipt.
6. Induce/recover from RPC timeout without duplicate submission.
7. Docker image/Compose start and named-volume persistence verified on Linux/WSL2.
8. Nix shell evaluates from committed `flake.lock`; `nix develop` and CLI launch verified.
9. GitHub Actions and npm provenance checked against actual public GitHub/npm pages after publication.

**Evidence distinction:** a previous real Preview deployment of `my-hello-five` and contract-state read were reported successful. Tests for the new distribution wrappers are offline. A live Hello `storeMessage` call and Docker/Nix acceptance are separate evidence requirements.

## 11. 🚀 GitHub, npm and release governance

Repository ownership and npm namespace must be chosen by the maintainers. The linked GitHub connection did not expose a writable repository during preparation, and there is no npm publishing connection; therefore this candidate is **not yet published online**. Source tree, Git bundle, npm tarball and workflows can be transferred to the authorized account for the final push and publication. Refer to `docs/PUBLISHING-v2.2.3.md`.

Preferred npm path: configure the exact GitHub repository and workflow in npm **Trusted Publishing (OIDC)** and manually invoke `publish.yml`. This avoids copying long-lived npm credentials. Initial publication and package-name ownership still require a maintainer. A GitHub release tag should match the npm package version; preserve SHA256 checksums and offline acceptance reports.

## 12. 📚 Glossary and references

| Term | Definition |
|---|---|
| Compact | Midnight's programming language/compiler for ZK smart contracts |
| Circuit | A callable contract operation |
| Ledger | Public chain state; not a private local file |
| ZKIR | Intermediate representation used to generate ZK proofs |
| Prover key | Artifact used to generate a circuit proof |
| Verifier key | Artifact used to verify a circuit proof |
| NIGHT/tNIGHT | Midnight network token / Preview test token |
| DUST/tDUST | Resource used to pay transaction fees / Preview representation |
| UTXO | Unspent transaction output |
| Preview | Test network, not Mainnet |
| RPC | Remote procedure call endpoint for blockchain interactions |
| Indexer | Service exposing chain transaction and contract-state information |
| Wallet vault | Local encrypted seed/entropy storage |
| Private state | Local contract-specific private witness/state material |
| Pending guard | Local fail-closed record preventing blind repeated submissions |
| BIP-39 | Word-based mnemonic standard; only new wallet format supports it |
| YAD | Yet Another Dialog, GTK interface utility used by the desktop UI |
| WSL2/WSLg | Windows Subsystem for Linux and its graphical Linux integration |
| Compose | Docker configuration for related services and persistent volumes |
| Nix flake | Declarative development environment and optional package wrapper |
| OIDC | OpenID Connect; short-lived identity-based CI publishing authentication |
| CLI | Command-line interface |

### Official references

1. Midnight network release compatibility: https://docs.midnight.network/relnotes/overview
2. Compact 0.37.0 releases: https://github.com/midnightntwrk/compact/releases
3. Midnight developer guides: https://docs.midnight.network/guides
4. YAD Guide: https://yad-guide.ingk.se/
5. Nix flakes: https://nix.dev/concepts/flakes
6. Docker Compose: https://docs.docker.com/compose/
7. npm trusted publishing: https://docs.npmjs.com/trusted-publishers/
8. Toolkit-specific upgrade: [`UPGRADE-v2.2.2.md`](../UPGRADE-v2.2.2.md)
9. Source diagnostics: [`docs/COMPATIBILITY.md`](COMPATIBILITY.md)

---

*Maintainer note: no recovery phrases, signing keys, wallet vaults or database credentials belong in published documentation or examples.*
