{
  description = "SN Studio: an unofficial studio for StarNote notebooks";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      eachSystem = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = eachSystem (pkgs: {
        default = pkgs.callPackage ./nix/package.nix { };
        sn-studio = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
      });

      apps = eachSystem (pkgs: {
        default = {
          type = "app";
          program = nixpkgs.lib.getExe self.packages.${pkgs.stdenv.hostPlatform.system}.default;
          meta.description = "Run SN Studio";
        };
      });

      overlays.default = final: _prev: {
        sn-studio = final.callPackage ./nix/package.nix { };
      };

      homeManagerModules.default = import ./nix/home-manager.nix self.packages;
      nixosModules.default = import ./nix/nixos.nix self.packages;

      devShells = eachSystem (pkgs: {
        default = pkgs.mkShell {
          # poppler-utils renders exported PDFs for visual checks; rclone tries the Linux sync guide;
          # xvfb-run gives Electron checks a display that always draws (see AGENTS.md).
          packages =
            with pkgs;
            [
              nodejs_24
              poppler-utils
              rclone
            ]
            ++ lib.optionals stdenv.hostPlatform.isLinux [ xvfb-run ];
          shellHook = ''
            export PATH="$PWD/node_modules/.bin:$PATH"
            echo "sn-studio: npm ci; npm run dev"
          '';
        };
      });

      formatter = eachSystem (pkgs: pkgs.nixfmt);
    };
}
