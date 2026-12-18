<p align="center">
  <img src="./images/studio.png" alt="Coxy Plutus Studio" >
</p>

# Coxy Midnight Developer Toolkit v2.2.3 — Distribution & Desktop Interaction

<img  alt="image" src="https://github.com/user-attachments/assets/353d891d-f2f1-42e5-acbb-d76d46ace2f8" />

## v2.2.3 Distribution: manuals, YAD contract interaction, Docker and Nix

The **v2.2.2 Compact / wallet / deployment core is preserved**. Distribution
v2.2.3 adds a dedicated **deployed-contract GUI** with read-only public state,
status, receipts and reconciliation; signing still happens only through a local
terminal with separate approval. Start with `bash start.sh --interact` (YAD)
or `bash start.sh --menu` (numbered CLI).

**Read first:** [Technical specification](docs/SPECIFICATION-v2.2.2.md) ·
[Beginner user manual](docs/USER-MANUAL-v2.2.2.md) ·
[Printable specification PDF](docs/print/SPECIFICATION-v2.2.2.pdf) ·
[Printable user manual PDF](docs/print/USER-MANUAL-v2.2.2.pdf).

**Alternative installations:** [Docker guide](docs/DOCKER-QUICKSTART.md),
[Nix/NixOS guide](nix/README.md), [GitHub/npm publishing](docs/PUBLISHING-v2.2.3.md).
Docker and Nix must be acceptance-tested on their own hosts; no Nix lock or
published npm/GitHub release should be assumed. See [UPGRADE-v2.2.3.md](UPGRADE-v2.2.3.md).

<p align="center">
  <img src="./images/cli.png" alt="Coxy Plutus Studio" >
</p>

**Baseline:** v2.2.2 live Preview deployment and state-read workflow. This update adds a dedicated YAD interaction app, expanded Docker/Nix distribution, publication safeguards and two detailed documents. The code is prepared for GitHub/npm publication, **but has not been published online**.

**Start:** `bash start.sh --menu` for the numbered terminal, `bash start.sh --gui` for the desktop, `bash start.sh --interact` for the graphical deployed-contract viewer. All state-changing calls still require a local terminal and visible 1/0 approval. In the YAD main menu choose *Interact with deployed contracts*.

**Read first:** [Technical Specification](docs/SPECIFICATION-v2.2.2.md) · [Beginner User Manual](docs/USER-MANUAL-v2.2.2.md) · [Docker](docs/DOCKER-QUICKSTART.md) · [Nix](nix/README.md) · [Publication guide](docs/PUBLISHING-v2.2.3.md).

**Docker:** `docker compose --profile cli build toolkit` then `docker compose --profile cli run --rm toolkit`. For Preview proof service, start `docker compose --profile proof up -d proof-server` first. This is a CLI container, not a browser web app.

**Nix:** `nix develop` after generating/reviewing `flake.lock`; the devShell brings Node 24, Git, YAD and Docker CLI but not Compact binary or daemon.

<p align="center">
  <img src="./images/gui.png" alt="Coxy Plutus Studio" >
</p>

## v2.2.2: One numbered menu for continuation, wallet and deployment

<img alt="image" src="https://github.com/user-attachments/assets/a16f150d-ef60-47d3-b529-0d030668f9ea" />

Start the **Command Center** without copying or typing complex commands:

```bash
bash start.sh --menu
```

Or run `bash start.sh` and select the **Command Center** item at welcome (option
3 without a saved checkpoint, option 4 with a saved checkpoint).

Press **1** to pick an existing compiled contract and resume Stage H/I;
**2** for the read-only tNIGHT/DUST balance; **3** to inspect registration
status; **4** to begin explicitly approved NIGHT registration; **5** to resume
the exact saved course stage; **6/7** to start a new Guided/Express course;
**8** for the faucet; **9** for project listings; **10** for the YAD GUI;
**11** for tool checks; **0** to exit. A cancelled or failed operation returns
to the menu. Passwords remain hidden only in the wallet CLI; confirmation
choices remain visible and default to cancelling transactions. See
`UPGRADE-v2.2.2.md` for a full command mapping and installation guide.

# Coxy Midnight Developer Toolkit v2.2.0 — YAD Desktop Companion

**Keep the existing Bash toolkit; add a lightweight desktop GUI.** For Ubuntu Linux
and Windows 11/WSL2 with WSLg, [YAD](https://yad-guide.ingk.se/) provides GTK
dialogs for templates, compilation progress, source editing, and inspecting the
actual `managed/NAME/` proving artifacts. It does **not** require a browser or
cPanel server. The CLI stays available for headless/Nix/Docker students.

## Quick start (Ubuntu desktop / WSLg)

```bash
sudo apt update && sudo apt install yad
bash ./gui.sh --check
bash ./start.sh --gui
# Equivalent: npm run gui
```

For Windows (WSL2 Ubuntu plus a working WSLg graphical session), launch from
PowerShell in the source checkout with `./start.ps1 -Gui`, or open Ubuntu and run
`bash start.sh --gui`. Native Windows YAD and a native Windows Compact compiler
are **not** provided.

The desktop menu offers **Resume A–I**, Create Template, Compile, Open Source,
Inspect Compiled Files, View Public Funding Address, Wallet Setup/Readiness,
Registration Status, DUST Registration, Deployment, and Repair SDK Export.
It uses the **same** `~/midnight/issuer-app` (or `.coxy-workspace`) as the CLI;
no parallel project is secretly created. Compilation-only actions show a GUI
progress indicator and output log. The CLI **exit code**, not the progress
bar, determines success. Some wallet/chain actions still open a normal terminal
because passwords and transaction approvals must remain local, separate,
and explicitly authorized.

### Fix `isRoutineTransportNotice` in a previously modified issuer installation

Your toolkit source may export this function while `~/midnight/issuer-app/modules/sync-feedback.mjs`
remains an old, locally customized copy. Run:

```bash
bash ./coxy-issuer.sh repair-sync-feedback
bash ./coxy-issuer.sh wallet-ready
```

The repair backs up the installed module, adds only the missing verified
export, checks module syntax and all four diagnostic functions, and refuses
unsafe conflicting declarations. It **does not** read or change wallet vaults,
recovery phrases or private keys. It also does **not** fix any unrelated Preview
RPC outage. If another export is missing, manual migration is required.

**Security:** YAD is a *local GUI*, not a web application and not a replacement
for the signer. The GUI does not receive passwords, 24 words, private keys,
private state or transaction approval. Wallet operations run the existing CLI
in a separate local terminal. Never use student escrow/vote/auction examples
with real assets; on-chain acceptance is not verified by this release.

---


**Return where you stopped** in the nine-stage student course. Safe checkpoints contain the stage, selected template, contract name and workspace only. No wallet passwords, recovery words, or private keys are recorded.

```bash
bash start.sh               # 1. Resume saved session (if available)
bash start.sh --resume      # Resume at the last incomplete stage, even Stage D
bash start.sh --new         # New course without deleting existing wallets or contracts
bash start.sh --resume demo # Old behavior: existing compiled demo -> Stage H
```

At a contract-name prompt, `0` **pauses and saves** rather than forcing students to start over. On restart, the previous Counter/Escrow/etc. choice is retained. The save file lives in `~/.local/state/coxy-midnight-toolkit/student-session.json` (or `$COXY_STUDENT_SESSION_FILE` if configured). Only version 2.1.9+ creates these progress checkpoints; sessions exited under earlier versions cannot be reconstructed at an uncompiled stage.

## Wallet funding and DUST status

`bash ./coxy-issuer.sh wallet-ready` is read-only and distinguishes:

- `NIGHT_UNREGISTERED`: wallet synced and native NIGHT is present but unregistered; Stage H offers an explicit 1/0 registration action.
- `REGISTRATION_STATUS_UNKNOWN`: an earlier registration attempt is unresolved; **no repeat submission**. Use `bash ./coxy-issuer.sh registration-status` to request a read-only indexer receipt check. If the indexer cannot confirm the status, it stays pending.
- `RPC_DISCONNECTED`: synchronization/RPC failure; Stage H offers one deliberate read-only reconnect.
- `DUST_ACCRUAL_PENDING`: NIGHT appears registered, DUST is still zero; wait and recheck.
- `DUST_READY`: DUST is present in synchronized SDK state; Stage I can request separate deployment authorization and must still perform transaction fee checks.

A positive DUST balance is not a guarantee that it covers the exact contract fee. No contract is deployed or tokens minted by the readiness check.

For more information see [Student Lab](STUDENT-LAB.md), [Wallet Onboarding](docs/WALLET-ONBOARDING.md), [Upgrade guide](UPGRADE-v2.1.9.md), and earlier README sections in Git history.

# Coxy Midnight Developer Toolkit v2.1.8

> **Local Git + npm edition:** This source can be cloned from a Git bundle and installed from a local npm tarball without GitHub or npm publication. See [LOCAL-GIT-NPM.md](LOCAL-GIT-NPM.md) for beginner commands. Nothing publishes or submits transactions automatically.


**An assisted Midnight Compact development starter kit for new students on Linux and Windows WSL2.**

> **Release status (6 December 2026):** Offline-tested release candidate. Source is prepared for GitHub and npm, but **this ZIP is not published to npm or a Git repository**. Live installs, Linux/Windows WSL2 and on-chain transactions need human acceptance tests before calling the release production-ready. The supplied financial-looking templates are *educational state models only*, not real escrow or auction contracts.

## New in v2.1.8: Readable funding dashboard

When Stage H checks the wallet, it now displays the synchronized **public unshielded address** and **tNIGHT balance** together, followed by tDUST availability, NIGHT registration status and a clear next action. The displayed NIGHT amount comes from `state.unshielded.balances[unshieldedToken().raw]`, converted from STAR (1e6 STAR = 1 tNIGHT), **not from the number of wallet UTXOs**. Recognized repeated Preview reconnect notices are summarized; use `COXY_DEBUG=1` to view raw SDK diagnostics. See [upgrade instructions](UPGRADE-v2.1.8.md).

## v2.1.5 — Guided wallet onboarding and recovery

Start with `bash start.sh` (Linux / Ubuntu WSL2) or `./start.ps1` (Windows PowerShell with Ubuntu WSL2). The welcome menu offers **1 Guided (default)**, **2 Express**, and **0 Exit**. `bash start.sh --express` and `./start.ps1 -Express` launch Express directly. Enter/blank accepts a **safe** default in guided questions. All on-chain operations **default to 0 / Cancel**, even in Express.

- **Express A–G:** checks dependencies, keeps the saved workspace, chooses Hello World, creates or reuses `my-hello.compact`, compiles it, prints the exact compiled folder and skips optional editor opening. It **pauses at H** for wallet creation or inspection; deployment is a separate Stage I decision.
- **Wallet:** Stage H now creates or accesses an encrypted wallet and shows the public `mn_addr_preview1...` issuer funding address when an encrypted issuer wallet exists; otherwise choose **1** to create it securely using a hidden password. Make an encrypted backup offline **before funding**. The official faucet is [Midnight Preview](https://midnight-tmnight-preview.nethermind.dev/). Use only the public *unshielded* address for tNIGHT. Register tNIGHT for DUST before deploying.
- **Approval:** deployment and other transactions use a **visible single-digit `1=approve` or `0=cancel`** rather than typing a case-sensitive phrase in a hidden input. Deployment still requires two separate affirmative approvals; a blank response cancels at the transaction gate.
- **Synchronization:** a known `Wallet.Sync` SDK warning is summarized instead of dumping repeated object stacks; a fresh sync can be slow. By default, the wallet sync attempt is bounded to **240 seconds** (change with `COXY_SYNC_TIMEOUT_SECONDS=600`). If it times out, it reports **pending**, never a successful deployment. Set `COXY_DEBUG=1` for full SDK console messages while troubleshooting. `RPC-CORE ... Normal Closure` can be normal on connection shutdown, but repeated sync errors still require verification.
- **Compiled files:** Stage F always prints both the `.compact` source and the exact `managed/<name>` directory; choose VS Code or a file manager. In Express no GUI application launches automatically.

The release contains **no automated faucet transactions**, no guarantee of wallet sync or real Midnight deployment, and no publication to npm/GitHub. It preserves existing wallets and never overwrites custom issuer modules without review.

## What a beginner does

**After the repository is actually published**, the intended entry points are:

```bash
# Linux Ubuntu terminal or Windows WSL2 Ubuntu terminal
# Substitute the REAL repository URL that your organization published.
git clone https://github.com/YOUR-ORG/coxy-midnight-developer-toolkit.git
cd coxy-midnight-developer-toolkit
bash start.sh
```

There is no live repository at that placeholder URL yet. **Right now**, download the ZIP, extract it into a normal local folder, open an Ubuntu terminal there and run `bash start.sh`.

`start.sh` now displays **“Welcome to Coxy Midnight - simplified for new developers”** and **“You will develop & deploy simple smart contracts quickly.”** Students choose **1 Guided (default)**, **2 Express**, or **0 Exit**. Choosing 0 performs no setup. Choosing 1 launches the stage-by-stage assistant A–I (prerequisites → workspace → template → create → compile → inspect generated artifacts → edit → wallet and backup → guarded deployment), with a real completion bar after every stage.

The assistant verifies missing Git, curl, tar, unzip, Node.js/npm, Compact 0.37.0, and optionally Docker; prepares exact SDK versions; then offers students five classroom templates. It does not create a wallet or broadcast a transaction without a separate opt-in.

On Windows 10/11, extract the ZIP and run `./start.ps1` from PowerShell, or open Ubuntu under WSL2 and run `bash start.sh`. If WSL2 is missing, the launcher explains how to install it.

**You cannot run Git clone if Git itself is missing, and you cannot run npm before Node.js is installed.** For first-time students, provide the ZIP, Git installation instructions or a future authenticated OS bootstrap download. See [the detailed tutorial](docs/FRESH-STUDENT-TUTORIAL.md).

## Beginner commands

```bash
bash start.sh                         # guided setup: Enter=1; 2 express; 0 exit
bash start.sh --express               # safe defaults A-G; stops before deployment
bash start.sh --compile-only          # no Docker, compile lesson only
bash start.sh --check                 # read-only prerequisite check
bash coxy-issuer.sh templates         # list the 5 starter templates
bash coxy-issuer.sh journey           # restart the A-I assistant
bash coxy-issuer.sh artifacts demo    # show EXACT generated folder and inventory
bash coxy-issuer.sh artifacts demo --open code # open compiled folder in VS Code
bash coxy-issuer.sh new first --template hello
bash coxy-issuer.sh compile first
bash coxy-issuer.sh new my-vote --template vote
bash coxy-issuer.sh compile my-vote
bash coxy-issuer.sh student-check     # real compiler acceptance in temporary folder
bash coxy-issuer.sh test              # offline regression suite (mock compiler)
bash coxy-issuer.sh guided            # interactive terminal menu
bash coxy-issuer.sh doctor --offline  # diagnostics for issuer app
```

Templates: `hello`, `counter`, `vote`, `escrow`, `auction`.

**Do not confuse the Git folder with the workspace.** The Git checkout contains the toolkit itself. By default, the student's sources and generated files go to `~/midnight/issuer-app/contract/<name>.compact` and `~/midnight/issuer-app/managed/<name>/`. Stage B also offers `~/midnight/coxy-app` or an absolute custom path. The selection is saved locally in the Git-ignored `.coxy-workspace` file, so later `artifacts NAME` commands find the same output without re-entering the path. Use **Stage F** or `bash coxy-issuer.sh artifacts NAME` to view the **actual** paths, inspect the JS/TS/prover/zkir files, and open the **compiled folder** via VS Code, a Linux file manager, or Windows Explorer under WSL2. Do not manually move generated files or edit generated code. Failed recompilation preserves previous artifacts. Existing deployed issuer verifier keys are guarded.

## What the A–I progress bar means

The bar starts at `0/9` and advances only when that stage has completed. Stage G can be intentionally skipped. Stage H shows wallet setup/metadata, and Stage I remains **PENDING** when deployment is deferred, fails, or lacks independent chain confirmation; an accepted or submitted transaction alone is not a verified deployment. The bar is session-only, not a persisted on-chain status.

```text
Welcome to Coxy Midnight - simplified for new developers
You will develop & deploy simple smart contracts quickly.

Enter 1 to start, 0 to exit: 1
A  Prerequisites       [PASS]
B  Workspace           [PASS]
C  Template            [PASS]
D  Create              [PASS]
E  Compile             [PASS]
F  Compiled files      [PASS]
G  Editor              [SKIP]
H  Preview deployment  [PENDING]
PROGRESS [############################----] 7/9 stages
```

The assistant will always print the **full absolute path** of both the source and the generated `managed/<name>` folder; you can reopen it later with `bash coxy-issuer.sh artifacts NAME --open code`.

## Deployment: separate from compilation

For learning, **try compiling all templates before funding a wallet**. To deploy on **Midnight Preview**, the issuer wallet must hold NIGHT registered for DUST. An explicit transaction-approval prompt is mandatory:

```bash
cd ~/midnight/issuer-app
bash ./coxy-issuer.sh wallet-init
bash ./coxy-issuer.sh address
# Fund the shown public unshielded Preview address using the official faucet.
bash ./coxy-issuer.sh sync
bash ./coxy-issuer.sh register-dust --execute
bash ./coxy-issuer.sh deploy first --execute
```

The `deploy first --execute` path is experimental and only accepts an **unchanged, toolkit-supplied, witness-free classroom template**. It uses your encrypted issuer wallet and the Midnight.js 6 provider bridge. It has **not been proven against live Preview**. It persists a guard before attempting submission so an interrupted deployment cannot be blindly retried. The original Coxy issuer commands `deploy --execute`, `mint 1000 --execute` and `transfer ... --execute` remain available, but live success has not yet been established.

The `local-hello` option checks the official `example-hello-world` repository for Ledger 9 package compatibility before trying its Docker-backed local test. As checked on 6 December 2026, that upstream repository's `main` package.json still uses older SDKs; the command **will intentionally stop** until a compatible version is supplied. This is better than claiming that an incompatible local deployment worked.

## Environments and distribution

| Entry | What it provides | Limitations |
|---|---|---|
| `bash start.sh` | Welcome menu, A-I guided stages, software checks, compile, compiled-folder viewer | Docker Desktop requires a separate Windows installation on WSL2 |
| `./start.ps1` | Windows-to-WSL2 launcher | Requires WSL2 and Ubuntu; no native Windows Compact binary |
| `docker compose --profile build run --build --rm developer` | Isolated Node 24 + Compact compile container | Docker engine needed; no full local blockchain in this Compose file |
| `docker compose --profile proof up -d proof-server` | Local-only proof server on port 6300 | No node or indexer; this alone cannot deploy |
| `nix develop` | Node/Git/curl/Docker client reproducible shell | First use resolves nixpkgs (commit `flake.lock`); Compact still uses official user-cache installer |
| `npm install -g coxy-midnight-developer-toolkit` | **Future** npm-distribution command | Package name/ownership and publication NOT yet verified or completed |

[Linux/Windows beginner tutorial](docs/FRESH-STUDENT-TUTORIAL.md) · [Detailed architecture and compatibility](docs/COMPATIBILITY.md) · [Maintainer npm/GitHub publishing checklist](docs/PUBLISHING.md) · [Testing and acceptance plan](docs/TESTING.md) · [Security](SECURITY.md)

## What the toolkit does **not** claim

- It does not publish itself to npm, GitHub or a website.
- It cannot install Git *before* the first `git clone` command has run.
- It does not automatically acquire Preview tNIGHT or DUST.
- It does not perform real secure escrow, one-person-one-vote, bidding custody or asset transfers in the classroom templates.
- Passing offline tests or generating `.prover`/`.verifier` files is not evidence of a confirmed on-chain deployment.
- It does not run native Compact on Windows; use WSL2 Ubuntu.

Official reference: [Midnight install](https://docs.midnight.network/getting-started/installation), [Hello world](https://docs.midnight.network/getting-started/hello-world), [Preview endpoints](https://docs.midnight.network/relnotes/network), [Compatibility matrix](https://docs.midnight.network/relnotes/support-matrix).

### Menu update (2.1.1)

`bash ./coxy-issuer.sh guided` opens the student menu. **Option 1 now asks
which template (1–5), asks for a contract name, and creates and compiles it**.
It will not overwrite an existing `.compact` file or deploy to a blockchain.
Option 2 keeps the older by-name workflow. For example, select `1`, then
`2` (counter), then enter `my-counter` (or press Enter for the default).

To patch a clean v2.1.0 Git checkout instead of reinstalling, use the
`Coxy-Midnight-Student-Menu-v2.1.1.patch` file and `git apply --check` / `git apply`.

### Open Compact source in an editor (v2.1.3)

Once a template is compiled from the guided student menu, select an editor to
open that exact `.compact` file. Choose **1** for Visual Studio Code, or
select VSCodium, Cursor, Gedit, Kate, Nano, Neovim, Vim, or an installed
editor executable of your choice. **0** skips without installing software.

You can also open any previously created contract from **menu option 7** or run:

```bash
bash ./coxy-issuer.sh edit demo            # choose editor interactively
bash ./coxy-issuer.sh edit demo --editor code
npm run edit -- demo --editor nano
```

For **Windows with WSL2 Ubuntu**, install VS Code on Windows and its **WSL**
extension. Start Ubuntu and check `command -v code`; when it is available,
the toolkit opens the Linux `.compact` source using the WSL-integrated VS Code.
On Ubuntu Linux, install an editor separately if none is present. The toolkit
never installs or silently launches an editor; compilation and on-chain
deployment remain separate. Editing requires recompilation before the changed
contract can be used.


## Wallet onboarding stage H (v2.1.5)

After compiling and optional editing, Stage **H** covers local wallet creation, encryption, 24-word BIP-39 recovery for *new* wallets, optional USB backup, the public unshielded Preview address, faucet funding and DUST registration. Stage **I** handles only explicit, guarded deployment. Existing legacy raw-seed wallets have **no** 24-word phrase and remain unchanged. Read [the beginner-friendly wallet tutorial](docs/WALLET-ONBOARDING.md) before using this stage.

## v2.1.7 — Fund wallet before deployment; visible 1/0 approval

The correct student sequence is **compile → editor → wallet → backup → public address → faucet → synchronize → register NIGHT for DUST → verify DUST → deployment**. A wallet's encrypted metadata alone is not funding proof. If Stage H is pending, Stage I cannot offer deployment. Registering DUST, deploying, minting and transferring require explicit visible numeric confirmation with **0 as the default**.

Funding happens outside this program at the Preview faucet. **After funding**, return directly to the wallet and deployment stages without recompiling:

```bash
bash start.sh --resume my-escrow
# or in the configured workspace, run the same checkout's launcher:
bash coxy-issuer.sh wallet-ready
```

The `wallet-ready` command unlocks locally, checks SDK sync and DUST without broadcasting, and may require time for the network to index funds. It does not make a real deployment or confirm any transaction. If it indicates unregistered NIGHT, run `bash coxy-issuer.sh register-dust --execute` only after confirming it is needed and reviewing the on-chain effects. Never repeat a pending transaction blindly.

**Important:** A screenshot showing `[Coxy v2.1.3]` is an older installed launcher. Apply the Git upgrade to the toolkit checkout, then run `bash start.sh` **from the updated checkout**, not the old `~/midnight/issuer-app/coxy-issuer.sh` unless reinstalled. `bash start.sh --help` should print `v2.1.7`.

## v2.1.7: Fix a wrong wallet password without starting over

The local wallet-unlock prompt allows **three attempts** per command. After the third unsuccessful entry, it stops that command without attempting registration or deployment. Your encrypted wallet is not deleted, and a corrected password can be entered when the student resumes. No secret is echoed in the terminal.

For students upgrading an existing v2.1.6 Git checkout, apply the v2.1.7 patch, then run:

```bash
bash ./coxy-issuer.sh upgrade-local
bash start.sh --resume my-escrow
```

`upgrade-local` replaces only recognized stock-version modules (after backing them up), preserves custom-edited modules, and does not reinstall Node.js, Compact, Docker or the wallet.


## Post-deployment interaction (v2.2.2)

**Keep the existing confirmed Preview deployment. Do not redeploy it.**

```bash
bash start.sh --menu
```

Use menu **12** to inspect the contract's public ledger state (no wallet
password). Use **13** to call the unchanged Hello World classroom contract's
`storeMessage` with a **PUBLIC** message and a separate `1/0` transaction
approval. Menu **14** checks any unresolved call, **15** lists verified receipts,
and **16** safely reconciles a prior confirmed call. The contract is selected by
number, not by typing an address or shell command. Advanced users can use
`bash ./coxy-issuer.sh contract-state my-hello-five`, `contract-call`,
`interaction-status`, `interaction-history`, or `interaction-reconcile`.

**Only Hello World write calls are enabled** in v2.2.2; the other four classroom
templates can be inspected read-only. See [UPGRADE-v2.2.2.md](UPGRADE-v2.2.2.md)
for safety, backups, retries, and an on-chain acceptance checklist.
