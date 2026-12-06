# Coxy Midnight Developer Toolkit v2.2.2
## Beginner User Manual — CLI, YAD Desktop, Docker and Nix

**Edition:** v2.2.2 verified-feature tutorial with v2.2.3 distribution additions\
**Updated:** 6 December 2026 · **Target:** Midnight Preview (testnet) · **Audience:** New developers and facilitators

> **Welcome!** This manual starts from a fresh computer and finishes with reading and changing public state in a real deployed Midnight contract. It explains the numbered Bash interface, the YAD graphical app, Docker and Nix, including the choices that deliberately require approval. Follow one route at a time. You never have to send a recovery phrase or password to anyone.

## Table of contents

1. [🚀 What you will learn](#1--what-you-will-learn)
2. [💻 Hardware and supported operating systems](#2--hardware-and-supported-operating-systems)
3. [🧰 Software and what the toolkit installs](#3--software-and-what-the-toolkit-installs)
4. [📥 Obtain, extract and verify the toolkit](#4--obtain-extract-and-verify-the-toolkit)
5. [🐧 First launch on Ubuntu](#5--first-launch-on-ubuntu)
6. [🪟 Windows with WSL2 and WSLg](#6--windows-with-wsl2-and-wslg)
7. [🧭 The nine learning stages A–I](#7--the-nine-learning-stages-ai)
8. [⌨️ The numbered Command Center](#8--the-numbered-command-center)
9. [🖱️ YAD graphical desktop](#9--yad-graphical-desktop)
10. [📝 Create, edit, compile and inspect](#10--create-edit-compile-and-inspect)
11. [🔐 Create and protect a Preview wallet](#11--create-and-protect-a-preview-wallet)
12. [🌙 Fund tNIGHT and register DUST](#12--fund-tnight-and-register-dust)
13. [🚢 Deploy and verify a contract](#13--deploy-and-verify-a-contract)
14. [🔎 Interact with a deployed contract](#14--interact-with-a-deployed-contract)
15. [🔁 Resume, branch, cancel and restart](#15--resume-branch-cancel-and-restart)
16. [🐳 Docker installation and daily use](#16--docker-installation-and-daily-use)
17. [❄️ Nix / NixOS daily use](#17--nix--nixos-daily-use)
18. [🛠️ Troubleshooting, backups and security](#18--troubleshooting-backups-and-security)
19. [📦 GitHub/npm installation and updates](#19--githubnpm-installation-and-updates)
20. [📖 Glossary and official references](#20--glossary-and-official-references)

---

## 1. 🚀 What you will learn

After completing this guide, you should be able to create a Compact source file, compile it into verifier/prover artifacts, create or select an encrypted wallet, request testnet NIGHT, register NIGHT for DUST, deploy to Preview, read the contract's public state and perform one approved Hello World state change. You can work through the CLI or YAD windows; Docker/Nix users can use the same core toolkit.

**Safety expectation:** the training contracts are examples, not audited DeFi applications. The Hello public message can be overwritten by anyone with the correct calling tools. Never store personal information or passwords in it.

## 2. 💻 Hardware and supported operating systems

### 2.1 Suggested learning hardware

| Component | Basic learning machine | More comfortable for proving/compiling |
|---|---|---|
| CPU | Recent 64-bit x86 processor, 2+ cores | x86-64, 4–8+ cores |
| Memory | **8 GB RAM suggested** | **16 GB or more** |
| Free disk | **15 GB suggested** | **30 GB or more** for multiple projects/images |
| Connectivity | Stable internet for packages and Preview RPC | Wired/consistent broadband useful for sync |
| Display | Terminal; GUI optional | 1366×768 or higher for YAD and code editor |
| Backup | External encrypted media | Separate verified encrypted backup device |

These are **practical recommendations**, not official Midnight minimum hardware specifications. Heavy proving may require more resources.

### 2.2 Supported systems

- **Preferred:** Ubuntu 22.04/24.04 or Debian-based Linux on x86-64 with normal user permissions.
- **Windows:** Windows 10/11 using Ubuntu in **WSL2**. Desktop YAD needs **WSLg**/a working display; Docker Desktop WSL integration is required for Docker use.
- **NixOS/Linux with Nix:** supported as a *development-shell approach*, with host toolchain checks and some manual setup.
- **macOS / native Windows Compact:** **not an accepted native installation target** for this toolkit.
- **Linux ARM64:** Node may be available but Compact 0.37.0 platform support must be verified; do not assume this package is production-compatible.

## 3. 🧰 Software and what the toolkit installs

| Tool | Purpose | Automatic? |
|---|---|---|
| Bash | Main student interface | Must already be available on Linux/WSL |
| Git | Source control and updates | Ubuntu preflight can offer `apt` installation |
| curl, tar, unzip, xz, checksum tools | Downloads and verification | Ubuntu preflight can offer `apt` installation |
| Node.js 24 and npm | Midnight SDK and CLI helper | Ubuntu preflight offers verified Node 24 archive if absent |
| Compact 0.37.0 | Compile `.compact` sources | Installer downloaded; explicit approval to execute |
| Docker Engine + Compose v2 | Optional proof server and container workflow | Linux assisted installation; WSL2 requires Docker Desktop setup |
| YAD | Graphical desktop windows | **Separate** `bash gui.sh --install-yad` option |
| VS Code or other editor | Edit contract files | User-provided; Nano works without GUI |
| Nix | Declarative developer shell | Must be installed separately |
| Midnight SDK libraries | Wallet, transaction and indexer interactions | Pinned packages installed in the **issuer workspace** |

**Important distinction:** a normal `bash start.sh --check` checks dependencies without installing them. `bash start.sh --install-only` requests installation approvals and does **not** deploy or sign transactions. `bash start.sh` enters the guided lesson. Do not run the program as root.

## 4. 📥 Obtain, extract and verify the toolkit

**Before an official repository exists:** use the supplied ZIP and check its accompanying SHA256 file. The toolkit is not yet verified as live on GitHub/npm simply because publishing scripts exist. After the maintainers publish it, use the real release URL on their GitHub page—not example placeholders.

To inspect the source after extracting a release ZIP:

```bash
cd ~/Downloads
unzip Coxy-Midnight-Toolkit-*.zip
# Enter the extracted coxy-midnight-developer-toolkit source folder:
cd Coxy-Midnight-Toolkit-*/coxy-midnight-developer-toolkit
ls start.sh coxy-issuer.sh package.json
```

If your ZIP includes `SHA256SUMS-RELEASE.txt`, verify it **from the folder containing the named files**, e.g. `sha256sum -c SHA256SUMS-RELEASE.txt`. Never extract an untrusted archive using `sudo` and never copy a wallet vault into the source checkout.

## 5. 🐧 First launch on Ubuntu

1. Open **Terminal** as your normal user.
2. Navigate to the extracted toolkit directory.
3. Run a read-only check:

   ```bash
   bash start.sh --check
   ```

4. If requirements are missing, run:

   ```bash
   bash start.sh --install-only
   ```

   Review each installer approval, especially `sudo` requests and the official Compact installer. The toolkit can install core tools on supported Ubuntu/Debian machines, but Docker permissions, external downloads and editor setup may still need your action.

5. Open the main menu:

   ```bash
   bash start.sh --menu
   ```

6. For the step-by-step A–I lesson, simply run `bash start.sh` and choose Guided.

At any time, `bash start.sh --help` lists supported launch flags.

## 6. 🪟 Windows with WSL2 and WSLg

1. In Windows PowerShell with suitable administrator rights, install Ubuntu in WSL2:

   ```powershell
   wsl --install -d Ubuntu
   ```

2. Open Ubuntu and establish your Linux user; do not paste its password into chat or course submissions.
3. Install Docker Desktop on Windows if you want proof server/container support; enable **Settings → Resources → WSL Integration → Ubuntu**.
4. Open the toolkit's extracted directory and launch from PowerShell:

   ```powershell
   .\start.ps1
   .\start.ps1 -Gui
   ```

5. Alternatively work inside Ubuntu and run `bash start.sh --menu` or `bash start.sh --gui`.
6. To see GUI windows under WSL, verify the display works: `echo "$DISPLAY"`. If missing, continue with the terminal menu.

**Do not install a random native Windows Compact compiler.** The toolkit runs Compact inside Ubuntu/WSL2.

## 7. 🧭 The nine learning stages A–I

```mermaid
flowchart LR
  A[A Check] --> B[B Workspace] --> C[C Template] --> D[D Source]
  D --> E[E Compile] --> F[F Inspect] --> G[G Edit]
  G --> H[H Wallet + tNIGHT + DUST] --> I[I Deploy + Verify]
```

1. **A: Check tools.** Confirm Node, npm, Compact, Docker and utilities; read explanations for missing dependencies.
2. **B: Workspace.** Choose a local folder. Toolkit source and student workspace are different locations. Default workspace: `~/midnight/issuer-app`.
3. **C: Template.** Choose Hello, Counter, Vote, Escrow or Auction.
4. **D: Source.** Select a short contract name (`my-hello-five`, for example). Enter **0** to pause and save instead of exiting forever.
5. **E: Compile.** Run the real Compact compiler. Errors are not treated as success.
6. **F: Inspect.** Open the `managed/NAME/` folder to see `contract/index.js`, `keys/`, `zkir/` and compiler metadata.
7. **G: Edit.** Optionally open VS Code, Nano or another editor. Save and recompile if changed.
8. **H: Wallet.** Create/select encrypted wallet, back up, fund with tNIGHT, register for DUST and check the SDK state.
9. **I: Deploy.** Review the proposed transaction, select **1** to approve or **0** to cancel, and await independent contract-state verification.

**Express mode** safely automates defaults in A–G. It does not automatically approve DUST registration, deployment or contract interactions.

## 8. ⌨️ The numbered Command Center

Start:

```bash
bash start.sh --menu
```

| Number | Action |
|---|---|
| 1 | Resume a compiled contract (choose name by number) |
| 2 | Check verified wallet tNIGHT/DUST readiness |
| 3 | Check NIGHT registration status |
| 4 | Start NIGHT registration (separate approval) |
| 5 | Resume the last saved learning stage |
| 6 | Start fresh Guided lesson (preserve wallet/builds) |
| 7 | Start fresh Express lesson |
| 8 | Show public funding address and faucet |
| 9 | List student source and compiled contracts |
| 10 | Open YAD desktop interface |
| 11 | Check developer prerequisites |
| 12 | Inspect deployed contract public state |
| 13 | Call Hello `storeMessage` (separate approval) |
| 14 | Check pending interaction status |
| 15 | View verified interaction receipts |
| 16 | Reconcile uncertain interaction (no new transaction) |
| 0 | Exit safely; progress and wallet preserved |

**Example:** If `my-hello-five` is compiled and deployed, choose **12**, then choose its displayed number to read state. Choose **13** only when you intend to submit a PUBLIC message. All ordinary menu choices are visible digits—not hidden case-sensitive phrases.

## 9. 🖱️ YAD graphical desktop

### 9.1 Install and test the GUI

On Ubuntu with a desktop environment:

```bash
bash gui.sh --install-yad
bash gui.sh --check
bash start.sh --gui
```

Alternatively install YAD through Ubuntu packages: `sudo apt update && sudo apt install yad`. The GUI needs a working X11, Wayland or WSLg session; it is not the same as a browser web application.

### 9.2 Desktop functions

The desktop lists Create Contract, Compile, Open Source, Inspect Compiled Files, View Public Funding Address, Wallet Setup, Readiness, Registration Status, DUST Registration and Deploy. It uses the same workspace as Bash. Select a contract through a graphical list, not by typing its name.

### 9.3 Dedicated deployed-contract interaction app (distribution update)

```bash
bash start.sh --interact
# Or in the full YAD desktop choose: Interact with deployed contracts
```

1. Select an existing **recorded** Preview deployment.\
2. Choose **Inspect Public State** to see the current ledger values.\
3. Choose **Call Hello World storeMessage** to open the secure **local terminal**.\
4. Review the operation and, only when ready, approve using `1`; `0` cancels.\
5. Return to **Transaction Status**, **Verified Receipts** or **Reconcile** if necessary.

The YAD text viewer contains public and diagnostic data only. Passwords, recovery words and transaction approval **do not go into YAD forms**.

## 10. 📝 Create, edit, compile and inspect

### 10.1 Beginner Hello World

Choose Guided → Template **1 Hello** → enter `my-hello-first` at Stage D. Follow compilation. A readable teaching example looks like:

```compact
pragma language_version 0.29;
export ledger message: Opaque<"string">;
export circuit storeMessage(newMessage: Opaque<"string">): [] {
  message = disclose(newMessage);
}
```

`disclose` intentionally writes a value to **public** ledger state. Do not use it with sensitive data.

### 10.2 Direct CLI workflow (advanced)

```bash
bash ./coxy-issuer.sh templates
bash ./coxy-issuer.sh new my-hello-first --template hello
bash ./coxy-issuer.sh compile my-hello-first
bash ./coxy-issuer.sh artifacts my-hello-first
bash ./coxy-issuer.sh edit my-hello-first --editor code
```

Inspect separately the source `contract/my-hello-first.compact` and generated `managed/my-hello-first/`. They must not be confused. The generated `keys/*.prover`, `keys/*.verifier` and `zkir/` are *compilation artifacts*, not evidence of on-chain deployment.

### 10.3 Other training templates

- **Counter:** public count example.
- **Vote:** public yes/no count without identity verification or per-person restrictions.
- **Escrow:** state-machine tutorial, not asset custody.
- **Auction:** public increasing bids, not payment settlement.

Only Hello World has a built-in automatic state-changing call in v2.2.2. Other templates have read-only state inspection.

## 11. 🔐 Create and protect a Preview wallet

1. At Stage H choose **Create wallet**, or preserve an existing encrypted wallet.
2. Set a strong local wallet password. The terminal hides password entry; other decisions stay visible.
3. For a **new BIP-39 wallet**, the toolkit can display 24 recovery words privately. Record them securely offline. **Legacy raw-seed wallets have no 24-word phrase.**
4. Make an encrypted vault backup to offline media and separately back up contract-private-state files.
5. Verify the public Preview address, which begins `mn_addr_preview...`.
6. Never send recovery material to a faucet or paste it into a course discussion.

Useful commands:

```bash
bash ./coxy-issuer.sh wallet-init
bash ./coxy-issuer.sh wallet-info
bash ./coxy-issuer.sh wallet-funding
bash ./coxy-issuer.sh wallet-verify
```

**Wallet location:** `~/.local/share/coxy-midnight-issuer/preview/wallet.enc.json`. Contract private state and pending guards are separate files under the private Preview directory. Keep them outside Git, public hosting and unencrypted USB storage.

## 12. 🌙 Fund tNIGHT and register DUST

1. Use option **8** or `wallet-funding` to show the **public unshielded** Preview address.
2. Open the public faucet: https://midnight-tmnight-preview.nethermind.dev/.
3. Request testnet NIGHT at your **public address only**. It may take time to appear.
4. Choose Command Center option **2** (or `bash ./coxy-issuer.sh wallet-ready`). This is **read-only** and should display synchronized `tNIGHT` balance.
5. If NIGHT is unregistered, choose **4**, then separately approve with **1** after reviewing the operation. `0` cancels.
6. Check option **3** (registration status) if a submission is unconfirmed. **Do not blindly repeat a transaction after an RPC disconnect.**
7. Recheck option **2** until DUST is visibly ready. DUST ready indicates availability, not a guaranteed fee estimate.

Direct commands:

```bash
bash ./coxy-issuer.sh wallet-ready
bash ./coxy-issuer.sh register-dust --execute
bash ./coxy-issuer.sh registration-status
```

### Wallet-readiness messages

| Message | What it means / next action |
|---|---|
| `NIGHT_UNREGISTERED` | Native NIGHT detected, registration required; choose registration only once |
| `REGISTRATION_STATUS_UNKNOWN` | Prior transaction uncertain; check read-only status; do not repeat |
| `RPC_DISCONNECTED` | Network interruption; use a deliberate reconnect/check |
| `DUST_ACCRUAL_PENDING` | Registration observed, DUST has not become available yet; wait/recheck |
| `DUST_READY` | Ready for separate contract deployment fee checks and approval |

## 13. 🚢 Deploy and verify a contract

1. Confirm Stage E compilation passed and all required generated files exist.
2. Confirm wallet readiness with option **2**, DUST available and network Preview.
3. Select **1** to resume an existing compiled contract, then pick its number.
4. At Stage I read the estimated fee, contract name and approval prompt. Press **1** only if correct; **0** cancels.
5. Wait for the transaction and public state to be checked independently. A successful submission alone is insufficient.
6. Record the Preview contract address and `CONTRACT_STATE_READ_CONFIRMED` result; back up the wallet and private state.

**Example from the accepted session:** `my-hello-five` was reported deployed and state read confirmed at `1e2e47b5abf1268a253e71d641b11c84e7e4fe60dc784701033c64c1871684fb`. This is a *testnet* address and evidence from one local acceptance, not a guarantee for every user.

## 14. 🔎 Interact with a deployed contract

### 14.1 Read public state (no fee)

Open Command Center **12**, choose the deployed contract by number. The toolkit decodes the on-chain public ledger state without using a wallet password. Or run:

```bash
bash ./coxy-issuer.sh contract-state my-hello-five
```

### 14.2 Call Hello World (fee and approval)

Open Command Center **13**, choose `my-hello-five`, then type a short **public** message such as `Hello from Coxy Midnight!`. Review and approve **1** in the separate local terminal. The tool checks DUST, produces a proof, submits and independently verifies. With YAD use `bash start.sh --interact` and select **Call Hello World storeMessage**.

Advanced CLI:

```bash
bash ./coxy-issuer.sh contract-call my-hello-five
```

### 14.3 Check results and receipts

```bash
bash ./coxy-issuer.sh interaction-status my-hello-five
bash ./coxy-issuer.sh interaction-history my-hello-five
bash ./coxy-issuer.sh interaction-reconcile my-hello-five
```

Use menu choices **14–16** rather than copying commands if preferred. A successful call has a verified transaction and a matching new public message. An unresolved call retains its `NAME.storeMessage.pending` guard—**never delete it to force a retry**.

## 15. 🔁 Resume, branch, cancel and restart

### 15.1 Resume exact checkpoint

```bash
bash start.sh --resume
```

The saved template, contract name and stage are reused; earlier stages are not rerun unnecessarily.

### 15.2 Resume a compiled contract at wallet/deploy

```bash
bash start.sh --resume my-hello-five
```

Or choose Command Center **1**, then the displayed contract number.

### 15.3 Branch into a new exercise

Select option **6 New Guided** or **7 New Express**. The toolkit confirms replacing the **course checkpoint** only; it does not delete existing source, wallet or blockchain records. To preserve multiple lesson progress histories independently, use separate Linux profiles/workspaces and separate backup practices as appropriate.

### 15.4 Cancel safely

The standard transaction confirmation is **1 = Approve, 0 = Cancel**. Blank defaults to Cancel. At the Stage D filename prompt, `0` saves progress and lets you resume rather than forcing a new lesson.

## 16. 🐳 Docker installation and daily use

The Docker edition is **terminal-based**, not a YAD window. Docker Engine/Compose must already be installed; the toolkit cannot install the Docker daemon from *inside* a container. Keep wallet and private-state volumes backed up.

```bash
# From the toolkit source directory:
docker compose --profile cli build toolkit
# Launch the numbered menu:
docker compose --profile cli run --rm toolkit
# Optional proving service when testing transactions:
docker compose --profile proof up -d proof-server
# Return to the toolkit when proof service is running:
docker compose --profile cli run --rm toolkit
# Stop services WITHOUT deleting stored volumes:
docker compose down
```

The `toolkit` container has Node and Compact and is designed to run unprivileged. Named volumes persist source/builds, wallet/private state and saved learning progress. `docker compose down -v` **deletes volumes** and may permanently lose critical keys/state; never run it without verified backups. The proof server binds only to the local host port. No full blockchain node or indexer is included.

**Acceptance caveat:** container image build, proof connectivity and live Preview transactions need testing on a host with Docker. The image and Compact installer are not yet digest/checksum pinned for reproducibility. See [`docs/DOCKER-QUICKSTART.md`](DOCKER-QUICKSTART.md).

## 17. ❄️ Nix / NixOS daily use

On NixOS or another Linux distribution with Nix installed:

```bash
# Enable nix-command and flakes if not configured:
nix --extra-experimental-features 'nix-command flakes' flake lock
# Review and commit flake.lock into Git for reproducible Nix dependencies.
nix --extra-experimental-features 'nix-command flakes' develop
bash start.sh --check
bash start.sh --menu
# YAD window if DISPLAY/WAYLAND exists:
bash start.sh --gui
```

The flake supplies Git, Node 24, YAD and Docker **client** utilities. It **does not install the Compact binary as a Nix derivation, start a daemon or create a wallet**. Run the toolkit's approved Compact installer if `--check` reports it missing. You can use `nix run . -- --menu` from the source checkout.

**Lockfile status:** this source does not invent an untested `flake.lock`; Nix acceptance must generate, evaluate and commit it. See [`nix/README.md`](../nix/README.md).

## 18. 🛠️ Troubleshooting, backups and security

### 18.1 Common issues

| Symptom | Cause and safe response |
|---|---|
| `wallet-ready: command not found` | Use `bash ./coxy-issuer.sh wallet-ready` from toolkit directory |
| `isRoutineTransportNotice` missing | Older customized installed module; run `bash ./coxy-issuer.sh repair-sync-feedback`, verify exports and backup |
| `1006 Abnormal Closure` / WebSocket disconnected | Retry **read-only** readiness; do not assume on-chain submission failed |
| `DUST available: 0` with NIGHT | Check whether native NIGHT needs registration or DUST accrual is pending |
| `Registration incomplete` | Use `registration-status` before approving another submission |
| Can't launch YAD | Install YAD, verify a working desktop display, or use `bash start.sh --menu` |
| Docker can't connect to daemon | Start Docker Engine/Desktop and check permissions; do not run user code with `sudo` |
| Build missing `managed/NAME` | Run `compile NAME` and inspect the actual compiler error |
| Deployed state unexpected | Confirm Preview network, deployed address, compiled source/metadata compatibility |
| Pending interaction guard | Read status/reconcile; do not delete a guard to bypass it |
| Nix flake error | Check experimental features, nixpkgs availability and `flake.lock`; ensure Nix is installed |

### 18.2 Backup procedure

1. Stop signing/registration/deployment activity.
2. Make a secure **encrypted** backup of `wallet.enc.json`, contract private-state store, relevant pending guards and generated builds/source.
3. Record the public contract addresses and transaction IDs separately.
4. Restore-test in an offline/separate profile; never overwrite the only functioning wallet without a backup.
5. Store passwords/recovery data **only locally**. Never share them in chats, email, screenshots or support tickets.

### 18.3 Security habits

No blind retries after network errors; no running the toolkit as root; no deploying an edited build using an old deployment record; no wallet files in Git/npm/Docker images; no public messages containing secrets. Read `SECURITY.md` and the formal specification for threat boundaries.

## 19. 📦 GitHub/npm installation and updates

The complete source and npm tarball are **prepared** for publication, but the repository owner and npm package ownership must be verified before any real push or `npm publish`. Do not assume a package has been published because it has a `package.json`.

After official publication by maintainers:

```bash
# Clone ONLY the verified organization URL:
git clone https://github.com/OWNER/coxy-midnight-developer-toolkit.git
cd coxy-midnight-developer-toolkit
npm test
bash start.sh --menu

# When the npm package has a confirmed registry listing:
npm install -g coxy-midnight-developer-toolkit
coxy-midnight start --menu
```

`OWNER` is a **placeholder**, not a live account. Experienced users can instead install the signed/reviewed release tarball. The official maintainer workflow uses GitHub Actions CI and npm Trusted Publishing (OIDC), avoiding copy-pasted npm tokens. Details: [`docs/PUBLISHING-v2.2.3.md`](PUBLISHING-v2.2.3.md).

## 20. 📖 Glossary and official references

| Word | Meaning |
|---|---|
| Bash | Linux command shell running the toolkit |
| CLI | Text-based command-line interface |
| YAD | Yet Another Dialog: local desktop dialog program |
| Compact | Midnight contract programming language and compiler |
| Contract / smart contract | Program with logic and state on a blockchain |
| Circuit | Callable contract operation |
| `storeMessage` | Hello circuit that writes public text on-chain |
| `ledger` | Public on-chain state |
| `disclose` | Compact action deliberately revealing data publicly |
| Compiler artifacts | Generated JS, metadata, proving and verifier files |
| ZK | Zero-knowledge cryptographic technique |
| ZKIR | Intermediate representation used in ZK proof generation |
| tNIGHT | Midnight Preview test token |
| tDUST | Preview transaction-fee resource |
| UTXO | Unspent transaction output |
| Wallet vault | Encrypted local wallet secret storage |
| BIP-39 | Standard for word-based recovery phrases |
| Indexer | Service to look up chain transactions and state |
| RPC | Remote procedure call, used to communicate with a node |
| WSL2 / WSLg | Windows Linux environment / graphical Linux apps on Windows |
| Docker Compose | Launches toolkit and optional proof server in containers |
| Nix flake | Declarative development-shell and package configuration |
| Pending guard | Durable local record preventing unsafe duplicate submission |
| GitHub | Source repository and release distribution service |
| npm | Registry and package manager for JavaScript tools |

### Helpful official documentation

- Midnight developer guides and network information: https://docs.midnight.network/guides
- Midnight compatibility matrix: https://docs.midnight.network/relnotes/overview
- YAD graphical dialog guide: https://yad-guide.ingk.se/
- Docker Compose documentation: https://docs.docker.com/compose/
- Nix flakes: https://nix.dev/concepts/flakes
- npm trusted publishing: https://docs.npmjs.com/trusted-publishers/
- Project upgrade and interaction semantics: [`UPGRADE-v2.2.2.md`](../UPGRADE-v2.2.2.md)

---

**End of manual.** The learning goal is to understand what each operation does and how it is verified—not merely to make commands report PASS. Preserve your local wallet and private state, keep public messages non-sensitive, and never bypass the separate approval gates.
