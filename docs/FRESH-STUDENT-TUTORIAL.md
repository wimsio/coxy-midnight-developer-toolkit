# Student tutorial: from a new computer to your first Compact contract

**Audience:** students who have never used a terminal, Git, Node.js, Midnight or Docker. Read each step in order. This tutorial uses the FREE Midnight **Preview** network or a separate disposable local chain, never Mainnet.

## Before you begin: what is a terminal?

A terminal is a window into which you type commands. On **Ubuntu Linux**, press `Ctrl + Alt + T` to open one. On **Windows 10/11**, press Start and search for **PowerShell**. Commands that start with `bash` go into an Ubuntu terminal, not regular Windows Command Prompt. You never type the `$` prompt symbol.

You need a working internet connection, permission to install software, and enough free disk space for Node.js packages, the Compact compiler, prover files, and Docker images (recommend at least 15 GB free). These can require significant RAM; start with small contracts.

## The new guided course: start with 1, or exit with 0

Run `bash start.sh` in your Terminal (Windows students: `.\start.ps1` from PowerShell). You will see:

```text
Welcome to Coxy Midnight - simplified for new developers
You will develop & deploy simple smart contracts quickly.

A. Check prerequisites
B. Choose a workspace
C. Select a template
D. Create contract source
E. Compile it
F. Locate/open compiled files
G. Edit source and recompile
H. Review deployment readiness and optionally deploy

Enter 1 to start, 0 to exit:
```

If you type `0`, it stops immediately without installing anything. Type `1` to start. When it asks for your **workspace**, you can keep the default `~/midnight/issuer-app`, choose a new `~/midnight/coxy-app`, or enter another absolute folder. The workspace stores your project; the toolkit Git checkout is only the program that manages it. The selected directory is saved to a local Git-ignored `.coxy-workspace` preference so future runs know where to look.

**Follow the letters in order.** A shows prerequisite results; B makes your project folder; C presents Hello World/Counter/Vote/Escrow/Auction; D creates your `.compact` file; E compiles it; F displays and offers to open its generated files; G lets you open VS Code (or another editor), save and recompile; H explains the requirements to deploy and requires explicit authorization for a real Preview transaction.

A progress bar appears after each stage. If you skip editing, G is marked `SKIP`; if deployment is not independently confirmed, H remains `PENDING`. This avoids reporting a fake successful deployment.

### Locate your compiled files (important!)

Your toolkit may be in `~/midnight/cli/`, while the student workspace may be `~/midnight/issuer-app` or `~/midnight/coxy-app`. These are **different projects**. The assistant prints exact locations for both. For `demo.compact` in the default workspace:

```text
Source:     /home/YOUR_USER/midnight/issuer-app/contract/demo.compact
Compiled:   /home/YOUR_USER/midnight/issuer-app/managed/demo/
```

Do not edit or move the generated `.prover`, `.verifier`, `.zkir` or JavaScript files manually. Use the following commands from the toolkit directory to view the actual generated folder:

```bash
bash ./coxy-issuer.sh artifacts demo
bash ./coxy-issuer.sh artifacts demo --open code
bash ./coxy-issuer.sh artifacts demo --open xdg-open
```

For Windows students using WSL2 Ubuntu, `--open explorer.exe` opens Windows Explorer in the correct compiled folder. If you selected a different workspace during onboarding, define `COXY_ISSUER_APP_DIR` to that path before invoking these commands, for example:

```bash
export COXY_ISSUER_APP_DIR="$HOME/midnight/coxy-app"
bash ./coxy-issuer.sh artifacts demo --open code
```

The CLI's regular student menu also offers **8. Open compiled files folder** and **9. Guided A–H stages**.

## A. Ubuntu Linux: first day

1. Open the Ubuntu terminal (`Ctrl + Alt + T`).
2. If Git is absent, install it **before** cloning: `sudo apt update && sudo apt install -y git ca-certificates`. Your operating system may ask for **your own local sudo password**; it will not show as you type. Never send it to ChatGPT or course staff.
3. Obtain the toolkit: until the real GitHub repository is published, download the toolkit ZIP from your course instructor and unzip it using the Ubuntu Files app. Then right-click the extracted directory, choose **Open in Terminal**. Later, after publication, use the official GitHub URL given by the instructor:

   ```bash
   git clone https://github.com/YOUR-ORG/coxy-midnight-developer-toolkit.git
   cd coxy-midnight-developer-toolkit
   ```

   **The URL above is intentionally a placeholder; it does not point to a published project yet.**
4. Start the student assistant:

   ```bash
   bash start.sh
   ```

5. Choose 1 to start. Read its prechecks. It checks Git, curl, unzip, Node.js, npm, Compact and Docker, attempts safe installation where possible, and **verifies versions after installation**. It may ask once for sudo to install OS packages. It separately requests approval to run the downloaded official Compact installer.
6. Follow the learning menu. Your Hello World contract should appear in `~/midnight/issuer-app/contract/hello.compact`, and compiled artifacts in `~/midnight/issuer-app/managed/hello/`.
7. To verify the real compiler again without a wallet:

   ```bash
   bash coxy-issuer.sh student-check
   ```

8. Try a second template:

   ```bash
   bash coxy-issuer.sh templates
   bash coxy-issuer.sh new class-vote --template vote
   bash coxy-issuer.sh compile class-vote
   ```

9. Open the Compact file in your editor. Read the comments. Change a `circuit` name, then rerun compile. Restore the last working code if an error appears.

## B. Windows 10/11: first day

1. Press Start, type **PowerShell**, right-click and choose **Run as administrator** only for installing WSL2. In the administrator window enter:

   ```powershell
   wsl --install -d Ubuntu
   ```

2. Restart Windows if requested. Open the **Ubuntu** application from Start and create a Linux username and password. The Linux account is local to your machine, not your npm or GitHub account.
3. Install **Docker Desktop for Windows** if you want to deploy to a local Docker network. Open Docker Desktop **Settings → Resources → WSL Integration** and enable **Ubuntu**. Restart Ubuntu. You can learn compilation without Docker first.
4. Download and extract the toolkit ZIP in Windows. Open PowerShell in the extracted folder and run:

   ```powershell
   .\start.ps1
   ```

   The launcher opens Ubuntu via WSL2 and executes the same Bash steps as Linux. If your setup blocks files stored under `C:\...`, open Ubuntu, copy the extracted project under `~/projects/` and run `bash start.sh` there.
5. If Docker Desktop is not installed yet, choose compilation-only:

   ```powershell
   .\start.ps1 -CompileOnly
   ```

6. Do not download a random third-party Windows Compact compiler. Official Midnight supports Compact inside WSL2.

## C. First contract: a public message

The generated `hello.compact` uses Compact language 0.29 and looks like this:

```compact
pragma language_version 0.29;
export ledger message: Opaque<"string">;
export circuit storeMessage(newMessage: Opaque<"string">): [] {
  message = disclose(newMessage);
}
```

`ledger` means state visible on the blockchain. `circuit` is a callable function. `disclose()` makes a private input intentionally public when stored on-chain. Never put recovery phrases, phone numbers, student passwords, or other personal secrets into a public ledger field.

Compiling creates `contract/index.js`, `contract/index.d.ts`, `compiler/`, `keys/` and `zkir/`. Those are **cryptographic proving artifacts**, not a minted token or an on-chain address.

## D. Pick a lesson from the menu

Run `bash coxy-issuer.sh guided` or `bash coxy-issuer.sh templates`:

- **Hello World** — store a public string; good for first compilation.
- **Counter** — change a public counter through a circuit.
- **Vote** — count yes/no selections. There is NO identity verification or one-person-one-vote protection.
- **Escrow** — learn state transitions. It does **not hold or release assets**.
- **Auction** — learn public bid ordering. It does **not accept payments, prevent front-running or manage ownership**.

Creating a template never deploys it. Run `compile NAME`, then inspect the generated keys and files. Do not present any of these simplified examples as financially safe contracts.

## D.1 Open and edit your Compact contract

After a contract compiles, the toolkit asks **Open contract in editor?**
Choose **1** to open the source in Visual Studio Code (VS Code), or 6 for Nano.
Choose **0** to skip. This action does not deploy a contract or spend tokens.

If you do not have VS Code, install it using your operating system's normal
software installation process. On Windows, install VS Code **on Windows**,
install its **WSL extension**, and open your Ubuntu terminal. Check the VS Code
command is integrated with Ubuntu: `command -v code`. If this prints nothing,
restart Ubuntu after setting up VS Code's WSL integration or use Nano instead.

To open `demo.compact` again later, run:

```bash
bash ./coxy-issuer.sh edit demo --editor code
```

From the guided student menu, select **7. Open existing contract**. After
editing, save the source and compile it again with `compile demo`.
If using Nano, save with `Ctrl+O`, press Enter, then exit with `Ctrl+X`.

## E. Deployment: what 'deployed' actually means

Deployment means a node accepted the contract transaction, an indexer confirms the contract exists, and you have its on-chain address. Merely compiling and generating proving keys are **not** deployment.

For a local test chain, the upstream Midnight Hello World tutorial uses `yarn env:up`, `yarn wait:dust` and `yarn test:local` to deploy and call a demo contract with a pre-funded local wallet. The toolkit includes `local-hello`, which checks the upstream repository version before running the test. **On 6 December 2026, the public GitHub `main` branch advertises older dependencies and the compatibility guard stops it.** Until that upstream example is migrated, use a confirmed compatible instructor-provided fork or deploy on Preview with an approved wallet.

For Preview, you need a wallet and **tNIGHT registered for DUST generation**, plus a running proof server. First, when you decide to deploy, complete full issuer setup (this also compiles the heavier issuer contract), and then continue:

```bash
# From the downloaded toolkit source directory, once:
bash ./coxy-issuer.sh setup --skip-docker
cd ~/midnight/issuer-app
bash ./coxy-issuer.sh wallet-init
bash ./coxy-issuer.sh address
```

Copy only the **public** unshielded address displayed by `address` (starts `mn_addr_preview1...`) to the [official Preview faucet](https://midnight-tmnight-preview.nethermind.dev/). The faucet is operated separately and may have limits. Then use:

```bash
bash ./coxy-issuer.sh sync
bash ./coxy-issuer.sh register-dust --execute
bash ./coxy-issuer.sh deploy hello --execute
```

**Preview deploy is experimental, not yet accepted end-to-end.** The toolkit requires manual typed authorization, checks for DUST, refuses modified template source, and records the indexer-confirmed contract address when available. It will stop on unresolved submissions rather than repeat them. An encrypted wallet seed and contract maintenance private-state store must be backed up locally before funding or deploying; never share their bytes.

## F. Troubleshooting: read this when something fails

| Message / symptom | Meaning | What to do |
|---|---|---|
| `git: command not found` | Git is missing | Ubuntu: `sudo apt install git`; Windows: use WSL2 Ubuntu terminal |
| `node/npm: NOT READY` | Node.js missing or unsupported version | Rerun `bash start.sh`. Node 22.12+ or 24 is required; Node 23 is unsupported |
| `language version 0.29 mismatch` | Compiler version incorrect | `compact update 0.37.0`; then recompile |
| `docker daemon is not accessible` | Docker engine not running or lacking permission | Start Docker Desktop/Engine. Do not run arbitrary npm scripts as root |
| `WSL Integration` missing | Docker Desktop not connected to Ubuntu | Enable Settings → Resources → WSL Integration → Ubuntu |
| `UPSTREAM_LEDGER9_COMPATIBILITY_BLOCKER` | Official local sample is stale | Do not install old wallet packages into the new issuer project; use a compatible instructor fork |
| `DUST_NOT_AVAILABLE` | Fee funding not ready | Request Preview tNIGHT, register for DUST, wait for wallet sync |
| `DEPLOYMENT ... pending` | A transaction may have been submitted | Check Preview indexer/explorer; do not simply rerun deployment |
| `npm ERESOLVE` | Dependency conflict | Do not use `--force` by default. Share only the public error lines and package versions |
| Compiler is slow | First proving keys download can take time | Let compilation finish, check disk/network; keys need not be regenerated every run |

## G. End-of-lesson checklist

Mark each item only after seeing real evidence:

- [ ] `bash start.sh --check` passes for the selected mode
- [ ] `compact compile --version` prints 0.37.0
- [ ] `node --version` is compatible
- [ ] `bash coxy-issuer.sh student-check` compiles a real temporary contract
- [ ] `managed/hello/contract/index.js` exists
- [ ] `managed/hello/keys/*.prover` and `.verifier` exist
- [ ] Student introduces one error and learns how to fix it
- [ ] For local deployment: node/indexer/proof server pass, receipt is confirmed and Hello World circuit call passes
- [ ] For Preview deployment: DUST available, explicit approval, on-chain contract address confirmed independently

This course does **not** require a student to buy real tokens, provide a mnemonic to anyone, or share wallet passwords with the instructor.

## v2.1.5: Quick route for beginners (Express)

1. Open Terminal on Ubuntu, or Ubuntu through Windows WSL2. Go to the extracted toolkit folder.
2. Run `bash start.sh`. Press **Enter** for Guided mode or type **2** for Express. Express can also be started with `bash start.sh --express`. On Windows PowerShell use `./start.ps1 -Express`.
3. Let the toolkit check/offer to install missing programs. It may request `sudo` or an explicit `1` before running the official Compact installer. Do not paste credentials into chat.
4. In Express mode it chooses **Hello World**, reuses the selected workspace, creates `my-hello.compact`, and compiles it. The results appear in `<workspace>/managed/my-hello/`; source code is in `<workspace>/contract/my-hello.compact`.
5. **Stage H is wallet onboarding.** If no wallet exists, choose `1` to create an encrypted issuer wallet or `0` to leave it pending. The toolkit requests the local encryption password and explains how to view 24 recovery words on new wallets. An existing legacy wallet is kept without changes. USB backup is optional.
6. Copy the displayed **public** `mn_addr_preview1...` address and visit https://midnight-tmnight-preview.nethermind.dev/ to request test NIGHT. Do not put a shielded address into the faucet. Register NIGHT to generate DUST and confirm wallet sync before attempting deployment.
7. **Stage I is deployment.** After your wallet is ready and funded with DUST, choose `1` at Stage I and `1` at the final visible confirmation. Blank or `0` cancels; unlike a password, this confirmation is visible and editable.
8. If sync reports `WALLET_SYNC_PENDING`, keep the current wallet files and rerun `bash coxy-issuer.sh sync` later (you may set `COXY_SYNC_TIMEOUT_SECONDS=600`). Do not conclude that a contract was deployed unless the record is independently confirmed on Preview.

The classroom escrow and auction templates do not custody real funds. Never deposit valuable assets into them.


## New Stage H: encrypted wallet and recovery (v2.1.5)

The toolkit now stops after compilation/editing to explain **wallet creation** before Stage I deployment. A newly created v2.1.5 wallet supports 24-word BIP-39 recovery. An existing raw-seed wallet is preserved and does not have a 24-word phrase. USB backup is optional. Use `bash ./coxy-issuer.sh wallet-info` to find the encrypted vault and contract private-state paths, `wallet-recovery` to view new wallet words locally, and `wallet-funding` for the public Preview address and faucet. Follow the detailed [Wallet Onboarding tutorial](WALLET-ONBOARDING.md).

## Next step after your first compile (v2.1.7)

1. Open your compiled artifacts in Stage F.
2. Continue to Stage H (wallet). Create a new encrypted wallet only if one
   does not already exist. See the separate recovery instructions.
3. Save recovery information privately. An encrypted USB backup is optional.
4. Use the PUBLIC unshielded Preview address on the faucet linked in Stage H.
5. If tNIGHT is not available yet, choose **0** and finish safely.
6. To return without recompiling, run `bash start.sh --resume my-hello`.
7. Choose **1** to verify SDK synchronization and DUST. Registration may be
   needed and is a separate real transaction requiring approval.
8. Only after DUST is available, choose **1 = DEPLOY / 0 = Cancel** at Stage I.

All choices are visible. Only passwords and private recovery input are hidden.
