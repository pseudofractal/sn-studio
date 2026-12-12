# Home Manager module: `programs.sn-studio.enable` installs SN Studio, `sync.enable` adds the
# timer that copies the StarNote folder from Google Drive to ~/StarNote. The `starnote` rclone
# remote is made once by hand (the app's Linux guide shows how), since rclone rewrites its config
# whenever the Drive token is refreshed and the token must stay out of the Nix store.
snStudioPackages:
{
  config,
  lib,
  pkgs,
  ...
}:

let
  cfg = config.programs.sn-studio;
  sync = import ./sync.nix { rclone = cfg.sync.rclonePackage; };
in
{
  options.programs.sn-studio = {
    enable = lib.mkEnableOption "SN Studio, an unofficial studio for StarNote notebooks";
    package = lib.mkOption {
      type = lib.types.package;
      default = snStudioPackages.${pkgs.stdenv.hostPlatform.system}.default;
      defaultText = lib.literalMD "the SN Studio package from this flake";
      description = "The SN Studio package to install.";
    };
    sync = {
      enable = lib.mkEnableOption "the timer that copies the StarNote folder from Google Drive to ~/StarNote with rclone";
      rclonePackage = lib.mkPackageOption pkgs "rclone" { };
    };
  };

  config = lib.mkMerge [
    (lib.mkIf cfg.enable {
      # The package's desktop entry and MIME type let file managers open `.note` files with it.
      home.packages = [ cfg.package ];
    })

    (lib.mkIf cfg.sync.enable {
      home.packages = [ cfg.sync.rclonePackage ];

      systemd.user.services.${sync.unit} = {
        Unit.Description = sync.serviceDescription;
        Service = {
          Type = "oneshot";
          ExecStart = sync.execStart;
        };
      };

      systemd.user.timers.${sync.unit} = {
        Unit.Description = sync.timerDescription;
        Timer = {
          OnStartupSec = sync.firstCopyDelay;
          OnUnitActiveSec = sync.copyInterval;
        };
        Install.WantedBy = [ "timers.target" ];
      };
    })
  ];
}
