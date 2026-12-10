import { describe, expect, it } from 'vitest';
import css from '@/styles/tokens.css?raw';

/**
 * The design brief asks for WCAG AA. This test is what holds that line: it
 * reads the token values straight out of tokens.css, so changing a colour there
 * and dropping below the threshold fails the suite rather than shipping.
 */

function tokensFrom(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`No ${selector} block in tokens.css`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const block = css.slice(open + 1, close);

  const values: Record<string, string> = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    if (name && value) values[name] = value.trim();
  }
  return values;
}

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

function luminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) throw new Error(`Not a 6-digit hex: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
  return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

const light = tokensFrom(':root {');
const dark = tokensFrom(":root[data-theme='dark']");

/** Text that has to be read: AA is 4.5:1. */
const TEXT = 4.5;
/** Focus rings and control outlines: AA non-text is 3:1. */
const NON_TEXT = 3;

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme', (_name, t) => {
  it.each(['ink', 'secondary', 'muted', 'accent', 'green', 'amber', 'red'])(
    '%s is readable on both surfaces',
    (token) => {
      expect(contrast(t[token]!, t.paper!)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(t[token]!, t.panel!)).toBeGreaterThanOrEqual(TEXT);
    },
  );

  it('reads citation chips and the passage highlight against the accent tint', () => {
    expect(contrast(t.accent!, t['accent-tint']!)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(t.ink!, t['accent-tint']!)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(t.ink!, t['accent-tint-strong']!)).toBeGreaterThanOrEqual(TEXT);
  });

  it('reads status badge labels against their tints', () => {
    expect(contrast(t.green!, t['green-tint']!)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(t.amber!, t['amber-tint']!)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(t.red!, t['red-tint']!)).toBeGreaterThanOrEqual(TEXT);
  });

  it('reads the primary button label on its accent fill', () => {
    expect(contrast(t['accent-on']!, t.accent!)).toBeGreaterThanOrEqual(TEXT);
  });

  it('shows the focus ring against every surface', () => {
    expect(contrast(t.accent!, t.paper!)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(contrast(t.accent!, t.panel!)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(contrast(t.accent!, t['panel-subtle']!)).toBeGreaterThanOrEqual(NON_TEXT);
  });

  it('gives fields an outline that meets the non-text threshold', () => {
    expect(contrast(t['border-field']!, t.paper!)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(contrast(t['border-field']!, t.panel!)).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

it('keeps the dark overrides in the media query identical to the explicit ones', () => {
  const media = tokensFrom(":root:not([data-theme='light'])");
  for (const [name, value] of Object.entries(dark)) {
    expect(media[name], `--${name} drifted between the dark blocks`).toBe(value);
  }
});
