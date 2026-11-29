// Display palettes (docs/plan-palette.md). A palette changes how colours are drawn, never
// what is saved: furniture, materials, garments and hair keep their stored hex values, and
// the client maps them through `paletteColour` at draw time.
//
// Pastel is the shipped look and draws every colour as it is. Dusk ("Lamplight & Plum")
// deepens the world: the shared colours in `PAL` have hand-tuned partners, and every other
// colour goes through one OKLCH rule that darkens the lightest tones, adds chroma and pulls
// near-greys toward plum.

import { BODY_SKINS } from './avatar';
import { PAL } from './furniture/parts';

export type PaletteId = 'pastel' | 'dusk';
export const PALETTE_IDS: PaletteId[] = ['pastel', 'dusk'];
export const PALETTE_NAME: Record<PaletteId, string> = { pastel: 'Pastel', dusk: 'Lamplight & Plum' };

/** Hand-tuned dusk partners for every shared colour. Same family, deeper and richer. */
export const DUSK_PAL: Record<keyof typeof PAL, string> = {
  honey: '#c98a45', oak: '#a96b3a', walnut: '#6f4630', pine: '#d6a96a', drift: '#b9a68c', bark: '#5e3f2e',
  cream: '#efe3cc', linen: '#e2d2b6', white: '#f5efe4', butter: '#e9b949', peach: '#e0915f', coral: '#d4664a',
  blush: '#d98a98', rose: '#b85a72', sage: '#8aa678', mint: '#7fb59c', leaf: '#5f8f45', fern: '#456f3b',
  moss: '#7b9450', sky: '#6d9fc0', powder: '#9db5d4', sea: '#3f8797', navy: '#34506f', lilac: '#9c7fc0',
  plum: '#6e4a7e', terracotta: '#b55e3a', clay: '#94492f', sand: '#dcbc84', stone: '#bcaea8',
  charcoal: '#3b2f3d', iron: '#574b55', brass: '#c4923c', glow: '#ffc46b', tomato: '#b8402f', lemon: '#e3c13a',
  daylight: '#cfe0ee',
};

/** The gilded tier: gold leaf and lapis on vellum, for a few rare, sacred things. */
export const GILDED = { gold: '#c9a54a', lapis: '#2c4a96', vellum: '#f3e8cf' } as const;

/** Colours the palette never touches: every body's skin, and the gilded colours. */
const KEEP = new Set([...Object.values(BODY_SKINS).flat(), ...Object.values(GILDED)].map((c) => c.toLowerCase()));

const BY_VALUE = new Map<string, string>(
  (Object.keys(PAL) as (keyof typeof PAL)[]).map((k) => [PAL[k].toLowerCase(), DUSK_PAL[k]]),
);

// ---------------------------------------------------------------- OKLCH

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function hexToOklch(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

/** Linear sRGB for an OKLCH colour, possibly out of gamut. */
function oklchToLinear(L: number, C: number, h: number): [number, number, number] {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function oklchToHex(L: number, C: number, h: number): string {
  // Reduce chroma until the colour fits sRGB, so hues never shift at the gamut edge.
  let rgb = oklchToLinear(L, C, h);
  for (let c = C; c > 0 && rgb.some((v) => v < -1e-4 || v > 1 + 1e-4); c -= 0.004) rgb = oklchToLinear(L, c, h);
  return '#' + rgb.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('');
}

const PLUM_HUE = (330 * Math.PI) / 180;

/** The dusk rule for a colour with no hand-tuned partner. */
export function duskRule(hex: string): string {
  const [L, C, h] = hexToOklch(hex);
  // Light tones drop by up to 0.15; near-white stays near white.
  const L2 = L - 0.15 * Math.min(1, Math.max(0, (0.98 - L) / 0.2));
  if (C < 0.03) {
    // Near-greys lean gently toward plum instead of brown or blue.
    const t = 1 - C / 0.03;
    const hue = Math.atan2((1 - t) * Math.sin(h) + t * Math.sin(PLUM_HUE), (1 - t) * Math.cos(h) + t * Math.cos(PLUM_HUE));
    return oklchToHex(L2, Math.max(C, 0.012), hue);
  }
  // Fitted to the hand-tuned DUSK_PAL pairs: a little more colour, mostly more depth.
  return oklchToHex(L2, C * 1.05 + 0.01, h);
}

const cache = new Map<string, string>();

/** How `hex` is drawn in `palette`. Accepts any #rrggbb; anything else comes back as given. */
export function paletteColour(hex: string, palette: PaletteId): string {
  if (palette === 'pastel' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const key = hex.toLowerCase();
  if (KEEP.has(key)) return hex;
  let out = cache.get(key);
  if (!out) {
    out = BY_VALUE.get(key) ?? duskRule(key);
    cache.set(key, out);
  }
  return out;
}

/** The starter flat's colourway in dusk: a rose sofa on a moss rug, so the first room a player
 *  sees isn't all orange on honey wood. Each entry swaps a part colour for another shared
 *  colour, which the palette then deepens as usual. Item ids and saves are unchanged. */
export const DUSK_ITEM_COLOURS: Record<string, Record<string, string>> = {
  'pill-sofa': { [PAL.peach]: PAL.rose, '#f8cbad': PAL.blush },
  'knit-rug': { [PAL.peach]: PAL.moss, [PAL.clay]: PAL.fern },
  // Upper Jhana's chapel is gilded: a lapis roof and spire, gold louvres, a gold altar runner.
  'jhana-chapel': { '#555b66': GILDED.lapis, '#5d6570': GILDED.lapis, '#4e535a': GILDED.gold },
  'lane-chapel-altar': { '#f6edda': GILDED.gold, '#eadfcc': GILDED.vellum },
};

/** A part list with an item's dusk colourway applied, or the same list when it has none. */
export function duskParts<P extends { c: string }>(itemId: string, parts: P[], palette: PaletteId): P[] {
  const swap = palette === 'dusk' ? DUSK_ITEM_COLOURS[itemId] : undefined;
  if (!swap) return parts;
  return parts.map((p) => (swap[p.c] ? { ...p, c: swap[p.c] } : p));
}

/** The stage behind an indoor room: day, dusk and night stops for a radial gradient. */
export const DUSK_STAGE = {
  day: ['#e6dbe4', '#cbb7c9', '#9d829f'],
  dusk: ['#c98a6a', '#6e4670', '#2e2038'],
  night: ['#3a2a46', '#241a2e', '#120d18'],
} as const;
