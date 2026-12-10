{
  description = "SN Studio: an unofficial studio for StarNote notebooks, in the browser";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      eachSystem = nixpkgs.lib.genAttrs systems;
    in {
      devShells = eachSystem (system:
        let pkgs = import nixpkgs { inherit system; };
        in {
          default = pkgs.mkShell {
            # poppler-utils renders exported PDFs for visual checks.
            packages = with pkgs; [ nodejs_24 poppler-utils ];
            shellHook = ''
              export PATH="$PWD/node_modules/.bin:$PATH"
              echo "sn-studio: npm ci; npm run dev"
            '';
          };
        });
    };
}
