import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('app/globals.css', 'utf8');

const tokensIn = (selector: string): Record<string, string> => {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
  );
};

const light = tokensIn(':root');
const dark = { ...light, ...tokensIn("[data-theme='dark']") };

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const TEXT_PAIRS = [
  ...['ink', 'ink-muted', 'iris', 'sky', 'brass', 'rose'].flatMap((text) => [
    [text, 'paper'],
    [text, 'paper-raised'],
  ]),
  ['ink-muted', 'paper-sunk'],
  ['paper-raised', 'iris'],
  ['iris', 'iris-soft'],
  ['sky', 'sky-soft'],
  ['brass', 'brass-soft'],
  ['rose', 'rose-soft'],
  ['gold-ink', 'gold'],
  ['lake-muted', 'lake'],
];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme', (_name, tokens) => {
  it.each(TEXT_PAIRS)('%s text reads on %s', (text, background) => {
    expect(contrast(tokens[text], tokens[background])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['water', 'gold', 'rose'])('%s stands out as a shape on the lake or a card', (color) => {
    const best = Math.max(
      contrast(tokens[color], tokens['paper-raised']),
      contrast(tokens[color], tokens.lake),
    );
    expect(best).toBeGreaterThanOrEqual(3);
  });
});

it('gives the device setting and the dark choice the same colors', () => {
  expect(tokensIn(":root:not([data-theme='light'])")).toEqual(tokensIn("[data-theme='dark']"));
});
