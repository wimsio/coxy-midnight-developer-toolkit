# GitHub + npm Distribution Guide — Coxy Midnight Toolkit v2.2.3

**Release state:** packaged locally, **NOT yet pushed to a verified GitHub repository or published to the npm registry**. This document is for an authorized maintainer. Do not paste credentials, npm access tokens or wallet secrets into ChatGPT or a GitHub issue.

## 1. Choose and verify the official owner

1. Decide the actual GitHub organization/user owner of `coxy-midnight-developer-toolkit` and who is authorized to release it. The present GitHub connector returned **no accessible repositories**, so no remote repository could be selected for this build.
2. Create an empty **public** GitHub repository under that owner; enable 2FA, branch protection and security scanning.
3. Decide whether the npm package name `coxy-midnight-developer-toolkit` is available and controlled by the same maintainers. If not, choose an owned scope (e.g. `@OWNED_SCOPE/coxy-midnight-developer-toolkit`), update `package.json`, tests, documentation and workflow checks **before** releasing.
4. Review the MIT license and ownership of all bundled source and samples.

## 2. Verify the source locally

```bash
cd /path/to/coxy-midnight-developer-toolkit
bash scripts/release-verify.sh
npm pack --dry-run
# No wallet files in the source:
git status --short
```

Check that `wallet.enc.json`, `student-interactions`, private-state files, `.env`, `.coxy-workspace`, `managed/`, `node_modules/` and recovery files are ignored and absent from the Git tree and npm tarball. Do not include a funded wallet in distribution archives.

## 3. Initialize or push the official Git repository

If the downloaded archive is not a Git working tree:

```bash
git init -b main
git add .
git status --short
git commit -m "Release Coxy Midnight Toolkit v2.2.3"
```

If the package includes a verified Git bundle, cloning the bundle preserves historical commits; do not `git init` on top of the bundle clone.

Then add the **actual** owner URL, and publish only after reviewing the changed files:

```bash
# Replace OWNER only with the organization you actually control.
git remote add origin https://github.com/OWNER/coxy-midnight-developer-toolkit.git
git push -u origin main
```

Add the matching `package.json` repository field:

```json
"repository": {
  "type": "git",
  "url": "git+https://github.com/OWNER/coxy-midnight-developer-toolkit.git"
}
```

This URL is an example and must not appear as a live link in the published package until replaced.

## 4. Configure npm Trusted Publishing (recommended)

1. Sign in to the npm website with an authorized maintainer account and verify package name ownership / initial publish eligibility.
2. Under the package's **Trusted Publisher** settings configure: the exact GitHub owner, repository and workflow filename `publish.yml`, with an optional protected `npm-publish` GitHub environment.
3. Set up the GitHub environment `npm-publish` (optional reviewers or required approvals; the workflow expects this environment name).
4. Ensure the public GitHub repository points to the audited source, the package version matches the Git tag, and the tests pass.
5. Make a reviewed, signed/annotated tag, e.g. `git tag -a v2.2.3 -m "Coxy Midnight Toolkit v2.2.3"`, then `git push origin v2.2.3`.
6. Manually run the GitHub **Publish approved Coxy Midnight release** workflow with the reviewed tag. It checks version and owner, reruns tests, and invokes `npm publish --access public` using OIDC (no stored npm token).
7. Inspect the actual npm registry page, package files, provenance evidence, release tag and GitHub Actions logs before telling students to install it.

**Initial publication:** package-name ownership and npm's first-publish authorization may require interactive steps on npmjs.com before OIDC can take over. Do not run `npm publish` without knowing which account owns the name. npm CLI/Node versions must meet the Trusted Publisher requirements.

## 5. GitHub CI and release assets

- `.github/workflows/ci.yml` runs the full offline regression suite and verifies package contents.
- `.github/workflows/publish.yml` is **manual-only**, no automatic publish on every commit.
- Upload the verified source ZIP, npm tarball, checksums, specification and user manual as a GitHub Release after approving the publication.
- Reproduce version tags and SHA256 checksums in release notes. GitHub source alone is not proof of a successful live Preview transaction.

## 6. Docker and Nix verification gates

- Build Docker via `docker compose --profile cli build toolkit`; boot toolkit and proof-server separately, verify named volume persistence and connection configuration.
- For Nix, run `nix flake lock`, review/commit the lockfile, test `nix develop`, `nix run . -- --menu`, YAD on a display and Compact compatibility.
- Record tests as **not executed** until somebody has actually run them on Linux/Nix/Docker.
- Before calling Docker reproducible, pin its image by digest and review/pin the Compact installer checksum.

## 7. Current publication blockers

1. No authenticated writable GitHub repo was exposed by the available connector.
2. No npm registry publishing capability or maintainer authentication was available.
3. No live Docker daemon or Nix runtime was present to execute those acceptance tests.
4. npm name ownership and target repository URL have not been verified.

The complete package and workflows are ready for an authorized maintainer to finalize; **nothing was silently published**.

## Official sources

- https://docs.npmjs.com/trusted-publishers/
- https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/
- https://docs.github.com/en/actions/
- https://docs.docker.com/compose/
- https://nix.dev/concepts/flakes
