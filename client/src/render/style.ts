// Classic is the default look. The HUD remembers the low-poly preference in this browser.
// The URL can also opt into low-poly, and /?reference uses low-poly.
//
// Geometry, material and texture caches include `styleKey()` in their keys, so the
// styles can sit side by side and switching only needs a scene rebuild.

import { avatarShapeForTraits, type AvatarShape } from '../../../shared/quizCombinations';
import { DUSK_STAGE, paletteColour } from '../../../shared/palette';

export type RenderMode = 'classic' | 'lowpoly';
const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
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
  if (saved === 'lowpoly') style.mode = saved;
  // The URL wins over the saved choice, so a shared link shows what it says.
  const requested = params?.get('style');
  if (requested === 'classic' || requested === 'lowpoly') style.mode = requested;
}

/** A near-neutral deepening for ground textures, so grass keeps its green under the plum light. */
export const GROUND_TINT = '#e4e0da';

/** Only the display palette, without the look's own recolouring: avatars and finishes. */
export { paletteColour as paletteTone };

export const lowPoly = () => renderMode() === 'lowpoly';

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
  const shown = paletteColour(hex);
  if (!lowPoly()) return shown;
  const h = hex.toLowerCase();
  return style.recolor[`${h}|${texture ?? 'plain'}`] ?? style.recolor[h] ?? shown;
}

/** The stage behind an indoor room follows the light. `day` and `gold` are 0–1. */
export function indoorStage(day: number, gold: number): string {
  const stops = [0, 1, 2].map((i) => {
    const base = mixHex(DUSK_STAGE.night[i], DUSK_STAGE.day[i], day);
    return mixHex(base, DUSK_STAGE.dusk[i], Math.min(1, gold * 0.9));
  });
  return `radial-gradient(120% 90% at 50% 10%, ${stops[0]} 0%, ${stops[1]} 45%, ${stops[2]} 100%)`;
}

function mixHex(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  return '#' + [16, 8, 0].map((sh) => {
    const x = (pa >> sh) & 255, y = (pb >> sh) & 255;
    return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  }).join('');
}

/** Light balance per style. Rooms turn the even fill down and give it contrast between the
 *  sky above and the warm floor bounce below, so tops, sides and undersides separate, and
 *  the sun and the lamps (lamps.ts) do more of the work. Low-poly goes furthest; classic's
 *  rounded shapes read with less, so it's gentler. The region map (`map`) keeps the old
 *  even classic light: it has no lamps to make up for a dimmer fill. */
export function lightBalance(scene: 'room' | 'outdoor' | 'map' = 'room') {
  // Dusk: the floor bounce leans plum and the sun runs gold, so shadows sit in one light.
  // Outdoors it trades some flat fill for sun, so streets keep their shading by day.
  if (scene === 'outdoor') {
    return style.mode === 'lowpoly'
      ? { hemi: 0.42, sun: 0.94, sky: '#eceefa', ground: '#6e5064', sunColor: '#ffd6a0', exposure: 1.1 }
      : { hemi: 0.52, sun: 1.02, sky: '#eef0fa', ground: '#7a5a6c', sunColor: '#ffd9a8', exposure: 1.06 };
  }
  if (scene === 'room') {
    return style.mode === 'lowpoly'
      ? { hemi: 0.5, sun: 0.82, sky: '#f4e6ef', ground: '#7d5570', sunColor: '#ffcf94', exposure: 1.16 }
      : { hemi: 0.66, sun: 0.9, sky: '#f5e8f0', ground: '#8f6680', sunColor: '#ffd39a', exposure: 1.12 };
  }
  if (style.mode === 'lowpoly') return { hemi: 0.5, sun: 0.8, sky: '#fff1de', ground: '#a97c5f', sunColor: '#ffd6a6', exposure: 1.15 };
  return { hemi: 1, sun: 1, sky: '#fff6e8', ground: '#d9bfa3', sunColor: '#fff0d6', exposure: 1.05 };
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
