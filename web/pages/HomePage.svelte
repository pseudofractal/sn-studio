<script lang="ts">
  import { ArrowUpRight, BookOpen, Download } from '@lucide/svelte';
  import { helpPath } from '../../src/lib/help/routes';
  import { siteUrl } from '../../src/lib/platform';
  import appScreenshot from '../assets/app-screenshot.webp';

  const features = [
    {
      title: 'Read',
      text: 'Pages, contents, search, two-page view and dark pages.',
      link: helpPath('reading'),
      linkLabel: 'Reading help',
    },
    {
      title: 'Restyle',
      text: 'Colour themes, templates, show and hide, presets.',
      link: helpPath('colours'),
      linkLabel: 'Colour help',
    },
    {
      title: 'Export',
      text: 'Print, PDF, PNG, SVG and JSON.',
      link: helpPath('export'),
      linkLabel: 'Export help',
    },
  ];
</script>

<div class="home site-page">
  <section class="hero" aria-labelledby="hero-heading">
    <div class="hero-title">
      <h1 id="hero-heading">A studio for <span class="no-break">StarNote</span> files.</h1>
    </div>
    <div class="hero-aside">
      <p class="lead">
        Read, recolour, print and export StarNote <code>.note</code> files in your browser or on your
        desktop.
      </p>
      <div class="hero-actions">
        <a class="site-button is-primary is-large" href={siteUrl('/viewer')}>
          <BookOpen size={19} aria-hidden="true" /> Open the viewer
        </a>
        <a class="site-button is-large" href={siteUrl('/download')}>
          <Download size={19} aria-hidden="true" /> Download
        </a>
      </div>
    </div>
    <figure class="hero-shot">
      <img
        src={appScreenshot}
        width="2400"
        height="1500"
        alt="The SN Studio desktop app showing handwritten Galaxies and Cosmology notes on spiral galaxies, with a rotation curve, a coordinate diagram, page thumbnails and the Colours panel."
        fetchpriority="high"
        decoding="async"
      />
    </figure>
  </section>

  <section class="features" aria-label="What SN Studio does">
    {#each features as feature (feature.title)}
      <article class="feature">
        <h2>{feature.title}</h2>
        <p>{feature.text}</p>
        <a class="feature-link" href={siteUrl(feature.link)}>{feature.linkLabel}</a>
      </article>
    {/each}
  </section>

  <section class="about" aria-labelledby="about-heading">
    <h2 id="about-heading">About</h2>
    <p>
      SN Studio is an unofficial companion for StarNote notebooks. Open a <code>.note</code> file in
      the browser, or use the desktop app to write, edit, save and sync.
      <a href={siteUrl('/help/start/overview')}>Browse the help</a>.
    </p>
    <p>
      StarNote is a separate app with its own user agreement, and SN Studio is not affiliated with
      or endorsed by its makers. <a href={siteUrl('/terms')}>Read about StarNote's terms</a>.
    </p>
  </section>

  <section class="desktop-band" aria-labelledby="desktop-heading">
    <div>
      <h2 id="desktop-heading">Write, edit and sync on the desktop.</h2>
      <p>
        Available for Windows, macOS and Linux. Everything runs on your device. No accounts, no
        analytics.
      </p>
    </div>
    <div class="desktop-actions">
      <a class="site-button is-primary" href={siteUrl('/download')}>
        <Download size={18} aria-hidden="true" /> Download
      </a>
      <a
        class="site-button is-quiet"
        href="https://github.com/pseudofractal/sn-studio"
        target="_blank"
        rel="noopener noreferrer"
      >
        Source on GitHub
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </div>
  </section>
</div>

<style>
  .home {
    padding-top: clamp(2.5rem, 6vw, 5rem);
    padding-bottom: 4.5rem;
  }

  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(17rem, 1fr);
    grid-template-areas:
      'title aside'
      'shot shot';
    gap: 2rem 3.5rem;
    align-items: end;
  }

  .hero-title {
    grid-area: title;
    min-width: 0;
  }

  h1 {
    margin: 0;
    max-width: 15ch;
    font-size: clamp(3.1rem, 7.6vw, 6.8rem);
    font-weight: 800;
    line-height: 0.94;
    letter-spacing: -0.06em;
  }

  .no-break {
    white-space: nowrap;
  }

  .hero-aside {
    grid-area: aside;
    display: flex;
    flex-direction: column;
    gap: 1.4rem;
    padding-bottom: 0.35rem;
  }

  .lead {
    margin: 0;
    max-width: 34ch;
    color: var(--site-muted);
    font-size: clamp(1.1rem, 1.5vw, 1.25rem);
    line-height: 1.55;
  }

  code {
    padding: 0.08rem 0.32rem;
    border-radius: 0.3rem;
    background: var(--site-raised);
    font-family: var(--site-mono);
    font-size: 0.95em;
  }

  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .hero-shot {
    grid-area: shot;
    margin: clamp(1.25rem, 2.5vw, 2.25rem) 0 0;
    min-width: 0;
  }

  .hero-shot img {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.65rem;
    background: #eff1f5;
    box-shadow: var(--site-shadow);
  }

  .features {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-top: clamp(3.5rem, 7vw, 6rem);
    border-top: 1px solid var(--site-line);
  }

  .feature {
    padding: 1.75rem 2rem 0 0;
  }

  .feature + .feature {
    padding-left: 2rem;
    border-left: 1px solid var(--site-line);
  }

  .feature h2 {
    margin: 0 0 0.55rem;
    font-size: clamp(1.5rem, 2.2vw, 1.9rem);
    font-weight: 750;
    line-height: 1.1;
    letter-spacing: -0.035em;
  }

  .feature p {
    margin: 0 0 1rem;
    max-width: 26ch;
    color: var(--site-muted);
    line-height: 1.55;
  }

  .feature-link {
    display: inline-block;
    padding-bottom: 0.12rem;
    border-bottom: 1px solid var(--site-accent);
    color: var(--site-ink);
    font-weight: 600;
    text-decoration: none;
  }

  .feature-link:hover {
    color: var(--site-accent);
  }

  .about {
    display: grid;
    grid-template-columns: 11rem minmax(0, 1fr);
    gap: 1.5rem 2rem;
    align-items: start;
    margin-top: clamp(3.5rem, 7vw, 5.5rem);
    padding-top: 2.25rem;
    border-top: 1px solid var(--site-line);
  }

  .about h2 {
    margin: 0.2rem 0 0;
    color: var(--site-muted);
    font-size: 1rem;
    font-weight: 600;
  }

  .about p {
    margin: 0;
    max-width: 44ch;
    font-size: clamp(1.3rem, 2.4vw, 1.85rem);
    font-weight: 500;
    line-height: 1.32;
    letter-spacing: -0.025em;
  }

  .about a {
    color: var(--site-accent);
    font-weight: 500;
    text-decoration: underline;
    text-decoration-thickness: 1px;
  }

  .desktop-band {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.75rem 3rem;
    margin-top: clamp(3.5rem, 7vw, 5.5rem);
    padding: 2.5rem 0;
    border-top: 1px solid var(--site-line);
    border-bottom: 1px solid var(--site-line);
  }

  .desktop-band h2 {
    margin: 0 0 0.6rem;
    max-width: 16ch;
    font-size: clamp(2rem, 4vw, 3.2rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.05em;
  }

  .desktop-band p {
    margin: 0;
    max-width: 44ch;
    color: var(--site-muted);
    line-height: 1.55;
  }

  .desktop-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  @media (max-width: 900px) {
    .hero {
      grid-template-columns: 1fr;
      grid-template-areas:
        'title'
        'aside'
        'shot';
      gap: 1.5rem;
    }

    .hero-aside {
      padding-bottom: 0;
    }

    h1 {
      max-width: 13ch;
    }

    .features {
      grid-template-columns: 1fr;
      border-top: 0;
    }

    .feature {
      padding: 1.5rem 0;
      border-top: 1px solid var(--site-line);
    }

    .feature + .feature {
      padding-left: 0;
      border-left: 0;
    }

    .about {
      grid-template-columns: 1fr;
      gap: 0.75rem;
    }
  }
</style>
