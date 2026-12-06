# Maintainers — Coxy Midnight Developer Toolkit

**Project steward:** Coxygen Global Pty Ltd

This register identifies **responsibilities**, not verified individuals or permissions. No maintainer handle, private email address or release credential has been invented. A small team may cover multiple areas, but sensitive changes require independent review under [GOVERNANCE.md](GOVERNANCE.md).

## 1. Maintainer responsibilities

| Area | Primary | Backup |
| --- | --- | --- |
| Bash CLI, Command Center, checkpoint/resume and scripts | TODO: consenting GitHub handle | TODO: backup |
| Compact templates, compilation and generated artifacts | TODO: consenting GitHub handle | TODO: backup |
| Midnight SDK, local wallet, DUST and Preview transactions | TODO: qualified maintainer | TODO: independent backup |
| YAD/GTK GUI and Ubuntu/WSLg user experience | TODO: consenting GitHub handle | TODO: backup |
| Docker, Nix and reproducible developer setup | TODO: consenting GitHub handle | TODO: backup |
| Tests, diagnostics, dependency review and GitHub Actions | TODO: consenting GitHub handle | TODO: backup |
| Documentation, npm packaging and release management | TODO: authorized release owner | TODO: alternate publisher |
| Security vulnerability triage | TODO: verified private contact | TODO: independent secure contact |
| Community conduct reports and appeals | TODO: approved confidential contact | TODO: independent alternate |

## 2. Expected duties

1. Help newcomers reproduce a problem and navigate the correct module or documentation.
2. Review changes for correctness, security, compatibility, understandable errors and verified tests.
3. Preserve working wallet, compiled-contract and Preview deployment behavior when modifying core modules.
4. Treat `npm test` and release checks as baseline evidence, not a substitute for real Preview acceptance when relevant.
5. Confirm GitHub/npm permissions, branch protections, tag identities and artifact checksums before any publication.
6. Keep the supported-release table in [SECURITY.md](SECURITY.md) accurate and arrange handovers when ownership changes.

## 3. Decision and access rules

- Changes to authentication, encrypted vault handling, transaction approval, registration, signing, compiler/verifier integration or release workflows need review by someone **other than the author**.
- A maintainer must never ask contributors or students for wallet secrets or grant repository access by documenting credentials here.
- Project authority and operational permission are separate: this document does not grant GitHub, npm, Docker-host or blockchain-signing privileges.
- Introduce `.github/CODEOWNERS` only after confirming that named users or teams accept ownership and repository settings enforce the intended review rule.

## 4. Publication checklist

- [ ] Confirm the actual repository owner and maintainers' GitHub handles.
- [ ] Obtain consent to publish listed names or contacts.
- [ ] Assign and verify security and conduct reporting channels.
- [ ] Name an authorized npm/GitHub release manager and backup.
- [ ] Approve and record the first adoption/review date.

See [Governance](GOVERNANCE.md), [Support](SUPPORT.md) and [Publishing](docs/PUBLISHING-v2.2.3.md).
