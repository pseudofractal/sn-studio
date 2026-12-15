# Privacy policy

SN Studio is an unofficial, open-source desktop app for StarNote notebooks. This policy covers the
app and the Google sign-in client that its Linux sync guide sets up for rclone. Last updated
12 December 2026.

## The app

SN Studio collects nothing. It makes no network requests and blocks them in its window, so there
are no uploads, analytics, remote fonts or accounts. It reads the notebooks you open and keeps
your settings, recent shelf, fonts and edits on your computer. The README's Privacy section lists
where each is stored. Links in the setup guide open in your web browser, not in the app.

With the Linux guide's rclone copy, SN Studio starts rclone to bring an open notebook up to date,
when the notebook opens and when you click its sync ring. rclone, not the app, then downloads that
notebook's folder from your Drive as described below.

## Google Drive access through rclone

On Linux, the setup guide has you create a Google sign-in client of your own and use it with
[rclone](https://rclone.org) to copy the StarNote folder from your Google Drive to `~/StarNote`.

- **Access requested.** The client asks for the read-only scope
  `https://www.googleapis.com/auth/drive.readonly`. rclone uses it only to download the StarNote
  folder. Nothing is written to, changed in or deleted from your Drive.
- **Where the token is kept.** The token Google issues is stored only in rclone's configuration
  file on your computer, `~/.config/rclone/rclone.conf`. SN Studio never reads that file.
- **Where your data goes.** The files rclone copies stay on your computer. Nothing is sent to the
  developer of SN Studio or to anyone else, and no data is used for advertising, sold or shared.
- **Who uses it.** Each client is used by the person who created it, for their own Drive.

## Removing access

Revoke the client's access at any time under
[Third-party apps & services](https://myaccount.google.com/connections) in your Google account.
Delete the `starnote` remote with `rclone config delete starnote`, and the copied files by
deleting `~/StarNote`.

## Contact

Questions go to the project's
[GitHub issues](https://github.com/pseudofractal/sn-studio/issues).
