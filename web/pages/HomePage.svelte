<script lang="ts">
  import {
    ArrowRight,
    BookOpen,
    Check,
    Download,
    Code,
    ShieldCheck,
    Sparkles,
  } from '@lucide/svelte';
  import { ABOUT_GROUPS, ABOUT_INTRO } from '../../src/lib/about';
  import { APP_NAME, DISCLAIMER } from '../../src/lib/brand';
  import { helpPath } from '../../src/lib/help/routes';
  import { siteUrl } from '../../src/lib/platform';
  import Logo from '../../src/components/Logo.svelte';
  import { appearance } from '../../src/lib/appearance.svelte';
  import SiteShell from '../components/SiteShell.svelte';

  const webGroups = ABOUT_GROUPS.filter((group) => group.web);
  const desktopGroups = ABOUT_GROUPS.filter((group) => !group.web);
</script>

<SiteShell path="/">
  <div class="home">
    <section class="hero">
      <div class="hero-copy">
        <span class="eyebrow"
          ><Sparkles size={16} aria-hidden="true" /> Unofficial · open source · works in your browser</span
        >
        <div class="hero-brand">
          <Logo theme={appearance.theme} class="hero-logo" />
          <span>{APP_NAME}</span>
        </div>
        <h1>Read, recolour, print and export your StarNote notebooks.</h1>
        <p class="lead">
          Open a <code>.note</code> file in the browser viewer or the desktop app. Change colours and
          templates, leave out what you do not need, and print or export PDF, PNG, SVG and JSON. Nothing
          is uploaded.
        </p>
        <div class="hero-actions">
          <a class="btn btn-primary" href={siteUrl('/viewer')}>
            <BookOpen size={18} /> Open the web viewer
          </a>
          <a class="btn" href={siteUrl('/download')}>
            <Download size={18} /> Download
          </a>
          <a class="btn btn-ghost" href={siteUrl('/help/start/overview')}>
            Read the help <ArrowRight size={16} />
          </a>
        </div>
        <p class="disclaimer muted">{DISCLAIMER}</p>
      </div>
      <div class="hero-art" aria-label="A preview of the SN Studio viewer">
        <div class="desk">
          <div class="mock-app" aria-hidden="true">
            <div class="mock-bar">
              <span class="mock-logo">✦</span>
              <span class="mock-tab is-active">Notebook</span>
              <span class="mock-tab">+</span>
              <span class="mock-space"></span>
              <span class="mock-pill">Colours</span>
              <span class="mock-pill">Export</span>
            </div>
            <div class="mock-body">
              <div class="mock-pages">
                <span class="mock-thumb is-cover"></span>
                <span class="mock-thumb"></span>
                <span class="mock-thumb"></span>
                <span class="mock-thumb"></span>
              </div>
              <div class="mock-paper">
                <div class="mock-cover">
                  <span class="mock-kicker"></span>
                  <strong>Ideas &amp; notes</strong>
                  <span class="mock-line"></span>
                  <span class="mock-line is-short"></span>
                  <span class="mock-star">✦</span>
                </div>
              </div>
              <div class="mock-panel">
                <span class="mock-panel-title"></span>
                <div class="mock-swatches">
                  <span style="--swatch: #cba6f7"></span>
                  <span style="--swatch: #89b4fa"></span>
                  <span style="--swatch: #a6e3a1"></span>
                  <span style="--swatch: #f9e2af"></span>
                  <span style="--swatch: #f38ba8"></span>
                  <span style="--swatch: #94e2d5"></span>
                </div>
                <span class="mock-panel-title"></span>
                <div class="mock-select"></div>
                <span class="mock-panel-title"></span>
                <div class="mock-slider"><span></span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section" aria-labelledby="about-heading">
      <div class="section-head">
        <p class="kicker">About</p>
        <h2 id="about-heading">A studio for your own notebooks</h2>
        <p class="section-lead">
          SN Studio is an unofficial companion for StarNote notebooks. The browser viewer opens
          <code>.note</code> files without installing anything; the desktop app adds writing, editing
          and StarNote sync.
        </p>
      </div>
      <div class="feature-grid">
        {#each webGroups as group (group.title)}
          <article class="feature-card">
            <h3>{group.title}</h3>
            <ul>
              {#each group.items as item (item)}
                <li><Check size={16} aria-hidden="true" />{item}</li>
              {/each}
            </ul>
            <a class="card-link" href={siteUrl(helpPath(group.helpTopic))}
              >Read about {group.title.toLowerCase()}</a
            >
          </article>
        {/each}
      </div>
    </section>

    <section class="section split" aria-labelledby="desktop-heading">
      <div>
        <p class="kicker">Desktop app</p>
        <h2 id="desktop-heading">When you want the whole studio</h2>
        <p class="section-lead">
          The desktop app adds everything the browser cannot do — writing and rearranging, saving
          changes back to <code>.note</code>, and following StarNote’s Google Drive sync folder.
        </p>
        {#each desktopGroups as group (group.title)}
          <div class="desktop-group">
            <h3>{group.title}</h3>
            <ul class="check-list">
              {#each group.items as item (item)}
                <li><Check size={16} aria-hidden="true" />{item}</li>
              {/each}
            </ul>
          </div>
        {/each}
        <p class="desktop-about muted">{ABOUT_INTRO}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href={siteUrl('/download')}>
            <Download size={18} /> Download {APP_NAME}
          </a>
          <a
            class="btn btn-ghost"
            href="https://github.com/pseudofractal/sn-studio"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Code size={18} /> View source
          </a>
        </div>
      </div>
      <div class="privacy-card">
        <h3><ShieldCheck size={22} aria-hidden="true" /> Privacy first</h3>
        <p>
          <strong>In the browser:</strong> your <code>.note</code> files are read on your device.
          Recent notebooks, covers and saved copies stay in this browser’s storage, and you can
          clear them at any time with <strong>Forget</strong> or <strong>Forget all</strong>.
        </p>
        <p>
          <strong>On the desktop:</strong> everything runs on your computer. The window makes no network
          requests, and your notes stay where you opened them.
        </p>
        <p class="muted">
          No accounts, no analytics scripts and no remote fonts on this website. See the
          <a
            href="https://github.com/pseudofractal/sn-studio/blob/main/PRIVACY.md"
            target="_blank"
            rel="noopener noreferrer">privacy policy</a
          >
          for the desktop app.
        </p>
      </div>
    </section>
  </div>
</SiteShell>

<style>
  .home {
    width: min(78rem, 100%);
    margin: 0 auto;
    padding: 0 1.25rem 4rem;
  }

  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: 3rem;
    align-items: center;
    padding: 4rem 0 3.5rem;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-bottom: 1.25rem;
    padding: 0.35rem 0.75rem;
    border: 1px solid color-mix(in oklab, var(--color-primary) 35%, var(--line));
    border-radius: 999px;
    color: var(--color-primary);
    background: color-mix(in oklab, var(--color-primary) 10%, transparent);
    font-weight: 500;
  }

  .hero-brand {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
    font-size: 1.5rem;
    font-weight: 700;
  }

  .hero-brand :global(.hero-logo) {
    width: 3.25rem;
    height: 3.25rem;
  }

  h1 {
    margin: 0 0 1rem;
    font-size: clamp(2.25rem, 4.2vw, 3.5rem);
    line-height: 1.08;
    letter-spacing: -0.035em;
    font-weight: 750;
    max-width: 15ch;
  }

  .lead {
    margin: 0 0 1.5rem;
    max-width: 48ch;
    color: var(--muted);
    font-size: 1.125rem;
    line-height: 1.6;
  }

  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }

  .disclaimer {
    margin: 1.25rem 0 0;
  }

  .hero-art {
    min-width: 0;
  }

  .desk {
    position: relative;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: 1.25rem;
    background-color: var(--desk);
    background-image: radial-gradient(var(--desk-dot) 1px, transparent 1px);
    background-size: 1.5rem 1.5rem;
    box-shadow: var(--float-shadow);
    transform: rotate(0.7deg);
  }

  .mock-app {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--color-base-100);
    color: var(--color-base-content);
    font-size: 1rem;
  }

  .mock-bar {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.4rem 0.55rem;
    background: var(--color-base-300);
  }

  .mock-logo {
    color: var(--color-primary);
    font-size: 1rem;
  }

  .mock-tab {
    padding: 0.25rem 0.5rem;
    border-radius: 0.35rem;
    color: var(--muted);
  }

  .mock-tab.is-active {
    background: var(--color-base-100);
    color: var(--color-base-content);
  }

  .mock-space {
    flex: 1;
  }

  .mock-pill {
    padding: 0.2rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 0.35rem;
    background: var(--color-base-100);
  }

  .mock-pill:last-child {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-primary-content);
  }

  .mock-body {
    display: grid;
    grid-template-columns: 2.4rem minmax(0, 1fr) 5.5rem;
    min-height: 18rem;
    background: var(--color-base-200);
  }

  .mock-pages {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.45rem 0.3rem;
    border-right: 1px solid var(--line);
  }

  .mock-thumb {
    display: block;
    height: 1.8rem;
    border: 1px solid var(--line);
    border-radius: 0.2rem;
    background: #2a2a3e;
  }

  .mock-thumb.is-cover {
    border-color: var(--color-primary);
    background: linear-gradient(145deg, #6d5bd0, #2f7d68 58%, #f3c56b);
  }

  .mock-paper {
    display: grid;
    place-items: center;
    padding: 1.25rem 1rem;
    background-color: var(--desk);
    background-image: radial-gradient(var(--desk-dot) 1px, transparent 1px);
    background-size: 0.8rem 0.8rem;
  }

  .mock-cover {
    position: relative;
    display: flex;
    width: 100%;
    max-width: 10.5rem;
    aspect-ratio: 210 / 297;
    flex-direction: column;
    justify-content: center;
    gap: 0.5rem;
    padding: 1.1rem;
    overflow: hidden;
    border-radius: 0.3rem;
    background: linear-gradient(160deg, #6e55d8 0%, #8f6ce0 48%, #4d78ba 100%);
    color: #f5f1ff;
    box-shadow: 0 1rem 2rem -0.8rem rgb(0 0 0 / 0.45);
  }

  .mock-kicker {
    display: block;
    width: 45%;
    height: 0.25rem;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.45);
  }

  .mock-cover strong {
    font-size: 1.15rem;
    line-height: 1.15;
  }

  .mock-line {
    display: block;
    height: 0.2rem;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.55);
  }

  .mock-line.is-short {
    width: 60%;
  }

  .mock-star {
    position: absolute;
    right: 0.8rem;
    bottom: 0.7rem;
    color: #f9e2af;
    font-size: 1.3rem;
  }

  .mock-panel {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.55rem 0.5rem;
    border-left: 1px solid var(--line);
    background: var(--color-base-100);
  }

  .mock-panel-title {
    display: block;
    width: 55%;
    height: 0.3rem;
    margin-top: 0.25rem;
    border-radius: 999px;
    background: var(--line);
  }

  .mock-swatches {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.25rem;
  }

  .mock-swatches span {
    aspect-ratio: 1;
    border-radius: 0.2rem;
    background: var(--swatch);
  }

  .mock-select,
  .mock-slider {
    padding: 0.25rem 0.35rem;
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    background: var(--color-base-200);
  }

  .mock-select {
    height: 0.85rem;
  }

  .mock-slider {
    padding: 0.45rem 0.35rem;
  }

  .mock-slider span {
    display: block;
    height: 0.2rem;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--color-primary) 55%, var(--color-base-300) 55%);
  }

  .section {
    padding: 3rem 0;
    border-top: 1px solid var(--line);
  }

  .section-head {
    max-width: 48rem;
    margin-bottom: 1.75rem;
  }

  .kicker {
    margin: 0 0 0.5rem;
    color: var(--color-primary);
    font-weight: 650;
    letter-spacing: 0.02em;
  }

  h2 {
    margin: 0 0 0.75rem;
    font-size: clamp(1.65rem, 2.6vw, 2.2rem);
    line-height: 1.2;
    letter-spacing: -0.02em;
  }

  .section-lead {
    margin: 0;
    color: var(--muted);
    font-size: 1.075rem;
    line-height: 1.65;
  }

  .feature-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: 1rem;
  }

  .feature-card {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1.25rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
  }

  .feature-card h3,
  .desktop-group h3 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 650;
  }

  .feature-card ul,
  .check-list {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .feature-card li,
  .check-list li {
    display: flex;
    align-items: flex-start;
    gap: 0.45rem;
    line-height: 1.45;
  }

  .feature-card li :global(svg),
  .check-list li :global(svg) {
    flex: none;
    margin-top: 0.25rem;
    color: var(--color-success);
  }

  .card-link {
    margin-top: auto;
    color: var(--color-primary);
    text-decoration: none;
    font-weight: 500;
  }

  .card-link:hover {
    text-decoration: underline;
  }

  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(16rem, 24rem);
    gap: 2.5rem;
    align-items: start;
  }

  .desktop-group {
    margin: 1.5rem 0;
  }

  .desktop-about {
    margin: 1rem 0 1.5rem;
    max-width: 52ch;
    line-height: 1.6;
  }

  .privacy-card {
    padding: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
    line-height: 1.6;
  }

  .privacy-card h3 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.75rem;
    font-size: 1.15rem;
  }

  .privacy-card h3 :global(svg) {
    color: var(--color-success);
  }

  .privacy-card p {
    margin: 0 0 0.9rem;
  }

  .privacy-card p:last-child {
    margin-bottom: 0;
  }

  code {
    padding: 0.1rem 0.3rem;
    border-radius: 0.3rem;
    background: var(--color-base-300);
    font-size: 0.95em;
  }

  @media (max-width: 900px) {
    .hero,
    .split {
      grid-template-columns: 1fr;
    }

    .hero {
      padding-top: 2.5rem;
      gap: 2rem;
    }

    .hero-art {
      order: -1;
    }

    .desk {
      transform: none;
    }
  }
</style>
