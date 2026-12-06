{
  description = "Coxy Midnight Developer Toolkit v2.2.3 - Linux devShell and CLI wrapper";
  # Execute `nix flake lock`, review and commit flake.lock for release reproducibility.
  # Compact 0.37.0 is an independently downloaded toolchain, NOT a Nix derivation.
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-25.11";
  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system:
        f (import nixpkgs { inherit system; }));
    in {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [
            nodejs_24 git curl bash coreutils cacert jq unzip gnutar xz
            docker yad
          ];
          shellHook = ''
            export PATH="$HOME/.local/bin:$HOME/.compact/bin:$PATH"
            echo "Coxy Midnight v2.2.3 Nix development shell (Node $(node --version))"
            echo "Use: bash start.sh --menu | bash start.sh --gui"
            echo "Compact must be installed separately at 0.37.0; Docker daemon is not bundled."
          '';
        };
      });
      # Convenience app runs from the CHECKED-OUT project directory, not the
      # immutable Nix store (the learner may write workspace/source files).
      packages = forAllSystems (pkgs: {
        default = pkgs.writeShellApplication {
          name = "coxy-midnight";
          runtimeInputs = with pkgs; [ bash coreutils nodejs_24 git curl unzip gnutar xz ];
          text = ''
            if [ ! -f ./start.sh ]; then
              echo 'Run nix run from your Coxy toolkit checkout.' >&2
              exit 2
            fi
            exec bash ./start.sh "$@"
          '';
        };
      });
      apps = forAllSystems (pkgs: {
        default = {
          type = "app";
          program = "${self.packages.${pkgs.system}.default}/bin/coxy-midnight";
        };
      });
    };
}
