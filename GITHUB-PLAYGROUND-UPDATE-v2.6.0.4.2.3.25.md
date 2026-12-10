# GitHub publishing checklist — Coxy Midnight Local Compact Playground v2.6.0.4.2.3.25

Repository: https://github.com/wimsio/coxy-midnight-developer-toolkit
Base checked: `main` (existing CLI toolkit v2.2.3)

## Files in this ZIP

- `developer/operator-studio/`: 29 application, launcher, documentation-license and example integration files. (New folder on GitHub.)
- `developer/tests/`: 16 JavaScript test files. (New folder on GitHub.)
- `README-v2.6.0.4.2.3.25.md`: Playground-specific release notes; does not overwrite the original `README.md`.
- `SHA256SUMS-GITHUB-v26042325.txt`: hashes of every included application/test/documentation file in this GitHub-specific package.

Excluded: `developer/operator-studio/index.v23.backup.html` and `developer/operator-studio/preview-index-v22.html` (obsolete UI snapshots).

Do not copy local wallet data, secret material, private-state folders, `managed/`, checkpoint files, `node_modules/`, or local development `.env` files into GitHub.

## Safe upload procedure on an existing local clone

From a CLEAN, freshly updated clone of `wimsio/coxy-midnight-developer-toolkit`:

```bash
cd /path/to/coxy-midnight-developer-toolkit
git status --short
# Inspect the ZIP first, then extract into the repository root:
unzip -l ~/Downloads/Coxy-Midnight-v2.6.0.4.2.3.25-GitHub-Additions.zip
unzip -o ~/Downloads/Coxy-Midnight-v2.6.0.4.2.3.25-GitHub-Additions.zip -d .
# Generated dependency files are local-only:
printf '\n# Locally downloaded browser dependency; install via install-dialogs.sh\ndeveloper/operator-studio/vendor/\n' >> .gitignore
node --test developer/tests/*.test.mjs
git status --short
# Stage only the new Playground files and intended metadata:
git add developer/operator-studio developer/tests README-v2.6.0.4.2.3.25.md SHA256SUMS-GITHUB-v26042325.txt GITHUB-PLAYGROUND-UPDATE-v2.6.0.4.2.3.25.md .gitignore
git diff --cached --stat
git diff --cached --check
# Commit/push only after review; a pull request branch is preferable.
```

## Run locally

```bash
cd /path/to/coxy-midnight-developer-toolkit
export COXY_STUDIO_TOOLKIT_ROOT="$PWD"
export COXY_STUDIO_APP_DIR="$HOME/midnight/issuer-app"
bash developer/operator-studio/install-dialogs.sh
bash developer/operator-studio/start-local-studio.sh
```

The Playground binds `127.0.0.1:8765` by default. It has not been proven to work identically with every CLI release; verify the v2.2.3 CLI integration and run full local tests before publishing claims. Custom signer and shielded balance reader `.example.mjs` files are NOT live implementations. Never publish private wallet runtime modules or vaults.
