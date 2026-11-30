import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const palettes = {
  light: { accent: '#8a5fd6', ink: '#262338', surface: '#f6f4fc' },
  dark: { accent: '#c9a0ff', ink: '#efecfc', surface: '#090a1a' },
};

for (const [variant, palette] of Object.entries(palettes)) {
  test(`${variant} theme ships a single import string with the original palette`, () => {
    const text = readFileSync(new URL(`../theme/dania-${variant}.theme.txt`, import.meta.url), 'utf8').trim();
    const prefix = 'codex-theme-v1:';
    assert.ok(text.startsWith(prefix));
    assert.equal(text.split(/\r?\n/).length, 1);
    const config = JSON.parse(text.slice(prefix.length));
    assert.equal(config.variant, variant);
    assert.equal(config.theme.accentSource, 'custom');
    for (const [key, color] of Object.entries(palette)) assert.equal(config.theme[key], color);
  });
}
