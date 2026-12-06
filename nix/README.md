# Nix / NixOS / nix-darwin guidance

The current toolkit's Compact binaries are built for Linux. Use Linux x86_64
or Ubuntu WSL2 on Windows; the devShell may evaluate on aarch64-linux, but Compact
compatibility has not been verified there.

```bash
nix --extra-experimental-features 'nix-command flakes' flake lock
# REVIEW the newly generated flake.lock, then commit it with the release.
nix --extra-experimental-features 'nix-command flakes' develop
bash start.sh --check
bash start.sh --menu
bash start.sh --gui  # only if desktop X11/Wayland/WSLg exists
```

`nix run . -- --menu` is also provided and runs the checked-out project.
The Nix shell supplies Node 24, git, curl, Bash, YAD, Docker CLI and other utilities.
It **does not** install Compact 0.37.0, start Docker, fetch a proof server, or
provision wallet credentials without user confirmation. The normal toolkit
preflight and setup can install Compact separately if needed.

A lockfile is intentionally NOT invented or checked in without evaluating Nix
against a real nixpkgs revision. Until `flake.lock` is generated, reviewed,
and committed, this is not an entirely reproducible Nix distribution.
