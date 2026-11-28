// Classic is the shipped look. The HUD remembers the low-poly preference.
// The URL can also opt into low-poly or illustrative, and /?reference uses low-poly.
//
// Geometry, material and texture caches include `styleKey()` in their keys, so the
// styles can sit side by side and switching only needs a scene rebuild.

import { avatarShapeForTraits, type AvatarShape } from '../../../shared/quizCombinations';
import { PAL } from '../../../shared/furniture/parts';

export type RenderMode = 'classic' | 'lowpoly' | 'illustrative';
const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
export const illustrativeEdge = params?.get('edge') === 'graphic' ? 'graphic' : 'soft';
export const illustrative = () => renderMode() === 'illustrative';
export const gouache = () => illustrative() && params?.get('paint') !== 'off';
let shapeResult: AvatarShape | null = null;
let avatarStyle: { shape: AvatarShape | null; mode: RenderMode } | undefined;
const renderMode = () => avatarStyle?.mode ?? style.mode;
const renderShape = () => avatarStyle ? avatarStyle.shape : shapeResult;
export const kikiEdges = () => lowPoly() && renderShape() === 'kiki';
export const boubaCurves = () => !lowPoly() && renderShape() === 'bouba';

/** Apply the avatar's style while building its meshes. Model caches use the same scope. */
export function withAvatarStyle<T>(shape: AvatarShape | null, build: () => T): T {
  const previous = avatarStyle;
  const mode = shape === 'kiki' ? 'lowpoly' : shape === 'bouba' && style.mode === 'lowpoly' ? 'classic' : style.mode;
  avatarStyle = { shape, mode };
  try { return build(); } finally { avatarStyle = previous; }
}

/** A profile update needs a rebuild only when it changes the active silhouette. */
export function setShapeTraits(traits: Record<string, string> = {}) {
  const before = styleKey();
  shapeResult = avatarShapeForTraits(traits);
  return before !== styleKey();
}

export function styleRadius(radius: number) {
  if (kikiEdges()) return radius * 0.45;
  if (boubaCurves()) return radius * 2.4;
  return radius;
}

export const style = {
  mode: 'classic' as RenderMode,
  /** Strength of the low-poly surface patterns (grain, plaster patches, motifs), 0–2. */
  grain: 1,
  /** Catalogue colour → sample-room colour. Empty means the catalogue's own colours. */
  recolor: {} as Record<string, string>,
};

const STORE_KEY = 'pc.renderStyle';
{
  let saved: string | null = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch { /* private mode */ }
  if (saved === 'lowpoly') style.mode = 'lowpoly';
  // The URL wins over the saved choice, so a shared link shows what it says.
  const requested = params?.get('style');
  if (requested === 'classic' || requested === 'lowpoly' || requested === 'illustrative') style.mode = requested;
}

export const lowPoly = () => renderMode() === 'lowpoly';

/** Switch the look and remember it in this browser. The caller rebuilds the scene. */
export function setRenderMode(mode: RenderMode) {
  style.mode = mode;
  try { localStorage.setItem(STORE_KEY, mode); } catch { /* private mode */ }
}

/** Part of every cache key that depends on the style. */
export function styleKey() {
  if (illustrative()) return boubaCurves() ? 'ill|bouba' : 'ill';
  if (!lowPoly()) return boubaCurves() ? 'c|bouba' : 'c';
  return `lp|${style.grain}|${Object.entries(style.recolor).join(',')}${kikiEdges() ? '|kiki' : ''}`;
}

/** A part's colour in the current style. A `colour|texture` entry beats a bare colour,
 *  so the knitted rug and the sofa can share a catalogue colour but part ways here. */
export function tone(hex: string, texture?: string) {
  if (illustrative()) return illustrativePalette[hex.toLowerCase()] ?? hex;
  if (!lowPoly()) return hex;
  const h = hex.toLowerCase();
  return style.recolor[`${h}|${texture ?? 'plain'}`] ?? style.recolor[h] ?? hex;
}

/** Light balance per style. The low-poly look turns the even fill down and gives it more
 *  contrast between the sky above and the warm floor bounce below, so tops, sides and
 *  undersides separate. The sun and the lamps (see lamps.ts) do more of the work. */
export function lightBalance() {
  if (illustrative()) return { hemi: 0.58, sun: 1.06, sky: '#d3e4ff', ground: '#8883ad', sunColor: '#ffd39a', exposure: 1.02 };
  return style.mode === 'lowpoly'
    ? { hemi: 0.5, sun: 0.8, sky: '#fff1de', ground: '#a97c5f', sunColor: '#ffd6a6', exposure: 1.15 }
    : { hemi: 1, sun: 1, sky: '#fff6e8', ground: '#d9bfa3', sunColor: '#fff0d6', exposure: 1.05 };
}

const illustrativePalette: Record<string, string> = {
  [PAL.fern]: '#3d783e', [PAL.leaf]: '#579246', [PAL.moss]: '#7c9c42',
  [PAL.sage]: '#709b58', [PAL.mint]: '#65a88e', [PAL.bark]: '#845034',
  [PAL.coral]: '#d8533c', [PAL.tomato]: '#b63938', [PAL.terracotta]: '#bd6042',
  [PAL.peach]: '#d98b62', [PAL.blush]: '#ca6485', [PAL.rose]: '#c05470',
  [PAL.butter]: '#f5bd46', [PAL.lemon]: '#e8ac28', [PAL.lilac]: '#9270bc', [PAL.plum]: '#75549d',
  [PAL.sea]: '#33889a', [PAL.sky]: '#5e9fc6', [PAL.powder]: '#80aac6', [PAL.navy]: '#425b80',
  [PAL.oak]: '#ae7040', [PAL.honey]: '#c48b52', [PAL.walnut]: '#825035',
  [PAL.brass]: '#c5943b', [PAL.charcoal]: '#494354',
};

/** The sample apartment's palette: sage, honey, dusty rose and plum. Maps the starter
 *  items' catalogue colours; only the /?reference preview turns it on. */
export const SAMPLE_PALETTE: Record<string, string> = {
  '#f5b896': '#d98f98', // peach upholstery → dusty rose
  '#f8cbad': '#e8adb2', // peach cushions → pale rose
  '#f5b896|knit': '#ead3ae', // peach knit rug → oat, so the motif reads under the rose sofa
  '#c47a5a': '#9c7aa3', // clay rug border → plum (also the welcome mat)
  '#ecd5aa': '#e4c58f', // sand lamp base → honey sand
  '#f2bcc4': '#d98f98', // blush shell rim → dusty rose
  '#d98b67': '#c98a63', // terracotta pot
};
