# NixOS module: `programs.sn-studio.enable` installs SN Studio for every user, `sync.enable` adds
# the StarNote copy timer as a user timer. A user timer starts for everyone who logs in; for a
# user without the `starnote` rclone remote it fails and logs an error each time, so prefer the
# home-manager module when only some users sync. The remote is made once by hand: see
# home-manager.nix for why it stays out of Nix.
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
      enable = lib.mkEnableOption "a user timer that copies the StarNote folder from Google Drive to ~/StarNote with rclone";
      rclonePackage = lib.mkPackageOption pkgs "rclone" { };
    };
  };

  config = lib.mkMerge [
    (lib.mkIf cfg.enable {
      environment.systemPackages = [ cfg.package ];
    })

    (lib.mkIf cfg.sync.enable {
      environment.systemPackages = [ cfg.sync.rclonePackage ];

      systemd.user.services.${sync.unit} = {
        description = sync.serviceDescription;
        serviceConfig = {
          Type = "oneshot";
          ExecStart = sync.execStart;
        };
      };

      systemd.user.timers.${sync.unit} = {
        description = sync.timerDescription;
        wantedBy = [ "timers.target" ];
        timerConfig = {
          OnStartupSec = sync.firstCopyDelay;
          OnUnitActiveSec = sync.copyInterval;
        };
      };
    })
  ];
}
