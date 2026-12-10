<script lang="ts">
  /**
   * App mark: a four-pointed star over dotted paper with an artist's palette in the bottom right,
   * rendered in Catppuccin Mocha (dark) or Latte (light) to match the active theme. Keep geometry in
   * sync with `public/icon.svg`, which stays on Mocha for the browser icon.
   */
  let {
    theme,
    class: className = 'h-7 w-7',
  }: {
    theme: 'mocha' | 'latte';
    class?: string;
  } = $props();

  interface LogoColors {
    bg: string;
    border: string;
    surface: string;
    starStart: string;
    starEnd: string;
    mauve: string;
    blue: string;
    green: string;
  }

  const PALETTES: Record<'mocha' | 'latte', LogoColors> = {
    mocha: {
      bg: '#1e1e2e',
      border: '#313244',
      surface: '#45475a',
      starStart: '#f9e2af',
      starEnd: '#fab387',
      mauve: '#cba6f7',
      blue: '#89b4fa',
      green: '#a6e3a1',
    },
    latte: {
      bg: '#eff1f5',
      border: '#bcc0cc',
      surface: '#bcc0cc',
      starStart: '#df8e1d',
      starEnd: '#e57a14',
      mauve: '#8839ef',
      blue: '#1e66f5',
      green: '#40a02b',
    },
  };

  const STAR_PATH =
    'M0-1C.14-.46.46-.14 1 0C.46.14.14.46 0 1C-.14.46-.46.14-1 0C-.46-.14-.14-.46 0-1Z';
  const PALETTE_PATH =
    'M-12 1a12 12 0 1 1 22.8 5.2c-1 2.1-3.3 2.7-5.1 1.6-1.5-.9-3.6-.1-3.4 1.8.2 2.2-1.2 4.4-4 4.4A12 12 0 0 1-12 1Z';

  const uid = $props.id();
  const colors = $derived(PALETTES[theme]);
</script>

<svg viewBox="0 0 64 64" class={className} aria-hidden="true">
  <defs>
    <linearGradient id={`${uid}-star`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color={colors.starStart} />
      <stop offset="100%" stop-color={colors.starEnd} />
    </linearGradient>
  </defs>
  <rect
    x="2"
    y="2"
    width="60"
    height="60"
    rx="14"
    fill={colors.bg}
    stroke={colors.border}
    stroke-width="2"
  />
  <g fill={colors.surface} opacity="0.45">
    <circle cx="14" cy="14" r="1.25" />
    <circle cx="38" cy="14" r="1.25" />
    <circle cx="50" cy="14" r="1.25" />
    <circle cx="14" cy="38" r="1.25" />
    <circle cx="14" cy="50" r="1.25" />
  </g>
  <g transform="translate(27 27) scale(19.5)">
    <path d={STAR_PATH} fill={`url(#${uid}-star)`} />
  </g>
  <g transform="translate(44 44)">
    <path
      d={PALETTE_PATH}
      fill={colors.bg}
      stroke={colors.bg}
      stroke-width="4.5"
      stroke-linejoin="round"
    />
    <path d={PALETTE_PATH} fill={colors.surface} />
    <circle cx="-5.5" cy="-2" r="2.7" fill={colors.mauve} />
    <circle cx="1.8" cy="-5.2" r="2.7" fill={colors.blue} />
    <circle cx="-3.8" cy="5.2" r="2.7" fill={colors.green} />
  </g>
</svg>
