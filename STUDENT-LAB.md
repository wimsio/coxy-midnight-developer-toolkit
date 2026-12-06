### v2.2.2 shortcut: numbered Command Center

From the toolkit directory run `bash start.sh --menu` and choose **1** to
resume a compiled contract by number, **2** to check wallet readiness, **3** to
check DUST registration, **4** to start registration with separate approval,
**5** to resume your last saved lesson, or **6/7** to restart. **0** exits
without deleting your work. See `UPGRADE-v2.2.2.md`.

## Resuming your work (v2.1.9)

When you choose `0` at any source-filename prompt, your session is safely paused. If your terminal closes, reopen it and run `bash start.sh --resume`. This returns to the last incomplete stage; it does **not** install tools or compile earlier lessons again.

For example, if you selected template **Counter** in Stage C and accidentally pressed 0 in Stage D, the next run says `RESUMING SAVED SESSION at Stage D`, and asks for a filename again. To begin a different lesson, use `bash start.sh --new`.

If you already have a compiled contract from a pre-v2.1.9 session, `bash start.sh --resume my-counter` continues at wallet funding.

# Student lab: A-I, source, compiled output and deployment readiness

1. Open Terminal (Windows: WSL2 Ubuntu) in the toolkit source folder.
2. Run `bash start.sh`. Read the welcome, enter **1** to start; enter **0** to exit without changes.
3. Complete Stage A (prerequisites). Read install prompts and give approval only if you trust the installer.
4. Stage B: choose the workspace. It is separate from the Git checkout. Write down the printed location.
5. Stage C: choose a classroom contract (Hello, Counter, Vote, Escrow or Auction).
6. Stage D: name it `demo` or another new name. Existing names are never overwritten.
7. Stage E: watch real Compact compilation. The progress bar advances only if generated files are present.
8. Stage F: find `<workspace>/managed/demo`. Choose **1** for VS Code, **2** for a Linux file manager, or **3** for Windows Explorer (WSL2). Review `contract/`, `compiler/`, `keys/`, and `zkir/`.
9. Stage G: open the `.compact` **source** in an editor (or skip). Save and recompile if you edit.
10. Stage I: check deployment preparation; use Preview deployment only with a separate encrypted issuer wallet, test NIGHT registered for DUST, and an explicit second confirmation. Offline compilation is not deployment.

For reuse from the toolkit directory: `bash ./coxy-issuer.sh artifacts demo`. The toolkit remembers your selected folder automatically in `.coxy-workspace`. You can still override it by setting `COXY_ISSUER_APP_DIR` explicitly. The bar is session-local; the source and output persist across sessions.

**Safety:** Vote does not establish unique identity. Escrow and Auction do not hold funds. These contracts are learning examples, not production-ready financial systems. Never share recovery secrets.

# Coxy Midnight Student Lab v2.1.0

Start here: [Complete step-by-step instructions](docs/FRESH-STUDENT-TUTORIAL.md)

**Linux:** extract ZIP, open Ubuntu terminal in the folder, run `bash start.sh`.

**Windows:** install WSL2 Ubuntu, extract ZIP, open PowerShell in the folder and run `./start.ps1`; Docker Desktop plus Ubuntu WSL integration is needed only for container/network labs.

The start assistant checks Git, curl, Node/npm, Compact, Docker; installs missing supported tools; creates your first public `hello.compact` and compiles it. The classroom menu offers counter, vote, escrow and auction. **No first-run wallet or live transaction is required for compilation.**

The built-in financial-themed contracts illustrate on-chain state, not real money handling. Do not put funds in them. Successful compilation is different from live deployment.

Once the repository/package is published, your instructor will provide a single verified GitHub URL; placeholder URLs in this archive are not yet live.

### Choosing a template from the menu

Run `bash ./coxy-issuer.sh guided`, press `1`, select `1` through `5`,
and provide a new contract name (or press Enter for `my-<template>`).
The toolkit will create and compile it automatically. This does NOT
deploy a contract to Preview. Use option `0` to return without changes.

## Student editor exercise (v2.1.2)

After `PASS: demo.compact created and compiled`, select **1 - Visual Studio Code**
to open `~/midnight/issuer-app/contract/demo.compact`. If VS Code is not
installed or not integrated with WSL2 Ubuntu, choose **6 - Nano**, or **0** to
return without opening any application. The toolkit does not install editors
without your permission.

You can return later with guided menu **7 - Open an existing contract** or:

```bash
bash ./coxy-issuer.sh edit demo --editor code
```

After making changes, **save** the source file and compile again:

```bash
bash ./coxy-issuer.sh compile demo
```

Opening/editing a source file is a local operation, never deployment.

## Easier v2.1.4 Express course

Run `bash start.sh`, choose **2**, or run `bash start.sh --express`. The
assistant reuses your workspace, builds `my-hello.compact`, lists the generated
`managed/my-hello/` artifacts, and stops at Stage I. No wallet or funds are
needed for the compiler lesson. At H, choose **2** to create/view the issuer
wallet (using a hidden local encryption password), then obtain tNIGHT via the
[official Preview faucet](https://midnight-tmnight-preview.nethermind.dev/).
Register NIGHT for DUST before attempting to deploy.

**Security:** Enter accepts safe defaults during learning. It NEVER authorizes
an on-chain transaction. Approval uses a visible `1` followed by another visible
`1` for the final deployment gate, or `0` to cancel. If Preview sync is not
confirmed, no deployment success is reported.


### New wallet stage H

The new **Stage H** comes before deployment and teaches wallet creation, encryption, 24-word recovery (new wallets), encrypted-vault location, optional USB backups, faucet funding and DUST registration. **Stage I** then handles deployment. Follow [Wallet Onboarding](docs/WALLET-ONBOARDING.md). Never disclose recovery words or private keys in support messages.

### Wallet password mistakes

You have three attempts to enter the local encrypted wallet password. The terminal will not show the typed password, but will show how many attempts remain. If all three fail, your wallet remains encrypted and the current operation stops safely. Correct the password and resume your project with `bash start.sh --resume CONTRACT_NAME`. No blockchain registration or deployment is sent after an unsuccessful unlock.


## After Stage I: interact with your deployed contract (v2.2.2)

This is an optional workshop after all nine Guided stages are complete. Start
`bash start.sh --menu`, select **12** to read the public ledger, then choose
**13** to call Hello World's `storeMessage` circuit with a public test message.
Authorization is always a separate visible `1` or `0`; selecting option 13
alone does not authorize a transaction. Check receipts using **15**. If the
network times out after a submission, select **14** before considering any retry.
Back up your encrypted wallet and contract private-state store first. See
`UPGRADE-v2.2.2.md`.
