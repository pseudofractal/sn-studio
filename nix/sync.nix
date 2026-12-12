# The StarNote copy timer from the app's Linux guide (desktop/linuxSetup.cts), shared by the
# home-manager and NixOS modules. tests/nixFlake.test.ts checks these values against the guide.
{ rclone }:
{
  unit = "sn-studio-starnote-copy";
  serviceDescription = "Copy the StarNote folder from Google Drive for SN Studio";
  timerDescription = "Copy the StarNote folder from Google Drive every 2 minutes";
  # Read-only copy of the `starnote` remote's StarNote folder; `%h` is the home folder.
  execStart = "${rclone}/bin/rclone copy starnote:StarNote %h/StarNote --fast-list";
  firstCopyDelay = "1min";
  copyInterval = "2min";
}
