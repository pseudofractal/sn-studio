/**
 * Help topics for StarNote sync: how notebooks get to this computer, setup on Windows, macOS and
 * Linux in tabs, and what to check when sync stops working.
 */
import type { HelpTopic } from '../types';

/** Pages named in the sync help; downloads match the interactive setup guide's links. */
const DRIVE_DOWNLOAD = 'https://www.google.com/drive/download/';
const DRIVE_HELP = 'https://support.google.com/drive/answer/10838124';
const DRIVE_MAC_HELP = 'https://support.google.com/drive/answer/12178485';
const DRIVE_OFFLINE = 'https://support.google.com/drive/answer/2375012';
const DRIVE_STREAM_MIRROR = 'https://support.google.com/drive/answer/13401938';
const GOOGLE_CLOUD_DRIVE_API = 'https://console.cloud.google.com/apis/library/drive.googleapis.com';
const GOOGLE_CLOUD_AUTH = 'https://console.cloud.google.com/auth/overview';
const GOOGLE_CLOUD_BRANDING = 'https://console.cloud.google.com/auth/branding';
const GOOGLE_CLOUD_AUDIENCE = 'https://console.cloud.google.com/auth/audience';
const GOOGLE_CLOUD_CLIENTS = 'https://console.cloud.google.com/auth/clients';
const RCLONE_CLIENT_ID = 'https://rclone.org/drive/#making-your-own-client-id';
const RCLONE_DOWNLOAD = 'https://rclone.org/downloads/';
const RCLONE_INSTALL = 'https://rclone.org/install/';
const INSYNC_DOWNLOAD = 'https://www.insynchq.com/downloads';

export const syncTopics: readonly HelpTopic[] = [
  {
    id: 'sync',
    group: 'sync',
    icon: 'sync',
    title: 'Sync and StarNote',
    summary:
      'How StarNote notebooks reach this computer, what the status button and sync ring mean, and what is different on each operating system.',
    keywords: [
      'sync',
      'starnote',
      'drive',
      'google drive',
      'rclone',
      'ring',
      'status',
      'folder',
      'copy',
      'offline',
      'delay',
      'update',
      'tab dot',
      'windows',
      'macos',
      'linux',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'StarNote syncs notebooks to a StarNote folder in your Google Drive. SN Studio never connects to Google Drive. It reads a copy of that folder on this computer, kept up to date by a sync tool: Google Drive for desktop on Windows and macOS, or an rclone copy on Linux.',
      },
      {
        kind: 'figure',
        figure: 'sync-flow',
        caption:
          'One-way flow into SN Studio: StarNote writes to Google Drive, your sync tool copies the StarNote folder to this computer, and SN Studio reads that folder. It never writes back to your sync folder or to Google Drive.',
      },
      { kind: 'heading', text: 'How a change gets here' },
      {
        kind: 'steps',
        items: [
          {
            title: 'StarNote uploads it to Google Drive',
            text: 'When Syncing with Google Drive is on in StarNote and the tablet or phone is online, StarNote syncs the change to the StarNote folder in your Google Drive. How quickly this happens depends on StarNote and your connection.',
          },
          {
            title: 'Your sync tool copies Drive to this computer',
            text: 'Drive for desktop on Windows and macOS copies new files while it runs. On Linux, the copy timer runs rclone about every two minutes. You can also click a notebook’s sync ring on Linux to copy just that notebook right away.',
          },
          {
            title: 'SN Studio reads the new files',
            text: 'The folder watcher notices the changed files. An open notebook updates within a moment. Other notebooks pick up the new version when you open them. Your edits are reapplied on top, and any clashes with StarNote become conflicts.',
          },
        ],
      },
      {
        kind: 'p',
        text: 'That is why a change made in StarNote does not appear in SN Studio instantly: two copies have to happen first, from StarNote to Google Drive and from Google Drive to this computer. If one of them has not run yet, wait a moment or see **Sync troubleshooting**.',
      },
      { kind: 'heading', text: 'What the status words mean' },
      {
        kind: 'definitions',
        items: [
          {
            term: 'StarNote folder',
            text: 'A notebook read from the followed StarNote sync folder. Its tab has a small dot for its state. A local `.note` file opened from this computer has a hollow dot instead. On Linux, a synced notebook can be checked against Drive when you open it. Elsewhere the status button says **StarNote folder** because the sync tool does the checking.',
          },
          {
            term: 'Synced and Up to date',
            text: 'On Linux with the guide’s rclone copy, the sync ring checks a notebook with Google Drive when you open it and when you click the ring. A green ring and **Synced** mean rclone found nothing newer for that notebook at the last check. The tooltip says **Up to date with Google Drive as of** the time of that check.',
          },
          {
            term: 'Checking and Copying',
            text: 'A blue turning arc means rclone is comparing files with Drive. Once it finds new files, the blue arc fills as they copy: **Copying** shows the percentage. A copy usually takes a few seconds. A large notebook or a slow connection takes longer.',
          },
          {
            term: 'Sync failed',
            text: 'A red ring with an exclamation mark means the check or copy failed. Hover the ring or open the status button for the reason, such as a missing remote, an expired sign-in or no connection. The last successful sync time is kept there too, so you know how fresh the local copy is.',
          },
        ],
      },
      { kind: 'heading', text: 'The sync ring (Linux only)' },
      {
        kind: 'p',
        text: 'On Linux with the setup guide’s rclone copy in `~/StarNote`, a ring sits beside the status button in the reading toolbar. It appears only when SN Studio runs on Linux outside a Flatpak sandbox, finds rclone, and follows `~/StarNote`. On Windows, macOS, with another sync folder or in Flatpak, there is no ring. The status button and tab dot still show what SN Studio knows.',
      },
      {
        kind: 'figure',
        figure: 'sync-ring',
        caption:
          'The sync ring: a turning blue arc while rclone checks Drive, a blue arc that fills as files copy, a green ring when the notebook is up to date, and a red ring with ! when a check or copy fails.',
      },
      {
        kind: 'p',
        text: 'Click the ring to copy that notebook’s folder now. Hover it, or look at the sync row in the status button, for the last sync time, any failure reason, when new files last arrived, and when the copy timer runs next. The countdown is read from your systemd user timer while the ring is hovered or focused.',
      },
      {
        kind: 'p',
        text: 'Opening a synced notebook checks Drive automatically on Linux. To stop that and check only when you click the ring, turn off **Check for new files when a synced notebook opens** in **Settings > Sync**. The automatic copy timer still runs about every two minutes. On Windows and macOS, Drive for desktop keeps the folder up to date instead.',
      },
      { kind: 'heading', text: 'What changes on each computer' },
      {
        kind: 'tabs',
        label: 'Choose your computer',
        tabs: [
          {
            platform: 'windows',
            label: 'Windows',
            blocks: [
              {
                kind: 'p',
                text: `On Windows, [Google Drive for desktop](${DRIVE_DOWNLOAD}) keeps the StarNote folder up to date. It starts with Windows and shows an icon in the taskbar’s notification area. While it runs, changes it downloads reach SN Studio as soon as the files arrive. There is no sync ring. **Set up Google Drive sync** has the Windows steps.`,
              },
              {
                kind: 'p',
                text: 'By default SN Studio keeps your edits in `StarNote\\SN Studio`, inside the StarNote folder. Drive for desktop uploads that folder to your Google Drive beside StarNote’s own files. To keep edits and journal entries on this PC only, choose a save folder outside StarNote in **Settings**.',
              },
            ],
          },
          {
            platform: 'macos',
            label: 'macOS',
            blocks: [
              {
                kind: 'p',
                text: `On macOS, [Google Drive for desktop](${DRIVE_DOWNLOAD}) works the same way: it runs from the menu bar and keeps the StarNote folder current. There is no sync ring. Changes arrive as Drive updates the folder. **Set up Google Drive sync** has the macOS steps.`,
              },
              {
                kind: 'p',
                text: 'By default your edits are kept in `StarNote/SN Studio` inside the StarNote folder, which Drive for desktop uploads to your Google Drive beside StarNote’s files. To keep edits and journal entries on this Mac only, choose a save folder outside StarNote in **Settings**.',
              },
            ],
          },
          {
            platform: 'linux',
            label: 'Linux',
            blocks: [
              {
                kind: 'p',
                text: `Google makes no Drive for desktop for Linux. The Linux guide sets up a read-only remote called \`starnote\` in [rclone](${RCLONE_DOWNLOAD}), copies \`starnote:StarNote\` to \`~/StarNote\`, and adds a systemd user timer that repeats the copy about every two minutes (or a cron line where systemd does not run). [Insync](${INSYNC_DOWNLOAD}) (paid) also syncs Google Drive if you point SN Studio at its StarNote folder.`,
              },
              {
                kind: 'p',
                text: 'The sync ring appears for the guide’s `~/StarNote` copy outside Flatpak. `rclone copy` only downloads, so `StarNote/SN Studio` stays on this computer and is not uploaded. A Flatpak build cannot see rclone or add the timer. Run the commands in a terminal and give the sandbox access to `~/StarNote`, as the setup guide shows.',
              },
            ],
          },
        ],
      },
      { kind: 'heading', text: 'Library folders and titles' },
      {
        kind: 'p',
        text: 'The sync folder stores no notebook titles. SN Studio takes a title from the notebook’s newest manual backup in your StarNote folder, else from the name of its PDF, else a short ID. On the start page, **Browse folders** groups synced notebooks by the StarNote library folder recorded in their newest backup. It reads those records once when you open it, so a backup made later shows on the next launch.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'SN Studio never writes to the StarNote folder',
        text: 'It only reads the copy on this computer. To bring your edits into StarNote, save a `.note` copy and open or import it there. See **Where your edits go**, **Set up Google Drive sync** and **Privacy and files**.',
      },
    ],
    related: ['sync-setup', 'sync-troubleshooting', 'edits'],
  },

  {
    id: 'sync-setup',
    group: 'sync',
    icon: 'setup',
    title: 'Set up Google Drive sync',
    summary:
      'Step-by-step setup for Windows, macOS and Linux, from turning on StarNote sync to choosing the folder in SN Studio.',
    keywords: [
      'setup',
      'set up',
      'install',
      'drive for desktop',
      'rclone',
      'google cloud',
      'systemd',
      'timer',
      'windows',
      'macos',
      'linux',
      'google drive',
      'folder',
      'offline',
      'mirror',
      'choose folder',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'These instructions match the setup guide built into SN Studio. The interactive guide, opened with the button below or **Set up sync** on the start page, detects this computer, checks whether Drive or rclone is installed, can turn on the Linux copy timer, and searches for the StarNote folder. The tabs here are the reference version you can read from anywhere.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'First, on all computers: turn on sync in StarNote',
        text: 'On your tablet or phone, open StarNote’s settings, turn on syncing with Google Drive, and sign in with your Google account. Leave StarNote online until it has synced. To check, open Google Drive in a browser: it should contain a **StarNote** folder with a **sync** folder inside.',
      },
      {
        kind: 'tabs',
        label: 'Choose your computer',
        tabs: [
          {
            platform: 'windows',
            label: 'Windows',
            blocks: [
              {
                kind: 'figure',
                figure: 'windows-drive',
                caption:
                  'On Windows, Drive for desktop shows My Drive under a drive letter, usually G:. Mark StarNote available offline so its files download to this PC as StarNote changes them.',
              },
              { kind: 'heading', text: '1. Install Google Drive for desktop' },
              {
                kind: 'steps',
                items: [
                  {
                    title: 'Download the installer',
                    text: `[Download Google Drive for desktop](${DRIVE_DOWNLOAD}) and run \`GoogleDriveSetup.exe\`.`,
                  },
                  {
                    title: 'Sign in',
                    text: 'Follow the installer, then choose **Sign in with browser** and sign in with the same Google account StarNote syncs to.',
                  },
                ],
              },
              {
                kind: 'p',
                text: `Drive for desktop starts with Windows and shows its icon in the notification area of the taskbar. If you do not see it, open Google Drive from the Start menu. Google’s guide: [Use Google Drive for desktop](${DRIVE_HELP}).`,
              },
              { kind: 'heading', text: '2. Keep the StarNote folder on this PC' },
              {
                kind: 'p',
                text: 'Drive for desktop streams files at first: they show in File Explorer but download only when opened. Make the StarNote folder available offline so every change StarNote makes downloads as it arrives.',
              },
              {
                kind: 'steps',
                items: [
                  {
                    title: 'Open Google Drive',
                    text: 'Open File Explorer and click **Google Drive (G:)** in the sidebar. The drive letter can differ if another drive already uses G:.',
                  },
                  {
                    title: 'Find StarNote',
                    text: 'Open **My Drive**.',
                  },
                  {
                    title: 'Make it available offline',
                    text: 'Right-click **StarNote**, choose **Offline access**, then **Available offline**. On Windows 11, click **Show more options** first if the menu does not list it.',
                  },
                  {
                    title: 'Wait for the download',
                    text: 'Wait for the first download to finish. The Drive icon in the taskbar shows its progress.',
                  },
                ],
              },
              {
                kind: 'p',
                text: `Instead of one folder, Drive can mirror all of My Drive: open Drive for desktop’s settings, **Preferences**, then **Mirror files**. That keeps a full copy of everything in My Drive, not only StarNote, and uses disk space to match. Google’s guides: [Use files offline](${DRIVE_OFFLINE}), [Stream and mirror files](${DRIVE_STREAM_MIRROR}).`,
              },
              { kind: 'heading', text: '3. Choose the folder in SN Studio' },
              {
                kind: 'p',
                text: 'In the setup guide’s last step, click **Find StarNote**, or choose the folder in **Settings**. The usual path is `G:\\My Drive\\StarNote` (with your actual drive letter). If you mirror files, it may be under `C:\\Users\\<you>\\My Drive\\StarNote`.',
              },
              { kind: 'heading', text: 'Once it is set up' },
              {
                kind: 'list',
                items: [
                  'Notebooks update in SN Studio as soon as Drive for desktop downloads StarNote’s changes.',
                  'Edits are kept in `StarNote\\SN Studio` by default, and Drive for desktop uploads that folder to Google Drive beside StarNote’s files. To keep edits only on this PC, choose a save folder outside StarNote in **Settings**.',
                  'SN Studio only reads StarNote’s files. There is no sync ring on Windows. Open the status button to see where a notebook came from.',
                ],
              },
            ],
          },
          {
            platform: 'macos',
            label: 'macOS',
            blocks: [
              {
                kind: 'figure',
                figure: 'mac-drive',
                caption:
                  'On macOS, enable Google Drive under Finder’s Locations, then make StarNote available offline so its files download as StarNote changes them.',
              },
              { kind: 'heading', text: '1. Install Google Drive for desktop' },
              {
                kind: 'steps',
                items: [
                  {
                    title: 'Open the installer',
                    text: `[Download Google Drive for desktop](${DRIVE_DOWNLOAD}) and open \`GoogleDrive.dmg\`.`,
                  },
                  {
                    title: 'Run the package',
                    text: 'Double-click `GoogleDrive.pkg` and follow the installer. It asks for your Mac’s password.',
                  },
                  {
                    title: 'Sign in',
                    text: 'Open Google Drive from Applications and sign in with the same Google account StarNote syncs to.',
                  },
                  {
                    title: 'Enable it in Finder',
                    text: 'In Finder, click **Google Drive** under **Locations** in the sidebar, then click **Enable** at the top right if Finder shows it. Without this, macOS does not show your Drive files.',
                  },
                ],
              },
              {
                kind: 'p',
                text: `Google’s guide: [Use Drive for desktop on macOS](${DRIVE_MAC_HELP}).`,
              },
              { kind: 'heading', text: '2. Keep the StarNote folder on this Mac' },
              {
                kind: 'p',
                text: 'Drive for desktop streams files at first: they show in Finder but download only when opened. Make the StarNote folder available offline so every change StarNote makes downloads as it arrives.',
              },
              {
                kind: 'steps',
                items: [
                  {
                    title: 'Open My Drive',
                    text: 'In Finder, click **Google Drive** in the sidebar and open **My Drive**.',
                  },
                  {
                    title: 'Make StarNote available offline',
                    text: 'Control-click **StarNote**, choose **Offline access**, then **Available offline**.',
                  },
                  {
                    title: 'Wait for the download',
                    text: 'Wait for the first download to finish. The Drive icon in the menu bar shows its progress.',
                  },
                ],
              },
              {
                kind: 'p',
                text: `Instead of one folder, Drive can mirror all of My Drive: open Drive for desktop’s settings, **Preferences**, then **Mirror files**. That keeps a full copy of everything in My Drive and uses disk space to match. Google’s guides: [Use files offline](${DRIVE_OFFLINE}), [Stream and mirror files](${DRIVE_STREAM_MIRROR}).`,
              },
              { kind: 'heading', text: '3. Choose the folder in SN Studio' },
              {
                kind: 'p',
                text: 'In the setup guide’s last step, click **Find StarNote**, or choose the folder in **Settings**. On macOS 12.1 and later, Drive for desktop keeps My Drive under `~/Library/CloudStorage/GoogleDrive-<account>/My Drive/StarNote`. Older builds use `~/Google Drive/My Drive/StarNote`.',
              },
              { kind: 'heading', text: 'Once it is set up' },
              {
                kind: 'list',
                items: [
                  'Notebooks update in SN Studio as soon as Drive for desktop downloads StarNote’s changes.',
                  'Edits are kept in `StarNote/SN Studio` by default, and Drive for desktop uploads that folder to Google Drive beside StarNote’s files. To keep edits only on this Mac, choose a save folder outside StarNote in **Settings**.',
                  'SN Studio only reads StarNote’s files. There is no sync ring on macOS. Open the status button to see where a notebook came from.',
                ],
              },
            ],
          },
          {
            platform: 'linux',
            label: 'Linux',
            blocks: [
              {
                kind: 'figure',
                figure: 'linux-rclone',
                caption:
                  'On Linux, rclone copy downloads new files into ~/StarNote every two minutes. Click a notebook’s sync ring to copy that notebook now.',
              },
              {
                kind: 'p',
                text: `Google makes no Drive for desktop for Linux. The guide sets up rclone, a free command-line tool, to keep a read-only copy of StarNote in \`~/StarNote\` and refresh it about every two minutes. The interactive guide detects your distribution, shows the commands for it, and can add the timer for you. If you prefer a windowed app, [Insync](${INSYNC_DOWNLOAD}) (paid) syncs Google Drive too. Choose its StarNote folder at the end instead.`,
              },
              { kind: 'heading', text: '1. Make your own Google sign-in for rclone' },
              {
                kind: 'p',
                text: 'rclone needs a sign-in client of your own from Google Cloud. It costs nothing and takes about ten minutes, once. Use any Google account. The one StarNote syncs to is simplest. The interactive guide has links to each Google Cloud page.',
              },
              {
                kind: 'steps',
                items: [
                  {
                    title: 'Enable the Google Drive API',
                    text: `Open the [Google Drive API](${GOOGLE_CLOUD_DRIVE_API}) page in Google Cloud. Create a project when asked (any name, for example “SN Studio sync”), then click **Enable**.`,
                  },
                  {
                    title: 'Set up Google Auth Platform',
                    text: `Open [Google Auth Platform](${GOOGLE_CLOUD_AUTH}) and click **Get started**. Enter an app name and your email, choose **External** as the audience, then finish.`,
                  },
                  {
                    title: 'Add the read-only scope',
                    text: 'Under **Data Access**, click **Add or remove scopes**, tick `…/auth/drive.readonly` (see and download all your Google Drive files), and save. rclone asks only for this read-only access.',
                  },
                  {
                    title: 'Complete the Branding page',
                    text: `Open [Branding](${GOOGLE_CLOUD_BRANDING}) and fill in the required fields. Add your app’s home page link and a privacy policy link on the same site, put the site’s domain under **Authorized domains**, and check your developer contact email. Save. Google will not let you publish the app until Branding is complete.`,
                  },
                  {
                    title: 'Publish the app',
                    text: `Open [Audience](${GOOGLE_CLOUD_AUDIENCE}) and click **Publish app**, then confirm. An app left in testing makes you sign in again every week.`,
                  },
                  {
                    title: 'Create a desktop client',
                    text: `Open [Clients](${GOOGLE_CLOUD_CLIENTS}), click **Create client**, choose **Desktop app**, then **Create**. Keep the **Client ID** and **Client secret** open for the next step.`,
                  },
                ],
              },
              {
                kind: 'p',
                text: `Google does not review an app only you use, so signing in later shows “Google hasn’t verified this app”. That is expected for your own client: click **Advanced**, then **Go to** your app. rclone’s own guide has more detail: [Making your own client ID](${RCLONE_CLIENT_ID}).`,
              },
              { kind: 'heading', text: '2. Install rclone' },
              {
                kind: 'p',
                text: `Install rclone with your distribution’s package manager, or [download rclone](${RCLONE_DOWNLOAD}) for Linux, macOS or Windows. [rclone’s install guide](${RCLONE_INSTALL}) covers install scripts and other systems. The Nix module from the setup guide installs rclone and the copy timer together. Package manager commands:`,
              },
              {
                kind: 'code',
                label: 'Install rclone',
                text: [
                  '# Arch',
                  'sudo pacman -S --needed rclone',
                  '# Ubuntu, Debian',
                  'sudo apt install rclone',
                  '# Fedora',
                  'sudo dnf install rclone',
                ].join('\n'),
              },
              {
                kind: 'p',
                text: 'On NixOS or with Home Manager, the interactive guide shows a module for your configuration and the command to apply it.',
              },
              { kind: 'heading', text: '3. Connect rclone to Google Drive' },
              {
                kind: 'p',
                text: 'Run this command in a terminal, replacing the placeholders with your Client ID and Client secret. The setup guide fills in the values and copies the ready command for you.',
              },
              {
                kind: 'code',
                label: 'Create the read-only remote',
                text: 'rclone config create starnote drive client_id YOUR_CLIENT_ID client_secret YOUR_CLIENT_SECRET scope drive.readonly',
              },
              {
                kind: 'steps',
                items: [
                  {
                    title: 'Sign in',
                    text: 'Run the command. Your browser opens to sign in to Google. Choose the account StarNote syncs to.',
                  },
                  {
                    title: 'Allow access',
                    text: 'At “Google hasn’t verified this app”, click **Advanced**, then **Go to** your app, and allow it to see your Drive files. When the browser says “Success”, go back to the terminal.',
                  },
                  {
                    title: 'Check the folder',
                    text: 'The remote is called `starnote`, apart from any remote you already have, and can only read. Run `rclone lsd starnote:StarNote` to list its folders. `sync` should be among them.',
                  },
                ],
              },
              {
                kind: 'p',
                text: 'If the browser does not open, or signing in fails later, run `rclone config reconnect starnote:` to try again.',
              },
              { kind: 'heading', text: '4. Make the first copy' },
              {
                kind: 'p',
                text: 'This downloads the whole StarNote folder, which can be a gigabyte or more, so the first run takes a while. Later copies only fetch what changed.',
              },
              {
                kind: 'code',
                label: 'First copy into ~/StarNote',
                text: 'rclone copy starnote:StarNote ~/StarNote --fast-list --progress',
              },
              {
                kind: 'callout',
                tone: 'warning',
                title: 'Use rclone copy, not rclone sync or rclone mount',
                text: '`rclone copy` only adds and updates files in `~/StarNote`, so SN Studio’s own folder inside it is safe. `rclone sync` would delete files that are not on Drive, including your edits. `rclone mount` is not advised either because its changes do not reach SN Studio’s folder watcher.',
              },
              { kind: 'heading', text: '5. Keep the copy up to date every 2 minutes' },
              {
                kind: 'p',
                text: 'A systemd user timer runs the copy while you are logged in. In the setup guide, press **Add the timer** to write its two files to `~/.config/systemd/user/`. It never replaces files of the same name. Then turn it on:',
              },
              {
                kind: 'code',
                label: 'Turn on the copy timer',
                text: [
                  'systemctl --user daemon-reload',
                  'systemctl --user enable --now sn-studio-starnote-copy.timer',
                ].join('\n'),
              },
              {
                kind: 'p',
                text: 'Check when it runs next and what the last copies did:',
              },
              {
                kind: 'code',
                label: 'Check the timer and its last copies',
                text: [
                  'systemctl --user list-timers sn-studio-starnote-copy.timer',
                  'journalctl --user -u sn-studio-starnote-copy.service -n 20',
                ].join('\n'),
              },
              {
                kind: 'p',
                text: 'Without systemd, repeat the copy with cron instead: run `crontab -e` and add this line:',
              },
              {
                kind: 'code',
                label: 'Cron line',
                text: '*/2 * * * * rclone copy starnote:StarNote ~/StarNote --fast-list',
              },
              {
                kind: 'p',
                text: 'On NixOS or Home Manager, the module from the setup guide installs rclone and adds the timer itself. Apply the module instead of running the commands above.',
              },
              { kind: 'heading', text: '6. Choose the folder in SN Studio' },
              {
                kind: 'p',
                text: 'The copy is `~/StarNote`. In the setup guide’s last step, let SN Studio find it, or choose it in **Settings**. If you use Insync or another sync tool instead, choose the StarNote folder it keeps.',
              },
              {
                kind: 'callout',
                tone: 'note',
                title: 'Running the Flatpak build',
                text: 'The Flatpak sandbox cannot see rclone or add the timer. Run the commands in a terminal, then give SN Studio access to the copy with `flatpak override --user --filesystem=~/StarNote <app id>`. The setup guide shows the full command with the app ID.',
              },
              { kind: 'heading', text: 'Once it is set up' },
              {
                kind: 'list',
                items: [
                  'The automatic copy runs about every two minutes. Opening a synced notebook checks it, and clicking its sync ring copies that notebook right away.',
                  '`rclone copy` only downloads, so `~/StarNote/SN Studio` stays on this computer and is not uploaded. Do not replace the copy with `rclone sync`.',
                  'SN Studio only reads the StarNote folder. The sync ring appears for the guide’s copy outside Flatpak.',
                ],
              },
            ],
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Which tab should I use?',
        text: 'Choose the computer you run SN Studio on. The tabs on this page are static help. The interactive setup guide opens on this computer’s tab automatically and checks what is installed.',
      },
    ],
    related: ['sync', 'sync-troubleshooting', 'files'],
  },

  {
    id: 'sync-troubleshooting',
    group: 'sync',
    icon: 'sync-help',
    title: 'Sync troubleshooting',
    summary:
      'What to check when StarNote changes do not arrive, the sync ring is missing, sign-in fails, or a folder cannot be found.',
    keywords: [
      'sync',
      'problem',
      'troubleshooting',
      'rclone',
      'timer',
      'systemd',
      'drive',
      'ring',
      'missing',
      'failed',
      'offline',
      'sign in',
      'reconnect',
      'flatpak',
      'windows',
      'macos',
      'linux',
      'not updating',
      'error',
      'cron',
      'remote',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Start with the status button in the toolbar and the message it shows. The checks below are grouped by what you see. Only the Linux checks need a terminal.',
      },
      { kind: 'heading', text: 'On any computer' },
      {
        kind: 'definitions',
        items: [
          {
            term: 'The status says “StarNote folder” with no sync state',
            text: 'SN Studio is reading the notebook from your sync folder but cannot check Google Drive itself. That is normal on Windows and macOS, with another sync folder, or in the Flatpak build. Changes still arrive through Drive for desktop or your sync tool. If nothing changes, check that the tool is running and that the StarNote folder is available offline.',
          },
          {
            term: 'StarNote changes are not showing up',
            text: 'Two copies have to happen: StarNote to Google Drive, then Google Drive to the StarNote folder on this computer. Check that StarNote has finished syncing on the tablet, then that your sync tool is running (see the tabs below). On Linux, click the sync ring to copy now or wait for the two-minute timer. An open notebook updates when the files arrive.',
          },
          {
            term: 'A notebook title is a short ID',
            text: 'The sync folder stores no titles. SN Studio takes the title from a manual backup in your StarNote folder, else the PDF name, else a short ID. Save a manual backup in StarNote with a clear name to give the notebook a title. It appears on the next launch.',
          },
          {
            term: 'A recent local file says Moved or deleted',
            text: 'The `.note` file is no longer where it was opened from. Open it from its new place, or right-click its card on the start page and choose **Forget**. Synced notebooks do not show this message. If one disappears from the StarNote shelf, check that the sync folder is still followed in **Settings** and that your sync tool has finished copying.',
          },
          {
            term: 'Edits clash or look different after syncing',
            text: 'When StarNote changes a notebook after you edited it, SN Studio applies your edits on top of the new version. If StarNote changed or deleted the same thing, the edit becomes a conflict or is dropped when StarNote made the same change. Open **Studio > Edits** and see **Resolving conflicts**. Your history keeps every edit, including conflicts and discarded ones.',
          },
          {
            term: 'SN Studio cannot find the StarNote folder',
            text: 'In **Settings**, choose the StarNote sync folder (the StarNote folder holding `sync/`, or any folder above `sync/v1/<account>/document`). In the setup guide, click **Find StarNote** to search likely places. On Windows and macOS the folder has to be available offline first. On Linux, run the first `rclone copy` before searching.',
          },
        ],
      },
      { kind: 'heading', text: 'Checks by computer' },
      {
        kind: 'tabs',
        label: 'Choose your computer',
        tabs: [
          {
            platform: 'windows',
            label: 'Windows',
            blocks: [
              {
                kind: 'p',
                text: 'On Windows, Google Drive for desktop does the copying. Work through these checks in order:',
              },
              {
                kind: 'list',
                items: [
                  '**Is Drive running?** Look for the Google Drive icon in the notification area of the taskbar. If it is not there, open Google Drive from the Start menu and sign in.',
                  '**Is StarNote available offline?** In File Explorer, open **Google Drive (G:)** (the letter can differ) > **My Drive** and check that **StarNote** exists and is marked **Available offline**. Without offline access, files can be only placeholders until opened.',
                  '**Did you mirror files instead?** If you chose **Mirror files** in Drive’s preferences, look under the mirrored My Drive folder instead, often `C:\\Users\\<you>\\My Drive\\StarNote`.',
                  '**Did the folder move?** If Drive was reinstalled or you changed accounts, choose the new StarNote folder in the setup guide or **Settings**.',
                  '**Where are edits going?** Drive for desktop uploads the default save folder `StarNote\\SN Studio` to Google Drive. To keep edits on this PC only, choose a save folder outside StarNote in **Settings**.',
                ],
              },
            ],
          },
          {
            platform: 'macos',
            label: 'macOS',
            blocks: [
              {
                kind: 'p',
                text: 'On macOS, Google Drive for desktop does the copying. Work through these checks in order:',
              },
              {
                kind: 'list',
                items: [
                  '**Is Drive running?** Look for the Google Drive icon in the menu bar. If Drive is not running, open it from Applications and sign in.',
                  '**Is it enabled in Finder?** In Finder, click **Google Drive** under **Locations** and click **Enable** if Finder shows it. macOS does not show Drive files in Finder until it is enabled.',
                  '**Is StarNote available offline?** Open **My Drive**, Control-click **StarNote**, and make sure **Offline access > Available offline** is ticked.',
                  '**Did the folder move?** On macOS 12.1 and later, Drive keeps My Drive under `~/Library/CloudStorage/GoogleDrive-<account>/My Drive/StarNote`. Older builds use `~/Google Drive/My Drive/StarNote`. If you changed accounts or reinstalled Drive, choose the new folder in the setup guide or **Settings**.',
                  '**Where are edits going?** Drive for desktop uploads the default save folder `StarNote/SN Studio` to Google Drive. To keep edits on this Mac only, choose a save folder outside StarNote in **Settings**.',
                ],
              },
            ],
          },
          {
            platform: 'linux',
            label: 'Linux',
            blocks: [
              {
                kind: 'p',
                text: 'On Linux, rclone does the copying. Run these checks in a terminal.',
              },
              {
                kind: 'list',
                items: [
                  '**The ring never appears:** it needs Linux outside a Flatpak sandbox, rclone found on this computer, and the guide’s copy in `~/StarNote` followed. Another sync folder or Insync still updates the folder but has no ring. In Flatpak, run the commands in a terminal and grant access with `flatpak override --user --filesystem=~/StarNote <app id>`.',
                  '**The remote is missing or sign-in expired:** if the status says the `starnote` remote is missing, repeat the Google Cloud and `rclone config create` steps in **Set up Google Drive sync**. If the sign-in expired, run `rclone config reconnect starnote:`. Complete **Branding** first if **Publish app** is disabled, then publish your Google Cloud app under **Audience** so you do not have to sign in every week.',
                  '**The copy timer is not running:** check `systemctl --user list-timers sn-studio-starnote-copy.timer` and `journalctl --user -u sn-studio-starnote-copy.service -n 20`. Add the timer from the setup guide, then run `systemctl --user daemon-reload` and `systemctl --user enable --now sn-studio-starnote-copy.timer`. Without systemd, use the cron line `*/2 * * * * rclone copy starnote:StarNote ~/StarNote --fast-list`.',
                  '**Files are not updating after a manual copy:** check that the copy goes to `~/StarNote` and ends with `--fast-list`. Run `rclone lsd starnote:StarNote` to confirm the remote sees the folder. If it fails, the sign-in or remote is the problem.',
                  '**Edits in `~/StarNote/SN Studio` disappeared:** do not use `rclone sync` from Drive. It deletes files that are not on Drive. Use `rclone copy` as the guide sets it up, or choose a save folder outside `~/StarNote` in **Settings**.',
                  '**Sync failed while offline:** reconnect to the internet and click the ring again. The last successful sync time stays in the tooltip.',
                ],
              },
            ],
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Still stuck?',
        text: 'Open the sync row in the status button or hover the sync ring for the exact message, and include that text when reporting the problem. **Open the sync setup guide** below can recheck Drive, rclone and the timer on this computer.',
      },
    ],
    related: ['sync', 'sync-setup', 'troubleshooting'],
  },
];
