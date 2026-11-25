// The render style. 'classic' is the shipped look; 'lowpoly' is the prototype from
// docs/plan-low-poly-style.md. It is off unless the player turns it on with the HUD's
// low-poly button (remembered in this browser), the page opts in with ?style=lowpoly,
// or the /?reference preview switches it.
//
// Geometry, material and texture caches include `styleKey()` in their keys, so the
// two styles can sit side by side and switching only needs a scene rebuild.

import { combinationOutcome, QUIZ_COMBINATIONS } from '../../../shared/quizCombinations';

export type RenderMode = 'classic' | 'lowpoly';
const kikiBouba = QUIZ_COMBINATIONS.find(combo => combo.id === 'kiki-bouba')!;
let shapeResult: string | null = null;
export const kikiEdges = () => lowPoly() && shapeResult === 'Kiki';
export const boubaCurves = () => !lowPoly() && shapeResult === 'Bouba';

/** A profile update needs a rebuild only when it changes the active silhouette. */
export function setShapeTraits(traits: Record<string, string> = {}) {
  const before = styleKey();
  shapeResult = combinationOutcome(kikiBouba, traits);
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
  const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
  let saved: string | null = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch { /* private mode */ }
  if (saved === 'lowpoly') style.mode = 'lowpoly';
  // The URL wins over the saved choice, so a shared link shows what it says.
  if (params?.get('style') === 'lowpoly' || params?.get('style') === 'classic') style.mode = params.get('style') as RenderMode;
}

export const lowPoly = () => style.mode === 'lowpoly';

/** Switch the look and remember it in this browser. The caller rebuilds the scene. */
export function setRenderMode(mode: RenderMode) {
  style.mode = mode;
  try { localStorage.setItem(STORE_KEY, mode); } catch { /* private mode */ }
}

/** Part of every cache key that depends on the style. */
export function styleKey() {
  if (!lowPoly()) return boubaCurves() ? 'c|bouba' : 'c';
  return `lp|${style.grain}|${Object.entries(style.recolor).join(',')}${kikiEdges() ? '|kiki' : ''}`;
}

/** A part's colour in the current style. A `colour|texture` entry beats a bare colour,
 *  so the knitted rug and the sofa can share a catalogue colour but part ways here. */
export function tone(hex: string, texture?: string) {
  if (style.mode !== 'lowpoly') return hex;
  const h = hex.toLowerCase();
  return style.recolor[`${h}|${texture ?? 'plain'}`] ?? style.recolor[h] ?? hex;
}

/** Light balance per style. The low-poly look turns the even fill down and gives it more
 *  contrast between the sky above and the warm floor bounce below, so tops, sides and
 *  undersides separate. The sun and the lamps (see lamps.ts) do more of the work. */
export function lightBalance() {
  return style.mode === 'lowpoly'
    ? { hemi: 0.5, sun: 0.8, sky: '#fff1de', ground: '#a97c5f', sunColor: '#ffd6a6', exposure: 1.15 }
    : { hemi: 1, sun: 1, sky: '#fff6e8', ground: '#d9bfa3', sunColor: '#fff0d6', exposure: 1.05 };
}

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
