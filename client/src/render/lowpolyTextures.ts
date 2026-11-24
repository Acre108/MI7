// Low-poly surfaces (docs/plan-low-poly-style.md). A few neighbouring tones in broad,
// straight-edged patches, sized to read at play zoom and settle into a quiet field when
// the camera pulls back. No per-pixel noise: it shimmers once the facets are flat.
// `style.grain` scales every pattern's contrast so the review can pick a strength.

import * as THREE from 'three';
import type { MaterialDef, PartTexture } from '../../../shared/types';
import { style } from './style';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return `#${c.getHexString()}`;
}

const grain = () => Math.max(0, Math.min(2, style.grain));

/** Fill a polygon, repeated across the tile edges so the canvas tiles seamlessly. */
function poly(x: CanvasRenderingContext2D, S: number, pts: [number, number][], wrapX = true, wrapY = true) {
  for (const dx of wrapX ? [-S, 0, S] : [0]) for (const dy of wrapY ? [-S, 0, S] : [0]) {
    x.beginPath();
    for (const [px, py] of pts) x.lineTo(px + dx, py + dy);
    x.closePath();
    x.fill();
  }
}

/** A long, thin, straight-sided patch running along x: the low-poly stand-in for grain. */
function streak(r: () => number, cx: number, cy: number, len: number, thick: number): [number, number][] {
  const k = 0.25 + r() * 0.3;
  return [[cx - len / 2, cy], [cx - len * k, cy - thick / 2], [cx + len * (0.5 - k), cy - thick * 0.4], [cx + len / 2, cy + thick * 0.1], [cx + len * 0.1, cy + thick / 2]];
}

/** Greyscale part textures (tinted by the part colour), or null to keep the classic one. */
export function drawLowPolyPart(kind: PartTexture): HTMLCanvasElement | null {
  const S = 128;
  const g = grain();
  const r = rng(kind.length * 4099 + 17);
  switch (kind) {
    case 'wood': {
      const [cv, x] = canvas(S);
      x.fillStyle = '#efefef'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 9; i++) {
        x.fillStyle = r() < 0.5 ? `rgba(70,45,20,${0.07 * g})` : `rgba(255,255,255,${0.16 * g})`;
        poly(x, S, streak(r, r() * S, r() * S, 50 + r() * 70, 8 + r() * 12));
      }
      return cv;
    }
    case 'fabric': {
      // Upholstery stays nearly plain: broad soft-edged tone shifts, no weave.
      const [cv, x] = canvas(S);
      x.fillStyle = '#f3f3f3'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 6; i++) {
        x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.035 * g})` : `rgba(255,255,255,${0.12 * g})`;
        const cx = r() * S, cy = r() * S, s = 25 + r() * 30;
        poly(x, S, [[cx, cy - s], [cx + s, cy + s * 0.6], [cx - s * 0.9, cy + s * 0.5]]);
      }
      return cv;
    }
    case 'knit': {
      // The sample room's triangle motif: two rows of triangles, points alternating.
      const [cv, x] = canvas(S);
      x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, S, S);
      const cols = 4, rows = 4, w = S / cols, h = S / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const up = (i + j) % 2 === 0;
        x.fillStyle = up ? `rgba(255,255,255,${0.55 * g})` : `rgba(0,0,0,${0.08 * g})`;
        const x0 = i * w + w * 0.18, x1 = (i + 1) * w - w * 0.18, y0 = j * h + h * 0.2, y1 = (j + 1) * h - h * 0.2;
        poly(x, S, up ? [[x0, y1], [x1, y1], [(x0 + x1) / 2, y0]] : [[x0, y0], [x1, y0], [(x0 + x1) / 2, y1]], false, false);
      }
      x.fillStyle = `rgba(0,0,0,${0.06 * g})`;
      for (let j = 0; j <= rows; j++) x.fillRect(0, j * h - 1, S, 2);
      return cv;
    }
    case 'leaf': {
      // The fold already splits light from shade; the midrib is just a pale line.
      const [cv, x] = canvas(S);
      x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, S, S);
      x.fillStyle = `rgba(255,255,255,${0.8 * Math.min(1, g)})`;
      x.fillRect(S / 2 - 2, 0, 4, S);
      return cv;
    }
    default:
      return null;
  }
}

/** Floor and wall materials, or null to keep the classic recipe. Same tile sizes as the
 *  classic ones: floors 2×2 tiles, walls 1×1 units per canvas. */
export function drawLowPolyMaterial(pattern: MaterialDef['pattern'], colors: string[]): HTMLCanvasElement | null {
  const S = 256;
  const g = grain();
  const [a, b, d] = [colors[0], colors[1] ?? colors[0], colors[2] ?? colors[0]];
  const r = rng(pattern.length * 733 + a.charCodeAt(1) * 31);
  switch (pattern) {
    case 'planks': {
      const [cv, x] = canvas(S);
      const rows = 5, h = S / rows;
      for (let j = 0; j < rows; j++) {
        let px = -r() * 160;
        while (px < S) {
          const len = 150 + r() * 130;
          x.fillStyle = [a, b, d][Math.floor(r() * 3)];
          x.fillRect(px, j * h, len, h);
          // One or two broad patches of grain per board, clipped to the board.
          x.save();
          x.beginPath(); x.rect(px, j * h, len, h); x.clip();
          for (let k = 0; k < 1 + Math.floor(r() * 2); k++) {
            x.fillStyle = r() < 0.55 ? `rgba(90,55,25,${0.1 * g})` : `rgba(255,240,215,${0.16 * g})`;
            poly(x, S, streak(r, px + len * (0.25 + r() * 0.5), j * h + h * (0.3 + r() * 0.4), len * (0.45 + r() * 0.35), h * (0.25 + r() * 0.25)), false, false);
          }
          x.restore();
          x.fillStyle = `rgba(70,40,20,${0.22})`; x.fillRect(px, j * h, 3, h);
          px += len;
        }
        // A dark gap and a pale chamfer catch the light along each board edge.
        x.fillStyle = 'rgba(70,40,20,0.24)'; x.fillRect(0, j * h, S, 3);
        x.fillStyle = 'rgba(255,245,225,0.18)'; x.fillRect(0, j * h + 3, S, 3);
      }
      return cv;
    }
    case 'plaster': {
      // Big triangles of the two plaster tones, like a limewash laid on in strokes.
      const [cv, x] = canvas(S);
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      const n = 3, s = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const jx = () => (r() - 0.5) * s * 0.7;
        const p00: [number, number] = [i * s, j * s], p10: [number, number] = [(i + 1) * s + jx(), j * s];
        const p01: [number, number] = [i * s, (j + 1) * s], p11: [number, number] = [(i + 1) * s, (j + 1) * s + jx()];
        for (const tri of [[p00, p10, p11], [p00, p11, p01]] as [number, number][][]) {
          const pick = r();
          if (pick < 0.45) continue;
          x.fillStyle = pick < 0.8 ? b : shade(a, 0.02);
          x.globalAlpha = Math.min(1, (0.2 + r() * 0.25) * g);
          poly(x, S, tri);
        }
      }
      x.globalAlpha = 1;
      return cv;
    }
    default:
      return null;
  }
}

const borderCache = new Map<string, THREE.Texture>();
/** The wall frieze: a run of triangles on a deeper band of the wall colour. One canvas
 *  per world unit along the wall. */
export function borderTexture(wall: string, c1: string, c2: string): THREE.Texture {
  const key = `${wall}|${c1}|${c2}|${style.grain}`;
  let t = borderCache.get(key);
  if (t) return t;
  const [cv, x] = canvas(128, 32);
  x.fillStyle = shade(wall, -0.1); x.fillRect(0, 0, 128, 32);
  x.fillStyle = shade(wall, -0.2); x.fillRect(0, 0, 128, 3); x.fillRect(0, 29, 128, 3);
  for (let i = 0; i < 4; i++) {
    x.fillStyle = i % 2 ? c2 : c1;
    const x0 = i * 32 + 4, x1 = i * 32 + 28;
    x.beginPath();
    if (i % 2) { x.moveTo(x0, 7); x.lineTo(x1, 7); x.lineTo((x0 + x1) / 2, 25); }
    else { x.moveTo(x0, 25); x.lineTo(x1, 25); x.lineTo((x0 + x1) / 2, 7); }
    x.closePath(); x.fill();
  }
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  borderCache.set(key, t);
  return t;
}
