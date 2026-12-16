<script lang="ts">
  import { siteUrl } from '../../src/lib/platform';

  const LAST_UPDATED = '17 December 2026';
  const SECTIONS = [
    { id: 'desktop', label: 'The desktop app' },
    { id: 'website', label: 'Website and browser viewer' },
    { id: 'rclone', label: 'Google Drive access' },
    { id: 'access', label: 'Removing access' },
    { id: 'contact', label: 'Contact' },
  ];
</script>

<div class="privacy-page site-page">
  <header class="privacy-head">
    <p class="privacy-label">Privacy</p>
    <h1>Privacy policy</h1>
    <p class="privacy-lead">
      SN Studio is an unofficial, open-source desktop app and website for StarNote notebooks. This
      policy covers the desktop app, the website and browser viewer, and the Google sign-in client
      that the Linux sync guide sets up for rclone. Last updated {LAST_UPDATED}.
    </p>
  </header>

  <div class="privacy-layout">
    <aside class="privacy-side" aria-label="On this page">
      <p class="side-title">On this page</p>
      <nav class="privacy-toc" aria-label="Privacy sections">
        {#each SECTIONS as section (section.id)}
          <a href={`#${section.id}`}>{section.label}</a>
        {/each}
      </nav>
      <div class="side-links">
        <a
          href="https://github.com/pseudofractal/sn-studio/issues"
          target="_blank"
          rel="noopener noreferrer"
        >
          Report an issue
        </a>
        <a href={siteUrl('/help/care/files')}>Privacy and files help</a>
        <a href={siteUrl('/download')}>Download</a>
      </div>
    </aside>

    <article class="privacy-article">
      <section id="desktop" aria-labelledby="desktop-heading">
        <h2 id="desktop-heading">The desktop app</h2>
        <p>
          The desktop app collects nothing. It makes no network requests and blocks them in its
          window, so there are no uploads, analytics, remote fonts or accounts. It reads the
          notebooks you open and keeps your settings, recent shelf, fonts and edits on your
          computer. Links in the setup guide open in your web browser, not in the app.
        </p>
        <p>
          The app also keeps a local diagnostic log, <code>logs/sn-studio.log</code> (up to 1 MB
          plus three backups), in its user data folder. It records app startup, errors, warnings and
          crash details, and may include file names or paths from error messages. Nothing is sent
          automatically. When you choose <strong>Report on GitHub…</strong> in a crash, or after
          opening <strong>Report a problem</strong> from About, an error message or the right-click
          menu, the app saves <code>report.txt</code> in <code>Downloads/SN Studio reports</code>,
          opens that folder and opens a new GitHub issue page in your browser with the report
          details and recent log prefilled. A GitHub account is needed to submit an issue, and
          GitHub issues are public. The <strong>Anonymize log</strong> checkbox is on by default and
          hides the home folder, user name, computer name, current notebook file name and path,
          email addresses, links, tokens and UUID-style IDs where matched. Untick it to include the
          raw log. <strong>Save report</strong> only saves the folder. Delete the log or report folders
          at any time.
        </p>
        <p>
          With the Linux guide's rclone copy, SN Studio starts rclone to bring an open notebook up
          to date when the notebook opens and when you click its sync ring. rclone, not the app,
          downloads that notebook's folder from your Drive as described below.
        </p>
      </section>

      <section id="website" aria-labelledby="website-heading">
        <h2 id="website-heading">The website and browser viewer</h2>
        <p>
          The website is a static site hosted on GitHub Pages. It has no accounts, cookies,
          analytics, tracking scripts, advertising or remote fonts. Its scripts, styles, fonts and
          PDF.js helpers are served from the same site. GitHub Pages, like any host, receives
          ordinary web requests such as IP address and browser details under GitHub's privacy
          statement. Links to GitHub Releases open GitHub in your browser. The site's release
          metadata is fetched from the public GitHub API when the site is built, not by visitors.
        </p>
        <p>
          The browser viewer runs on your device. Files you open are read there, and exports are
          downloaded through your browser. Nothing is uploaded. Recents, page covers, saved
          <code>.note</code> file bytes and user fonts stay in this browser's IndexedDB (<code
            >sn-studio-web</code
          >), and settings stay in its <code>localStorage</code>. They are not sent to the developer
          or anyone else. You can remove one recent notebook with
          <strong>Forget</strong>, clear the shelf with <strong>Forget all</strong>, or turn off
          <strong>List notebooks opened here on the start page</strong> in Settings. Clearing site
          data in your browser also removes everything the viewer stored. Syncing and a
          <code>.note</code> save folder exist only in the desktop app.
        </p>
      </section>

      <section id="rclone" aria-labelledby="rclone-heading">
        <h2 id="rclone-heading">Google Drive access through rclone</h2>
        <p>
          On Linux, the setup guide has you create a Google sign-in client of your own and use it
          with <a href="https://rclone.org" target="_blank" rel="noopener noreferrer">rclone</a> to
          copy the StarNote folder from your Google Drive to <code>~/StarNote</code>.
        </p>
        <ul>
          <li>
            <strong>Access requested.</strong> The client asks for the read-only scope
            <code>https://www.googleapis.com/auth/drive.readonly</code>. rclone uses it only to
            download the StarNote folder. Nothing is written to, changed in or deleted from your
            Drive.
          </li>
          <li>
            <strong>Where the token is kept.</strong> The token Google issues is stored only in
            rclone's configuration file on your computer,
            <code>~/.config/rclone/rclone.conf</code>. SN Studio never reads that file.
          </li>
          <li>
            <strong>Where your data goes.</strong> The files rclone copies stay on your computer. Nothing
            is sent to the developer of SN Studio or to anyone else, and no data is used for advertising,
            sold or shared.
          </li>
          <li>
            <strong>Who uses it.</strong> Each client is used by the person who created it, for their
            own Drive.
          </li>
        </ul>
      </section>

      <section id="access" aria-labelledby="access-heading">
        <h2 id="access-heading">Removing access</h2>
        <p>
          Revoke the client's access at any time under
          <a
            href="https://myaccount.google.com/connections"
            target="_blank"
            rel="noopener noreferrer">Third-party apps &amp; services</a
          >
          in your Google account. Delete the <code>starnote</code> remote with
          <code>rclone config delete starnote</code>, and the copied files by deleting
          <code>~/StarNote</code>.
        </p>
      </section>

      <section id="contact" aria-labelledby="contact-heading">
        <h2 id="contact-heading">Contact</h2>
        <p>
          Questions and problem reports go to the project's
          <a
            href="https://github.com/pseudofractal/sn-studio/issues"
            target="_blank"
            rel="noopener noreferrer">GitHub issues</a
          >. The desktop app's <strong>Report a problem</strong> actions in About, on error messages,
          in the right-click menu and on crash dialogs also open a prefilled new issue page.
        </p>
      </section>
    </article>
  </div>
</div>

<style>
  .privacy-page {
    padding-top: clamp(2.5rem, 5vw, 4.25rem);
    padding-bottom: 5rem;
  }

  .privacy-head {
    max-width: 62rem;
  }

  .privacy-label {
    margin: 0 0 0.65rem;
    color: var(--site-accent);
    font-weight: 650;
  }

  h1 {
    margin: 0;
    font-size: clamp(2.6rem, 5.5vw, 4.4rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.055em;
  }

  .privacy-lead {
    margin: 0.85rem 0 0;
    max-width: 62ch;
    color: var(--site-muted);
    font-size: clamp(1.05rem, 1.5vw, 1.2rem);
    line-height: 1.55;
  }

  .privacy-layout {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    gap: clamp(2rem, 5vw, 4.5rem);
    align-items: start;
    margin-top: clamp(2rem, 4vw, 3rem);
  }

  .privacy-side {
    position: sticky;
    top: 5.5rem;
    min-width: 0;
  }

  .side-title {
    margin: 0 0 0.65rem;
    padding: 0 0.65rem;
    color: var(--site-muted);
    font-weight: 600;
  }

  .privacy-toc {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .privacy-toc a,
  .side-links a {
    border-radius: 0.4rem;
    color: var(--site-muted);
    text-decoration: none;
  }

  .privacy-toc a {
    padding: 0.5rem 0.65rem;
    line-height: 1.35;
  }

  .privacy-toc a:hover {
    background: var(--site-hover);
    color: var(--site-ink);
  }

  .side-links {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin-top: 1.5rem;
    padding: 1rem 0.65rem 0;
    border-top: 1px solid var(--site-line);
  }

  .side-links a {
    font-weight: 550;
  }

  .side-links a:hover {
    color: var(--site-ink);
  }

  .privacy-article {
    min-width: 0;
    max-width: 72ch;
    overflow-wrap: anywhere;
  }

  .privacy-article section {
    padding-top: 2rem;
    margin-top: 2rem;
    border-top: 1px solid var(--site-line);
  }

  .privacy-article section:first-child {
    padding-top: 0;
    margin-top: 0;
    border-top: 0;
  }

  h2 {
    margin: 0 0 0.8rem;
    color: var(--site-ink);
    font-size: clamp(1.4rem, 2.2vw, 1.75rem);
    font-weight: 750;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }

  p {
    margin: 0 0 1rem;
    line-height: 1.72;
  }

  p:last-child {
    margin-bottom: 0;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    margin: 0.25rem 0 0;
    padding-left: 1.35rem;
    list-style: disc;
    line-height: 1.68;
  }

  li::marker {
    color: var(--site-accent);
  }

  strong {
    color: var(--site-ink);
    font-weight: 600;
  }

  code {
    padding: 0.08rem 0.3rem;
    border-radius: 0.25rem;
    background: var(--site-raised);
    color: var(--site-ink);
    font-family: var(--site-mono);
    font-size: 0.96em;
  }

  .privacy-article a {
    color: var(--site-accent);
    font-weight: 500;
  }

  .privacy-article a:hover {
    color: var(--site-accent-strong);
  }

  @media (max-width: 860px) {
    .privacy-layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.75rem;
    }

    .privacy-side {
      position: static;
    }

    .side-title,
    .side-links {
      display: none;
    }

    .privacy-toc {
      flex-direction: row;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .privacy-toc a {
      padding: 0.35rem 0.6rem;
      border: 1px solid var(--site-line);
      font-size: 0.95rem;
    }
  }
</style>
