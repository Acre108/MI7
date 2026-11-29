// Display palettes (shared/palette.ts, docs/plan-palette.md): the dusk palette recolours
// what is drawn, never what is saved, and its interface colours stay readable.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BODY_SKINS, HAIR_COLOURS } from '../shared/avatar';
import { PAL } from '../shared/furniture/parts';
import { FURNITURE, MATERIALS } from '../shared/catalogue';
import { DUSK_ITEM_COLOURS, DUSK_PAL, duskParts, GILDED, paletteColour } from '../shared/palette';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const distance = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => (v - rgb(b)[i]) * 255));

test('every shared colour has a dusk partner, and the partners stay distinct', () => {
  const keys = Object.keys(PAL) as (keyof typeof PAL)[];
  for (const k of keys) {
    assert.match(DUSK_PAL[k], /^#[0-9a-f]{6}$/, `${k} needs a dusk partner`);
    assert.equal(paletteColour(PAL[k], 'dusk'), DUSK_PAL[k], `${k} should draw as its partner`);
  }
  // Two colours that differ in pastel must still be told apart in dusk.
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      if (PAL[keys[i]] === PAL[keys[j]]) continue;
      assert.ok(distance(DUSK_PAL[keys[i]], DUSK_PAL[keys[j]]) > 12, `${keys[i]} and ${keys[j]} look the same in dusk`);
    }
  }
});

test('pastel draws every colour as saved', () => {
  for (const hex of [...Object.values(PAL), ...HAIR_COLOURS, '#123456', 'red']) assert.equal(paletteColour(hex, 'pastel'), hex);
});

test('dusk never touches skin', () => {
  for (const skin of Object.values(BODY_SKINS).flat()) assert.equal(paletteColour(skin, 'dusk'), skin);
});

test('gilded colours are drawn exactly, and colourways apply only in dusk', () => {
  for (const c of Object.values(GILDED)) assert.equal(paletteColour(c, 'dusk'), c);
  for (const [id, swap] of Object.entries(DUSK_ITEM_COLOURS)) {
    const def = FURNITURE[id];
    assert.ok(def, `${id} must be a catalogue item`);
    assert.equal(duskParts(id, def.parts, 'pastel'), def.parts, `${id} must look as saved in pastel`);
    const recoloured = duskParts(id, def.parts, 'dusk');
    assert.ok(Object.keys(swap).every((from) => def.parts.some((p) => p.c === from)), `every colour ${id} swaps must be one of its parts`);
    assert.ok(recoloured.some((p, i) => p.c !== def.parts[i].c), `${id} should change in dusk`);
  }
});

test('dusk deepens light colours it has no partner for, and keeps them valid', () => {
  const partnered = new Set(Object.values(PAL).map((c) => c.toLowerCase()));
  const skins = new Set(Object.values(BODY_SKINS).flat().map((c) => c.toLowerCase()));
  const colours = Object.values(MATERIALS).flatMap((m) => m.colors).filter((c) => !partnered.has(c.toLowerCase()) && !skins.has(c.toLowerCase()));
  assert.ok(colours.length > 0);
  for (const c of colours) {
    const out = paletteColour(c, 'dusk');
    assert.match(out, /^#[0-9a-f]{6}$/, `${c} → ${out}`);
    if (luminance(c) > 0.3 && luminance(c) < 0.9) assert.ok(luminance(out) < luminance(c), `${c} should get deeper in dusk, got ${out}`);
  }
});

test('the dusk interface reaches 4.5:1 for every text pair', () => {
  const css = readFileSync(new URL('../client/src/styles.css', import.meta.url), 'utf8');
  const block = css.match(/:root\[data-palette="dusk"\]\s*\{([^}]*)\}/);
  assert.ok(block, 'styles.css needs a :root[data-palette="dusk"] block');
  const long = (hex: string) => (hex.length === 4 ? '#' + [...hex.slice(1)].map((c) => c + c).join('') : hex);
  const tokens = Object.fromEntries([...block[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\b/g)].map((m) => [m[1], long(m[2])]));
  const pairs: [string, string][] = [
    ['ink', 'panel'], ['ink', 'surface'], ['muted', 'panel'], ['muted', 'panel-2'], ['on-ink', 'ink'],
    ['on-coral', 'coral'], ['on-sage', 'sage'], ['on-kudos', 'kudos'],
    ['ok-ink', 'ok-soft'], ['info-ink', 'info-soft'], ['weather-ink', 'weather-soft'],
    ['warn-ink', 'warn-soft'], ['locked-ink', 'locked-soft'], ['earn-ink', 'earn-soft'],
  ];
  for (const [fg, bg] of pairs) {
    assert.ok(tokens[fg] && tokens[bg], `--${fg} and --${bg} must be set in the dusk block`);
    const ratio = contrast(tokens[fg], tokens[bg]);
    assert.ok(ratio >= 4.5, `--${fg} on --${bg} is ${ratio.toFixed(2)}:1`);
  }
});
