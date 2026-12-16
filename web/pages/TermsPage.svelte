<script lang="ts">
  import { siteUrl } from '../../src/lib/platform';

  const CHECKED = '17 December 2026';
  const AGREEMENT_URL = 'https://starnote.ai/webview?type=service';
  const STARNOTE_PRIVACY_URL = 'https://starnote.ai/webview?type=privacy';
  const SECTIONS = [
    { id: 'agreement', label: "StarNote's agreement" },
    { id: 'restrictions', label: 'What it restricts' },
    { id: 'sn-studio', label: 'What SN Studio is' },
    { id: 'responsibility', label: 'Your responsibility' },
  ];
</script>

<div class="terms-page site-page">
  <header class="terms-head">
    <p class="terms-label">StarNote's terms</p>
    <h1>StarNote and SN Studio</h1>
    <p class="terms-lead">
      StarNote is a separate app with its own user agreement. SN Studio is an independent,
      unofficial project for StarNote <code>.note</code> files. This page explains the difference
      and links to StarNote's own terms. Last checked {CHECKED}.
    </p>
  </header>

  <div class="terms-layout">
    <aside class="terms-side" aria-label="On this page">
      <p class="side-title">On this page</p>
      <nav class="terms-toc" aria-label="StarNote terms sections">
        {#each SECTIONS as section (section.id)}
          <a href={`#${section.id}`}>{section.label}</a>
        {/each}
      </nav>
      <div class="side-links">
        <a href={AGREEMENT_URL} target="_blank" rel="noopener noreferrer">
          StarNote User Service Agreement
        </a>
        <a href={STARNOTE_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
          StarNote Privacy Policy
        </a>
        <a href={siteUrl('/privacy')}>SN Studio privacy</a>
        <a href={siteUrl('/help/care/files')}>Privacy and files help</a>
      </div>
    </aside>

    <article class="terms-article">
      <section id="agreement" aria-labelledby="agreement-heading">
        <h2 id="agreement-heading">StarNote's agreement</h2>
        <p>
          StarNote and its service are operated by BOOX CO., LIMITED, listed as Onyx International
          Inc. on the App Store. If you use StarNote, your use is governed by the
          <a href={AGREEMENT_URL} target="_blank" rel="noopener noreferrer"
            >StarNote User Service Agreement</a
          >, linked from StarNote's website and app. The version reviewed here was last updated on 3
          April 2026 and has been in effect since 20 October 2024. StarNote also publishes a
          <a href={STARNOTE_PRIVACY_URL} target="_blank" rel="noopener noreferrer">Privacy Policy</a
          >.
        </p>
        <p>
          StarNote's agreement is between BOOX and the people who use StarNote. It is not SN
          Studio's licence, and nothing on this page changes it. Read the official agreement for the
          complete terms.
        </p>
      </section>

      <section id="restrictions" aria-labelledby="restrictions-heading">
        <h2 id="restrictions-heading">What StarNote's agreement says</h2>
        <p>
          The agreement grants a limited, non-exclusive, non-transferable, non-sublicensable and
          revocable licence to use StarNote. Among other terms, it says you may not:
        </p>
        <ul>
          <li>
            copy or modify all or part of the service, or merge or integrate any part of it with
            another program
          </li>
          <li>
            decompile, decode or reverse engineer the service, or create derivative works based on
            the service or any part of it
          </li>
          <li>
            distribute, license, lease, sell, resell, transfer, publicly display or otherwise use
            the service, or provide all or part of it to anyone in any form without prior written
            permission
          </li>
          <li>
            modify, copy, extract, revise, add to, sell, copy, disseminate or republish StarNote's
            content without prior written permission. The agreement defines its content to include
            the app, software, scripts, designs, icons, logos, trademarks, trade names and look and
            feel
          </li>
          <li>use the service for commercial purposes without prior written permission</li>
        </ul>
        <p>
          The agreement also says the service is for personal use and is provided as is without
          warranties. It asks users to indemnify BOOX against claims connected with their content,
          their use of the service or their breach of the agreement. Notes and files you create are
          User Content. The privacy section says you license BOOX to use User Content as needed to
          provide the service. The agreement is governed by the laws of the People's Republic of
          China, with disputes submitted to the court at the place of execution in Nansha District,
          Guangzhou. StarNote may revise the agreement and publish the new version in its app page.
        </p>
      </section>

      <section id="sn-studio" aria-labelledby="sn-studio-heading">
        <h2 id="sn-studio-heading">What SN Studio is</h2>
        <p>
          SN Studio is an independent, open-source project under the MIT License. It is not made,
          sponsored, endorsed by or affiliated with BOOX, Onyx International or StarNote. It
          includes none of StarNote's app, software, logos or other StarNote content, and it is not
          a modified or repackaged copy of StarNote.
        </p>
        <p>
          SN Studio reads <code>.note</code> files and local copies of a StarNote sync folder that you
          already have, either in your browser or on your computer. It does not connect to StarNote's
          servers, require a StarNote account or upload your files. The StarNote name is used only to
          identify the app and file format that SN Studio works with.
        </p>
        <p>
          SN Studio itself is provided as is under the MIT License, with no warranty. It cannot
          replace StarNote's app or service.
        </p>
      </section>

      <section id="responsibility" aria-labelledby="responsibility-heading">
        <h2 id="responsibility-heading">Your responsibility</h2>
        <p>
          Your use of StarNote and its service remains subject to StarNote's own agreement and
          privacy policy. Review them and decide whether using SN Studio with your StarNote files is
          appropriate for you. If you do not agree with StarNote's terms, do not use StarNote or
          StarNote files with SN Studio.
        </p>
        <p>
          This page is a plain-language summary, not legal advice. The official StarNote agreement
          controls its terms. This summary was checked against the agreement on {CHECKED}.
        </p>
        <p>
          Questions about StarNote itself, accounts, purchases or its service go to StarNote's
          support channels. Questions or problems with SN Studio belong in the project's
          <a
            href="https://github.com/pseudofractal/sn-studio/issues"
            target="_blank"
            rel="noopener noreferrer">GitHub issues</a
          >.
        </p>
      </section>
    </article>
  </div>
</div>

<style>
  .terms-page {
    padding-top: clamp(2.5rem, 5vw, 4.25rem);
    padding-bottom: 5rem;
  }

  .terms-head {
    max-width: 62rem;
  }

  .terms-label {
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

  .terms-lead {
    margin: 0.85rem 0 0;
    max-width: 64ch;
    color: var(--site-muted);
    font-size: clamp(1.05rem, 1.5vw, 1.2rem);
    line-height: 1.55;
  }

  .terms-layout {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    gap: clamp(2rem, 5vw, 4.5rem);
    align-items: start;
    margin-top: clamp(2rem, 4vw, 3rem);
  }

  .terms-side {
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

  .terms-toc {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .terms-toc a,
  .side-links a {
    border-radius: 0.4rem;
    color: var(--site-muted);
    text-decoration: none;
  }

  .terms-toc a {
    padding: 0.5rem 0.65rem;
    line-height: 1.35;
  }

  .terms-toc a:hover {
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

  .terms-article {
    min-width: 0;
    max-width: 72ch;
    overflow-wrap: anywhere;
  }

  .terms-article section {
    padding-top: 2rem;
    margin-top: 2rem;
    border-top: 1px solid var(--site-line);
  }

  .terms-article section:first-child {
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
    margin: 0.25rem 0 1rem;
    padding-left: 1.35rem;
    list-style: disc;
    line-height: 1.68;
  }

  li::marker {
    color: var(--site-accent);
  }

  code {
    padding: 0.08rem 0.3rem;
    border-radius: 0.25rem;
    background: var(--site-raised);
    color: var(--site-ink);
    font-family: var(--site-mono);
    font-size: 0.96em;
  }

  .terms-article a {
    color: var(--site-accent);
    font-weight: 500;
  }

  .terms-article a:hover {
    color: var(--site-accent-strong);
  }

  @media (max-width: 860px) {
    .terms-layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.75rem;
    }

    .terms-side {
      position: static;
    }

    .side-title,
    .side-links {
      display: none;
    }

    .terms-toc {
      flex-direction: row;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .terms-toc a {
      padding: 0.35rem 0.6rem;
      border: 1px solid var(--site-line);
      font-size: 0.95rem;
    }
  }
</style>
