# Maintainer guide: publish once, send students one official link

**Status:** The deliverable is a **local, publish-ready Git/npm source tree**. Neither GitHub nor npm has been published by this ChatGPT session. Do not share a placeholder repository URL as if it were live.

## 1. Choose and create the official repository

Suggested repository name: `coxy-midnight-developer-toolkit`. Choose the GitHub organization/account that owns it. Create a public repository under that account after a contributor/security review. Set the repository's release license to MIT only if the owners approve the terms in `LICENSE` (also review any bundled borrowed code and examples). Upload the source tree but **not** issuer wallet vaults, user data, `.env`, `managed/` or `node_modules/`.

From a normal local copy of the release folder:

```bash
git init
git add .
git status --short          # inspect; NO seeds or wallet files
git commit -m 'Coxy Midnight student toolkit v2.1.0'
git branch -M main
git remote add origin https://github.com/YOUR-ORG/coxy-midnight-developer-toolkit.git
git push -u origin main
```

Replace `YOUR-ORG` with the actual repository owner. Do not commit private issuer secrets. Enable GitHub secret scanning and branch protection.

## 2. Claim/check the npm package name

The proposed npm name is `coxy-midnight-developer-toolkit` but **availability is not yet checked**. From the project directory on a machine with Node/npm:

```bash
npm view coxy-midnight-developer-toolkit version
npm pack --dry-run
npm test
```

If `npm view` finds an existing owner, **do not attempt to take over their name**; switch to a scope you control, such as `@YOUR-NPM-ORG/coxy-midnight-developer-toolkit`, and update `package.json`. Update the `repository` field to the real GitHub repository URL before publishing.

The package contains a small CLI wrapper. On Linux/WSL2 after it has been published:

```bash
npm install -g coxy-midnight-developer-toolkit
coxy-midnight start
coxy-midnight templates
coxy-midnight new lesson1 --template hello
coxy-midnight compile lesson1
```

This cannot bootstrap a machine without Node/npm. Fresh-OS students should use the GitHub source ZIP or a trusted initial bootstrap.

## 3. Publish with npm Trusted Publishing (OIDC)

Preferred: GitHub Actions **Trusted Publisher**. Read https://docs.npmjs.com/trusted-publishers/. Configure the exact GitHub organization, repository and workflow name in npm. Copy `docs/workflows/publish.example.txt` to `.github/workflows/publish.yml` only after verifying the project package name and matching `repository.url`. Trusted publishing avoids a long-lived npm token and can automatically generate provenance for public packages. On the initial publish, complete any account/package permissions required by npm.

Do not ask students to paste npm tokens, wallet private keys or authentication secrets into a course chat. Package changes should pass offline tests and a fresh Linux/Windows WSL2 acceptance run before release.

## 4. One real URL for students

Once GitHub is public, use the actual URL you control on the course website. Since Git itself is not included in a fresh OS, offer both:

- **Git route:** `git clone <real-URL>` → `cd coxy-midnight-developer-toolkit` → `bash start.sh`.
- **No Git route:** open the same GitHub repository → **Code → Download ZIP** → extract → `bash start.sh` (Linux) or `./start.ps1` (Windows).

After npm publication, optionally provide `npm install -g coxy-midnight-developer-toolkit` to experienced students who already have Node.

## 5. Release checklist

- [ ] Repository created under verified ownership
- [ ] Package name ownership confirmed
- [ ] `repository.url` points to that exact repo
- [ ] License reviewed and approved
- [ ] No keys, wallets, backups, private-state stores or passwords in git/npm tarball
- [ ] Node 24, Compact 0.37 and all pinned SDK versions installed and verified on fresh Ubuntu
- [ ] Windows WSL2 Ubuntu + Docker Desktop integration smoke tested
- [ ] Real Compact compile of **each** bundled template verified (not just mock tests)
- [ ] Local Hello World deployment accepted against an approved Ledger 9 example
- [ ] Preview deploy/reconciliation accepted by a developer with a funded test wallet
- [ ] Nix `flake.lock` generated, reviewed and committed
- [ ] Docker base image digest + Compact installer hash pinned and audited
- [ ] Trusted publisher enabled, release tagged, npm package provenance verified
