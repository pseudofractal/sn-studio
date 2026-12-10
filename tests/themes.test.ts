import { describe, expect, it } from 'vitest';
import { parseHex, remapKey, type ColorRole } from '../src/lib/edit/color';
import {
  BUILT_IN_THEMES,
  isDarkTheme,
  matchTheme,
  parseTheme,
  ThemeError,
  themeToToml,
  type MappableColor,
  type Theme,
} from '../src/lib/edit/themes';

function entry(role: ColorRole, hex: string): MappableColor {
  const color = parseHex(hex);
  return { key: remapKey(role, color), role, color };
}

function builtIn(name: string): Theme {
  return BUILT_IN_THEMES.find((theme) => theme.name === name)!;
}

describe('theme files', () => {
  it('reads TOML', () => {
    const theme = parseTheme(`
      name = "Mine"
      page = "paper"
      [colors]
      paper = "#FFF"
      ink = "#123456"
    `);
    expect(theme).toMatchObject({ id: 'custom:Mine', name: 'Mine', page: 'paper', builtIn: false });
    expect(theme.colors).toEqual([
      { name: 'paper', hex: '#ffffff' },
      { name: 'ink', hex: '#123456' },
    ]);
  });

  it('reads JSON', () => {
    const theme = parseTheme('{"name": "J", "colors": {"a": "#000000"}}');
    expect(theme.colors).toEqual([{ name: 'a', hex: '#000000' }]);
    expect(theme.page).toBeNull();
  });

  it.each([
    ['', /empty/],
    ['[colors]\na = "#000000"', /name/],
    ['name = "x"', /\[colors\]/],
    ['name = "x"\n[colors]\na = "red"', /colors\.a.*not a colour/],
    ['name = "x"\npage = "b"\n[colors]\na = "#000000"', /page.*"b"/],
    ['name = "x"\n[colors\na = "#000000"', /TOML \(line 2/],
    ['{"name": ', /JSON/],
  ])('explains what is wrong with %j', (text, message) => {
    expect(() => parseTheme(text)).toThrow(ThemeError);
    expect(() => parseTheme(text)).toThrow(message);
  });

  it('writes TOML that reads back the same, including names that need quotes', () => {
    const theme = parseTheme(
      themeToToml({
        name: 'Quote "me"',
        page: 'light grey',
        colors: [
          { name: 'light grey', hex: '#dddddd' },
          { name: 'ink', hex: '#111111' },
        ],
      }),
    );
    expect(theme.name).toBe('Quote "me"');
    expect(theme.page).toBe('light grey');
    expect(theme.colors.map((color) => color.name)).toEqual(['light grey', 'ink']);
  });

  it('ships valid built-in themes', () => {
    for (const theme of BUILT_IN_THEMES) {
      const reread = parseTheme(themeToToml(theme));
      expect(reread.colors).toEqual(theme.colors);
      expect(reread.page).toBe(theme.page);
    }
  });

  it('gives built-in themes unique ids and names, and a page colour each', () => {
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.id)).size).toBe(BUILT_IN_THEMES.length);
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.name)).size).toBe(BUILT_IN_THEMES.length);
    for (const theme of BUILT_IN_THEMES) expect(isDarkTheme(theme), theme.name).not.toBeNull();
    expect(isDarkTheme(builtIn('Rosé Pine Dawn'))).toBe(false);
    expect(isDarkTheme(builtIn('Tokyo Night'))).toBe(true);
  });
});

describe('mapping colours onto a theme', () => {
  const mocha = builtIn('Catppuccin Mocha');
  const latte = builtIn('Catppuccin Latte');

  it('matches colours of another known theme by name', () => {
    const colors = [entry('page', '#1e1e2e'), entry('ink', '#89b4fa'), entry('ink', '#cdd6f4')];
    const remap = matchTheme(colors, latte, BUILT_IN_THEMES, { invert: 'keep' });
    expect(remap).toEqual({
      'page:#1e1e2e': '#eff1f5', // base, the Latte page colour
      'ink:#89b4fa': '#1e66f5', // blue
      'ink:#cdd6f4': '#4c4f69', // text
    });
  });

  it('takes the nearest colour for anything else', () => {
    const remap = matchTheme([entry('ink', '#ff0000')], mocha, BUILT_IN_THEMES, { invert: 'keep' });
    expect(remap['ink:#ff0000']).toBe('#f38ba8'); // red
  });

  const blackWhiteRed = parseTheme(`
    name = "BWR"
    [colors]
    black = "#000000"
    white = "#ffffff"
    red = "#ff0000"
  `);

  it('keeps lightness without inversion', () => {
    const colors = [entry('page', '#101010'), entry('ink', '#f0f0f0')];
    const remap = matchTheme(colors, blackWhiteRed, [blackWhiteRed], { invert: 'keep' });
    expect(remap).toEqual({ 'page:#101010': '#000000', 'ink:#f0f0f0': '#ffffff' });
  });

  it('swaps light and dark with inversion', () => {
    const colors = [entry('page', '#101010'), entry('ink', '#f0f0f0')];
    const remap = matchTheme(colors, blackWhiteRed, [blackWhiteRed], { invert: 'swap' });
    expect(remap).toEqual({ 'page:#101010': '#ffffff', 'ink:#f0f0f0': '#000000' });
  });

  it('swaps automatically when the theme page flips the page lightness', () => {
    const colors = [entry('page', '#1e1e2e'), entry('grid', '#ffffff')];
    const remap = matchTheme(colors, latte, BUILT_IN_THEMES, { invert: 'auto' });
    expect(remap['page:#1e1e2e']).toBe('#eff1f5');
    // White dots on the dark page become dark dots on the light one.
    expect(parseHex(remap['grid:#ffffff']).r).toBeLessThan(128);
    const kept = matchTheme([entry('page', '#ffffff'), entry('grid', '#ffffff')], latte, [latte], {
      invert: 'auto',
    });
    // A light page staying light keeps light dots light.
    expect(parseHex(kept['grid:#ffffff']).r).toBeGreaterThan(128);
  });

  it('never maps ink onto the page colour', () => {
    const colors = [entry('page', '#000000'), entry('ink', '#111111')];
    const remap = matchTheme(colors, blackWhiteRed, [blackWhiteRed], { invert: 'keep' });
    expect(remap['ink:#111111']).not.toBe('#000000');
  });

  it('keeps coloured ink coloured when a dark note moves to a light theme', () => {
    const dawn = builtIn('Rosé Pine Dawn');
    const colors = ['#cdd6f4', '#f38ba8', '#cba6f7', '#89b4fa'].map((hex) => entry('ink', hex));
    const remap = matchTheme([entry('page', '#1e1e2e'), ...colors], dawn, BUILT_IN_THEMES, {
      invert: 'auto',
    });
    const named = (hex: string) => dawn.colors.find((color) => color.hex === remap[`ink:${hex}`])!;
    expect(named('#cdd6f4').name).toBe('text');
    expect(named('#f38ba8').name).toBe('love');
    expect(named('#cba6f7').name).toBe('iris');
    // Dawn has no true blue; any accent will do, but not the text colour.
    expect(named('#89b4fa').name).not.toBe('text');
  });

  it('never maps ink onto the page colour through a name match', () => {
    // White is High Contrast Light's "background", which names Dracula's page colour.
    const dracula = builtIn('Dracula');
    const colors = [entry('page', '#000000'), entry('ink', '#ffffff')];
    const remap = matchTheme(colors, dracula, BUILT_IN_THEMES, { invert: 'keep' });
    expect(remap['page:#000000']).toBe('#282a36');
    expect(remap['ink:#ffffff']).toBe('#f8f8f2'); // text
  });

  it('gives pages the theme page colour when it names one', () => {
    const remap = matchTheme([entry('page', '#ffffff')], mocha, [mocha], { invert: 'keep' });
    expect(remap['page:#ffffff']).toBe('#1e1e2e');
  });

  it('leaves out colours that do not change', () => {
    const remap = matchTheme([entry('ink', '#89b4fa')], mocha, BUILT_IN_THEMES, { invert: 'keep' });
    expect(remap).toEqual({});
  });
});
