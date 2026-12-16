# Privacy policy

SN Studio is an unofficial, open-source desktop app and website for StarNote notebooks. This policy
covers the desktop app, the website and browser viewer, and the Google sign-in client that the Linux
sync guide sets up for rclone. Last updated 17 December 2026.

## The desktop app

The desktop app collects nothing. It makes no network requests and blocks them in its window, so
there are no uploads, analytics, remote fonts or accounts. It reads the notebooks you open and keeps
your settings, recent shelf, fonts and edits on your computer. The README's Privacy section lists
where each item is stored. Links in the setup guide open in your web browser, not in the app.

The desktop app also keeps a local diagnostic log, `logs/sn-studio.log` (up to 1 MB plus three
backups), in its user data folder. It records app startup, errors, warnings and crash details, and
may include file names or paths from error messages. Nothing is sent automatically. When you choose
**Report on GitHub…** in a crash, or after opening **Report a problem** from About, an error message
or the right-click menu, the app saves `report.txt` in `Downloads/SN Studio reports`, opens that
folder and opens a new GitHub issue page in your browser with the report details and recent log
prefilled. A GitHub account is needed to submit an issue, and GitHub issues are public. The
**Anonymize log** checkbox is on by default and hides the home folder, user name, computer name,
current notebook file name and path, email addresses, links, tokens and UUID-style IDs where
matched. Untick it to include the raw log. **Save report** only saves the folder. Delete the log or
report folders at any time.

With the Linux guide's rclone copy, SN Studio starts rclone to bring an open notebook up to date
when the notebook opens and when you click its sync ring. rclone, not the app, downloads that
notebook's folder from your Drive as described below.

## The website and browser viewer

The website is a static site hosted on GitHub Pages. It has no accounts, cookies, analytics,
tracking scripts, advertising or remote fonts. Its scripts, styles, fonts and PDF.js helpers are
served from the same site. GitHub Pages, like any host, receives ordinary web requests (such as IP
address and browser details) under GitHub's privacy statement. Links to GitHub Releases open GitHub
in your browser. The site's release metadata is fetched from the public GitHub API when the site is
built, not by visitors.

The browser viewer runs on your device. Files you open are read there, and exports are downloaded
through your browser. Nothing is uploaded. Recents, page covers, saved `.note` file bytes and user
fonts stay in this browser's IndexedDB (`sn-studio-web`), and settings stay in its `localStorage`.
They are not sent to the developer or anyone else. You can remove one recent notebook with
**Forget** (right-click it), clear the shelf with **Forget all**, or turn off **List notebooks opened
here on the start page** in Settings. Clearing site data in your browser also removes everything the
viewer stored. Syncing and a `.note` save folder exist only in the desktop app.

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
