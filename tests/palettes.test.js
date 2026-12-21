import assert from 'node:assert/strict';
import test from 'node:test';
import { palettes, themeVars } from '../js/palettes.js';

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const pairs = [
  ['--text', '--bg'],
  ['--text', '--card1'],
  ['--text', '--card2'],
  ['--text', '--card3'],
  ['--on-highlight', '--highlight'],
  ['--ink', '--surface'],
  ['--ink', '--field'],
  ['--muted', '--surface'],
  ['--muted', '--field'],
  ['--danger', '--surface'],
  ['--on-button', '--button'],
];

test('all text has a contrast of at least 4.5 in every palette, light and dark', () => {
  assert.equal(Object.keys(palettes).length, 10);
  for (const id of Object.keys(palettes)) {
    for (const dark of [false, true]) {
      const vars = themeVars(id, dark);
      for (const [text, background] of pairs) {
        const [low, high] = [luminance(vars[text]), luminance(vars[background])].sort((a, b) => a - b);
        const ratio = (high + 0.05) / (low + 0.05);
        assert.ok(ratio >= 4.5, `${id} ${dark ? 'dark' : 'light'} ${text} on ${background}: ${ratio.toFixed(2)}`);
      }
    }
  }
});
