# Coxy Midnight Developer Toolkit 2.1.0 — local Git and npm

This package can be used **entirely locally**. It is not a published npm package and does not have a GitHub remote configured.

## Choose ONE way to get the source

### Option A: One ready-to-use ZIP (easiest)

Extract `Coxy-Midnight-Developer-Toolkit-v2.1.0-Local-Git-and-npm.zip` and open the `coxy-midnight-developer-toolkit/` directory. The ZIP includes a real `.git/` folder with the initial commit and a `v2.1.0` tag.

On Ubuntu / Debian Linux or Windows **WSL2 Ubuntu**, open a terminal in that directory:

```bash
git status
npm test
npm run templates
npm start
```

`npm start` is the **guided installation path**. It may install system utilities, Node, the Compact compiler and optionally Docker. Nothing deploys a contract automatically. Running `npm test` and `npm run templates` does not install dependencies or access the network.

If `npm` is not installed yet, use `bash start.sh` instead; it checks and installs missing dependencies before invoking the student flow.

### Option B: Clone the offline Git bundle

Copy the `.bundle` file from your downloaded toolkit release to your computer. Run:

```bash
git clone -b main ./coxy-midnight-developer-toolkit-v2.1.5.bundle coxy-midnight-developer-toolkit
cd coxy-midnight-developer-toolkit
git log -1 --oneline
git tag
bash start.sh
```

A Git bundle is a portable cloneable repository snapshot, **not a hosted GitHub URL**. You may later add your own remote after you create one.

### Option C: Install the npm package locally

With Node.js 22.12+ or Node.js 24 and npm already installed:

```bash
npm install --global ./coxy-midnight-developer-toolkit-2.1.0.tgz
coxy-midnight templates
coxy-midnight start --check
coxy-midnight start
```

If npm cannot install global packages without root access, consider using `npm exec --package ./coxy-midnight-developer-toolkit-2.1.0.tgz -- coxy-midnight templates` or install it locally in a developer workspace. **Do not run `sudo npm install`** for student projects. Native Windows Node is not supported: use WSL2 Ubuntu or `start.ps1` from the repository ZIP.

## npm project commands

From inside the source repository:

| Command | Purpose | Network/write behavior |
|---|---|---|
| `npm test` | Run offline Bash/Node tests | No network, no wallet |
| `npm run templates` | View all example templates | No network |
| `npm run new -- lesson1 --template hello` | Copy a sample into your student workspace | Writes a contract source only |
| `npm run compile -- lesson1` | Compile a named `.compact` contract | Requires Compact; no deployment |
| `npm run student-check` | Compile disposable beginner contract | Requires Compact; no deployment |
| `npm run doctor` | Local diagnostics | No blockchain transaction |
| `npm run precheck` | Inspect system requirements | Does not install anything |
| `npm run setup` | Install tools without launching guided menu | May install packages |
| `npm start` | Full guided first-run setup | Installs missing prerequisites if approved |
| `npm run pack:check` | Preview npm release file list | No publication |

Contract names are given **without** `.compact`; e.g. `npm run compile -- escrow` builds `escrow.compact` if it exists in the workspace.

## Maintainer: set up a remote later

After reviewing ownership, license and security, you can attach the local repository to a real remote you control:

```bash
git remote -v                     # normally empty
git remote add origin <your-real-git-remote-URL>
git push -u origin main --tags
```

Do not publish a guessed npm package name. First confirm package-name availability and your permissions, then check `docs/PUBLISHING.md`. Before a public release, perform fresh Linux and Windows/WSL2 acceptance tests and live Preview deployment verification.

## Safety and current limitations

- The offline tests exercise CLI behavior using a mocked compiler; they do **not** prove that all five starter contracts compile on every machine.
- The issuer-deployment and minting integration remains **experimental** and unverified on a live Preview network.
- Beginner escrow, auction and voting templates are **classroom-only**, not financial-security contracts.
- `.gitignore` and the npm `files` allowlist exclude common secrets and wallet data. Before publishing to any remote, inspect `git status`, `git diff --cached --name-only` and the `npm pack --dry-run` file list.
- Never share recovery phrases, private keys, wallet encryption passwords, npm credentials or private state.

## v2.1.2 editor commands

From the repository, run `bash ./coxy-issuer.sh guided` and choose a template.
After compilation, choose editor **1 (VS Code)**, another installed editor, or
**0 (skip)**. Menu option **7** reopens an existing `.compact` source.

```bash
npm run edit -- demo --editor code
# or interactively:
bash ./coxy-issuer.sh edit demo
```

Windows students should run these inside Ubuntu WSL2. The Windows VS Code
installation needs its WSL extension enabled so that `code` is available in
the Ubuntu terminal. After editing, compile again (`npm run compile -- demo`).


### v2.1.5 local upgrade
Apply the `Coxy-Midnight-v2.1.5-Express-UX.patch` to a clean v2.1.3 source checkout using `git apply --check` then `git apply`. Do not replace private wallet files. The new version adds `bash start.sh --express`, numeric transaction approval, wallet address/faucet display, and better sync diagnostics. The app-installed original v2.1.3 issuer modules are migrated only when their exact hashes match; modified modules remain untouched and require review.

## v2.1.7 Git patch / student resume

For an **exact v2.1.5 Git checkout**, use `git apply --check` and `git apply`
with `Coxy-Midnight-v2.1.7-Wallet-First.patch`. The source package also includes
a new cloneable v2.1.7 Git bundle and local npm `.tgz` file. Users on older
versions (for example output showing `Coxy v2.1.3`) should use the full toolkit
ZIP in a separate directory or upgrade sequentially; never force-apply a patch.

Return to wallet funding after visiting the faucet with:

```bash
bash start.sh --resume my-escrow
```

This does not recompile or submit a transaction.
