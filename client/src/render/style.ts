// The render style. 'classic' is the shipped look; 'lowpoly' is the prototype from
// docs/plan-low-poly-style.md. It is off unless the page opts in with ?style=lowpoly
// or the /?reference preview switches it, so normal play is unchanged.
//
// Geometry, material and texture caches include `styleKey()` in their keys, so the
// two styles can sit side by side and switching only needs a scene rebuild.

export type RenderMode = 'classic' | 'lowpoly';
/** Low-poly head trials: broad flat cheek planes, or the same facets smoothly shaded. */
export type HeadStyle = 'planes' | 'soft';

export const style = {
  mode: 'classic' as RenderMode,
  head: 'planes' as HeadStyle,
  /** Strength of the low-poly surface patterns (grain, plaster patches, motifs), 0–2. */
  grain: 1,
  /** Catalogue colour → sample-room colour. Empty means the catalogue's own colours. */
  recolor: {} as Record<string, string>,
};

{
  const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
  if (params?.get('style') === 'lowpoly') style.mode = 'lowpoly';
  if (params?.get('head') === 'soft') style.head = 'soft';
}

export const lowPoly = () => style.mode === 'lowpoly';

/** Part of every cache key that depends on the style. */
export function styleKey() {
  return style.mode === 'classic' ? 'c' : `lp|${style.grain}|${Object.entries(style.recolor).join(',')}`;
}

/** A part's colour in the current style. A `colour|texture` entry beats a bare colour,
 *  so the knitted rug and the sofa can share a catalogue colour but part ways here. */
export function tone(hex: string, texture?: string) {
  if (style.mode !== 'lowpoly') return hex;
  const h = hex.toLowerCase();
  return style.recolor[`${h}|${texture ?? 'plain'}`] ?? style.recolor[h] ?? hex;
}

/** Light balance per style. The low-poly facets need a little more key light against
 *  the fill, so neighbouring planes separate without the face going dark. */
export function lightBalance() {
  return style.mode === 'lowpoly' ? { hemi: 0.88, sun: 1.12 } : { hemi: 1, sun: 1 };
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
