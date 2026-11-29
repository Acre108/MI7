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
    // The rest keep the classic layout and tile size (so a room reads the same in both
    // looks), with straight edges, flat bands and one light facet per piece, no noise.
    case 'tile': {
      const [cv, x] = canvas(S);
      const n = 4, s = S / n, gap = 3, cut = 9;
      x.fillStyle = shade(a, -0.12); x.fillRect(0, 0, S, S);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x0 = i * s + gap, y0 = j * s + gap, x1 = (i + 1) * s - gap, y1 = (j + 1) * s - gap;
        x.fillStyle = [a, b, d][Math.floor(r() * 3)];
        // Chamfered corners in place of the classic rounded ones.
        poly(x, S, [[x0 + cut, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, y1 - cut], [x1 - cut, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, y0 + cut]], false, false);
        facetLight(x, S, g, [[x0 + cut, y0], [x1 - cut, y0], [x0, y1 - cut], [x0, y0 + cut]]);
      }
      return cv;
    }
    case 'hex': {
      const [cv, x] = canvas(S);
      x.fillStyle = shade(a, -0.18); x.fillRect(0, 0, S, S);
      // Five across and six rows down, so the grid meets itself at every edge (the classic
      // hexes don't quite, and show seams). That squashes them by about 4%, unnoticed.
      const cols = 5, rows = 6, w = S / cols, step = S / rows, R = step / 1.5;
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * step;
        const corner = (k: number): [number, number] => {
          const ang = Math.PI / 6 + (k * Math.PI) / 3;
          // Side corners sit half a column out, less half the grout; top and bottom at R.
          return [cx + (Math.cos(ang) / Math.cos(Math.PI / 6)) * (w / 2 - 1.5), cy + Math.sin(ang) * (R - 3)];
        };
        x.fillStyle = [a, b, d][Math.floor(r() * 3)];
        poly(x, S, [0, 1, 2, 3, 4, 5].map(corner));
        // The three upper-left wedges catch the light.
        x.fillStyle = `rgba(255,250,240,${0.12 * g})`;
        poly(x, S, [[cx, cy], corner(2), corner(3), corner(4)]);
      }
      return cv;
    }
    case 'terrazzo': {
      const [cv, x] = canvas(S);
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      // Broad pale patches under the chips, then angular chips of the other colours.
      for (let i = 0; i < 5; i++) {
        x.fillStyle = `rgba(255,255,255,${0.1 * g})`;
        const cx = r() * S, cy = r() * S, s = 40 + r() * 50;
        poly(x, S, [[cx, cy - s], [cx + s, cy + s * 0.5], [cx - s * 0.8, cy + s * 0.6]]);
      }
      const chipColours = colors.slice(1).length ? colors.slice(1) : [shade(a, -0.2)];
      for (let i = 0; i < 150; i++) {
        x.fillStyle = chipColours[Math.floor(r() * chipColours.length)];
        const cx = r() * S, cy = r() * S, s = 3 + r() * 8, sides = 3 + Math.floor(r() * 3), turn = r() * Math.PI;
        poly(x, S, Array.from({ length: sides }, (_, k): [number, number] => {
          const ang = turn + (k / sides) * Math.PI * 2;
          const len = s * (0.6 + r() * 0.5);
          return [cx + Math.cos(ang) * len, cy + Math.sin(ang) * len];
        }));
      }
      return cv;
    }
    case 'checker': {
      const [cv, x] = canvas(S);
      const n = 4, s = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        x.fillStyle = (i + j) % 2 ? b : a;
        x.fillRect(i * s, j * s, s, s);
        // Half strength: any more and each square reads as two triangles.
        facetLight(x, S, g * 0.5, [[i * s, j * s], [(i + 1) * s, j * s], [i * s, (j + 1) * s]]);
      }
      return cv;
    }
    case 'logs': {
      // Each log is three flat bands, lit top, body, shadowed underside, with grain streaks.
      const [cv, x] = canvas(S);
      const n = 3, h = S / n;
      for (let j = 0; j < n; j++) {
        const base = [a, b, d][j % 3], y = j * h;
        x.fillStyle = shade(base, 0.05); x.fillRect(0, y, S, h * 0.3);
        x.fillStyle = base; x.fillRect(0, y + h * 0.3, S, h * 0.45);
        x.fillStyle = shade(base, -0.12); x.fillRect(0, y + h * 0.75, S, h * 0.25);
        for (let k = 0; k < 4; k++) {
          x.fillStyle = r() < 0.55 ? `rgba(90,55,25,${0.1 * g})` : `rgba(255,240,215,${0.14 * g})`;
          poly(x, S, streak(r, r() * S, y + h * (0.25 + r() * 0.5), 90 + r() * 90, h * (0.12 + r() * 0.12)), true, false);
        }
        x.fillStyle = 'rgba(70,40,20,0.28)'; x.fillRect(0, y, S, 3);
      }
      return cv;
    }
    case 'tartan': {
      // Crisp bands, as classic, with no noise; where bands cross, the colours stack.
      const [cv, x] = canvas(S);
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      x.globalAlpha = 0.35; x.fillStyle = b;
      for (let i = 0; i < S; i += 64) { x.fillRect(i + 10, 0, 18, S); x.fillRect(0, i + 10, S, 18); }
      x.globalAlpha = 0.3; x.fillStyle = d;
      for (let i = 0; i < S; i += 64) { x.fillRect(i + 44, 0, 6, S); x.fillRect(0, i + 44, S, 6); }
      x.globalAlpha = 1;
      return cv;
    }
    case 'stripes': {
      // Flat stripes, each with a thin shadow down one edge, like painted boards.
      const [cv, x] = canvas(S);
      const n = 4, s = S / n;
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? b : a;
        x.fillStyle = c; x.fillRect(i * s, 0, s, S);
        x.fillStyle = shade(c, -0.08 * Math.max(0.5, g)); x.fillRect((i + 1) * s - 4, 0, 4, S);
      }
      return cv;
    }
    case 'fern': {
      // The classic sprigs, with pointed triangular leaflets instead of ovals.
      const [cv, x] = canvas(S);
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      x.strokeStyle = b; x.fillStyle = b; x.lineWidth = 2;
      const sprig = (cx: number, cy: number, ang: number, len: number) => {
        x.save(); x.translate(cx, cy); x.rotate(ang);
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len); x.stroke();
        for (let k = 1; k < 7; k++) {
          const y = -len * (k / 7), l = len * 0.32 * (1 - k / 9);
          for (const side of [-1, 1]) {
            x.beginPath(); x.moveTo(0, y + 4); x.lineTo(side * l, y - l * 0.35); x.lineTo(0, y - 2); x.closePath(); x.fill();
          }
        }
        x.restore();
      };
      for (const [cx, cy, ang] of [[60, 110, -0.3], [190, 90, 0.35], [125, 230, 0.1], [250, 240, -0.2], [-5, 240, 0.2]]) sprig(cx, cy, ang, 80);
      return cv;
    }
    default:
      return null;
  }
}

/** A small angular chip (3–5 sides) of radius about `s`, wrapped across the tile edges. */
function chip(x: CanvasRenderingContext2D, S: number, r: () => number, cx: number, cy: number, s: number) {
  const sides = 3 + Math.floor(r() * 3), turn = r() * Math.PI;
  poly(x, S, Array.from({ length: sides }, (_, k): [number, number] => {
    const ang = turn + (k / sides) * Math.PI * 2, len = s * (0.6 + r() * 0.5);
    return [cx + Math.cos(ang) * len, cy + Math.sin(ang) * len];
  }));
}

/** Broad straight-edged tone patches over a ground colour: the low-poly stand-in for the
 *  classic soft radial blotches. */
function patches(x: CanvasRenderingContext2D, S: number, r: () => number, colours: string[], n: number, size: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colours[Math.floor(r() * colours.length)];
    x.globalAlpha = alpha;
    const cx = r() * S, cy = r() * S, s = size * (0.6 + r() * 0.8);
    poly(x, S, [[cx, cy - s], [cx + s, cy + s * (0.3 + r() * 0.4)], [cx - s * (0.7 + r() * 0.3), cy + s * 0.5]]);
  }
  x.globalAlpha = 1;
}

/** Outdoor ground in the low-poly look, one recipe per kind in shared/ground.ts, with the
 *  classic colours and layout, or null to keep the classic one. Each canvas covers 2×2
 *  tiles. Straight edges, flat patches, no per-pixel noise. */
export function drawLowPolyGround(kind: string): HTMLCanvasElement | null {
  const S = 256;
  const g = grain();
  const r = rng(kind.charCodeAt(0) * 977 + 5);
  const [cv, x] = canvas(S);
  const blades = (n: number, len: number, dark: string, light: string) => {
    for (let i = 0; i < n; i++) {
      const px = r() * S, py = r() * S, l = len * (0.6 + r() * 0.6), lean = (r() - 0.5) * 3;
      x.fillStyle = r() < 0.5 ? dark : light;
      poly(x, S, [[px - 1.3, py], [px + 1.3, py], [px + lean, py - l]]);
    }
  };
  const flower = (px: number, py: number, rad: number, petal: string, centre: string) => {
    x.fillStyle = petal;
    poly(x, S, Array.from({ length: 5 }, (_, k): [number, number] => {
      const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
      return [px + Math.cos(ang) * rad, py + Math.sin(ang) * rad];
    }));
    x.fillStyle = centre;
    poly(x, S, [[px - rad * 0.4, py], [px, py - rad * 0.4], [px + rad * 0.4, py], [px, py + rad * 0.4]]);
  };
  switch (kind) {
    case 'g': { // grass
      x.fillStyle = '#a3c785'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#b2d394', '#93bb76'], 26, 38, 0.5 * Math.min(1.4, g));
      blades(260, 6, 'rgba(70,120,50,0.3)', 'rgba(220,240,190,0.32)');
      for (let i = 0; i < 14; i++) flower(r() * S, r() * S, 3.2, '#fbf7f1', '#f4dc6b');
      return cv;
    }
    case 'f': { // wildflower meadow
      x.fillStyle = '#9cc27e'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#86b06a', '#b0d394'], 22, 32, 0.55 * Math.min(1.4, g));
      blades(320, 9, 'rgba(60,110,45,0.32)', 'rgba(215,235,180,0.34)');
      const flowers = ['#fbf7f1', '#f6d88a', '#f2bcc4', '#c8b5e6', '#ec9a86', '#ffffff'];
      for (let i = 0; i < 80; i++) flower(r() * S, r() * S, 2.6 + r() * 2, flowers[Math.floor(r() * flowers.length)], '#f2c94c');
      return cv;
    }
    case 'c': { // cobbles: chamfered setts with a lit top facet
      x.fillStyle = '#b9ad9d'; x.fillRect(0, 0, S, S);
      const n = 8, s = S / n, cut = 6;
      for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) {
        const x0 = i * s + (j % 2) * s / 2 + 2 + r() * 2, y0 = j * s + 2 + r() * 2, x1 = x0 + s - 5, y1 = y0 + s - 5;
        x.fillStyle = ['#ddd3c4', '#d2c6b4', '#e5ddcf', '#cbbfae'][Math.floor(r() * 4)];
        poly(x, S, [[x0 + cut, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, y1 - cut], [x1 - cut, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, y0 + cut]], true, false);
        x.fillStyle = `rgba(255,255,255,${0.16 * g})`;
        poly(x, S, [[x0 + cut, y0], [x1 - cut, y0], [x1 - cut * 1.5, y0 + s * 0.3], [x0 + cut * 1.5, y0 + s * 0.3]], true, false);
      }
      return cv;
    }
    case 'd': { // decking: flat boards with straight grain, gaps and square nail heads
      const n = 6, s = S / n;
      x.fillStyle = '#7a5a40'; x.fillRect(0, 0, S, S);
      const boards = ['#c99b72', '#bd8f66', '#d3a77e', '#b88a62'];
      for (let j = 0; j < n; j++) {
        const cut = r() * S;
        for (const [x0, x1] of [[0, cut], [cut, S]]) {
          x.fillStyle = boards[Math.floor(r() * boards.length)];
          x.fillRect(x0 + 1, j * s + 1.5, x1 - x0 - 2, s - 3);
          x.save(); x.beginPath(); x.rect(x0 + 1, j * s + 1.5, x1 - x0 - 2, s - 3); x.clip();
          for (let k = 0; k < 2; k++) {
            x.fillStyle = r() < 0.55 ? `rgba(90,60,40,${0.12 * g})` : `rgba(255,240,215,${0.15 * g})`;
            poly(x, S, streak(r, x0 + (x1 - x0) * (0.2 + r() * 0.6), j * s + s * (0.3 + r() * 0.4), (x1 - x0) * 0.6, s * 0.3), false, false);
          }
          x.restore();
          x.fillStyle = 'rgba(60,45,35,0.5)';
          for (const nx of [x0 + 6, x1 - 6]) for (const ny of [j * s + 7, j * s + s - 7]) x.fillRect(nx - 1.3, ny - 1.3, 2.6, 2.6);
        }
      }
      return cv;
    }
    case 's': { // gravel: angular chips
      x.fillStyle = '#e4d7bf'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#d8caae', '#efe5d2'], 10, 50, 0.45 * g);
      const stones = ['#d3c4a8', '#efe5d2', '#c9b99d', '#ddd0b8'];
      for (let i = 0; i < 420; i++) { x.fillStyle = stones[Math.floor(r() * 4)]; chip(x, S, r, r() * S, r() * S, 2 + r() * 3); }
      return cv;
    }
    case 'b': { // planting bed: faceted soil, pointed leaves, small star flowers
      x.fillStyle = '#8f6a4e'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#7a5840', '#a07a5c'], 24, 26, 0.5 * g);
      const leaves = ['#86b56f', '#6e9f5f'];
      for (let i = 0; i < 70; i++) {
        x.fillStyle = leaves[r() < 0.5 ? 0 : 1];
        const cx = r() * S, cy = r() * S, l = 7 + r() * 8, w = 3 + r() * 3, a = r() * Math.PI;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        poly(x, S, [[cx - c * l, cy - s * l], [cx - s * w, cy + c * w], [cx + c * l, cy + s * l], [cx + s * w, cy - c * w]]);
      }
      const flowers = ['#ec9a86', '#f6d88a', '#c8b5e6', '#f2bcc4', '#fbf7f1'];
      for (let i = 0; i < 40; i++) flower(r() * S, r() * S, 3.5 + r() * 2, flowers[Math.floor(r() * flowers.length)], '#f2c94c');
      return cv;
    }
    case 'w': // pond
    case 'o': { // stepping stones: the same water; the stones are meshes
      x.fillStyle = '#86bfd2'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#9bcddd', '#76b2c7'], 16, 46, 0.5 * g);
      // Straight glints in place of the classic curved ripples.
      for (let i = 0; i < 26; i++) {
        x.fillStyle = `rgba(255,255,255,${0.18 + r() * 0.2})`;
        const px = r() * S, py = r() * S, w = 12 + r() * 22;
        poly(x, S, [[px - w, py], [px, py - 2.2], [px + w, py], [px, py + 0.8]]);
      }
      return cv;
    }
    case 'a': { // sand: flat tones, zigzag ripples, a few shells
      x.fillStyle = '#f0dcb4'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#e6cfa2', '#f7e7c6'], 16, 44, 0.5 * g);
      x.strokeStyle = 'rgba(190,160,110,0.22)'; x.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const py = r() * S, amp = 3 + r() * 3, step = 16 + r() * 8;
        for (const dx of [-S, 0]) {
          x.beginPath();
          for (let k = 0, px = dx; px <= S + dx + step; k++, px += step) x[k ? 'lineTo' : 'moveTo'](px, py + (k % 2 ? amp : -amp));
          x.stroke();
        }
      }
      for (let i = 0; i < 6; i++) { x.fillStyle = ['#fbf3e6', '#f2bcc4', '#e9d6c0'][Math.floor(r() * 3)]; chip(x, S, r, r() * S, r() * S, 3); }
      return cv;
    }
    case 'p': { // flagstones: irregular straight-sided slabs with mossy joints
      x.fillStyle = '#a9b293'; x.fillRect(0, 0, S, S);
      const slabs = ['#d6d0c4', '#cbc4b6', '#e0dacf', '#c2bbad'];
      const n = 3, s = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const ox = (j % 2) * s * 0.4, x0 = i * s + ox + 3, y0 = j * s + 3, x1 = x0 + s - 8, y1 = y0 + s - 8;
        const jit = () => (r() - 0.5) * 8;
        const pts: [number, number][] = [[x0 + jit(), y0 + jit()], [(x0 + x1) / 2 + jit(), y0 + jit() * 0.5], [x1 + jit(), y0 + jit()], [x1 + jit(), y1 + jit()], [x0 + jit(), y1 + jit()]];
        x.fillStyle = slabs[Math.floor(r() * slabs.length)];
        poly(x, S, pts, true, false);
        x.fillStyle = `rgba(255,255,255,${0.1 * g})`;
        poly(x, S, [pts[0], pts[1], pts[2], [(x0 + x1) / 2, (y0 + y1) / 2]], true, false);
      }
      return cv;
    }
    case 'e': { // dirt path: flat tones, straight ruts, angular pebbles
      x.fillStyle = '#c4a07a'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#b8936c', '#d0ae88'], 20, 40, 0.5 * g);
      x.fillStyle = 'rgba(120,90,60,0.16)';
      for (const y0 of [S * 0.33, S * 0.66]) poly(x, S, [[-10, y0 - 2], [S / 2, y0 + 3], [S + 10, y0 - 2], [S + 10, y0 + 3], [S / 2, y0 + 7], [-10, y0 + 3]], false, true);
      const pebbles = ['#ad8a64', '#d6b892', '#9c7b58'];
      for (let i = 0; i < 140; i++) { x.fillStyle = pebbles[Math.floor(r() * 3)]; chip(x, S, r, r() * S, r() * S, 1.5 + r() * 2); }
      return cv;
    }
    case 't': { // vegetable patch: soil rows with pointed leaves and the odd fruit
      x.fillStyle = '#7d5a40'; x.fillRect(0, 0, S, S);
      patches(x, S, r, ['#6c4c35', '#8c6849'], 18, 26, 0.5 * g);
      const rows = 4, s = S / rows;
      const leaves = ['#7fb366', '#9cc77f', '#6aa35f'];
      for (let j = 0; j < rows; j++) {
        x.fillStyle = 'rgba(40,25,15,0.25)'; x.fillRect(0, j * s + s * 0.78, S, s * 0.16);
        for (let px = 10; px < S; px += 22) {
          const cy = j * s + s * 0.45;
          x.fillStyle = leaves[Math.floor(r() * leaves.length)];
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI + r() * 0.4, l = 6 + r() * 3, cx = px + (r() - 0.5) * 6, cyy = cy + (r() - 0.5) * 4;
            poly(x, S, [[cx - Math.cos(a) * l, cyy - Math.sin(a) * l], [cx - Math.sin(a) * 2.5, cyy + Math.cos(a) * 2.5], [cx + Math.cos(a) * l, cyy + Math.sin(a) * l], [cx + Math.sin(a) * 2.5, cyy - Math.cos(a) * 2.5]]);
          }
          if (r() < 0.25) { x.fillStyle = r() < 0.5 ? '#dd7766' : '#f0a24a'; x.fillRect(px - 2.5, cy + 2, 5, 5); }
        }
      }
      return cv;
    }
    default:
      return null;
  }
}

/** Lighten one face of a piece (its upper-left part), the low-poly stand-in for a bevel. */
function facetLight(x: CanvasRenderingContext2D, S: number, g: number, pts: [number, number][]) {
  x.fillStyle = `rgba(255,250,240,${0.12 * g})`;
  poly(x, S, pts, false, false);
}

const borderCache = new Map<string, THREE.Texture>();
/** The wall frieze on a deeper band of the wall colour: a run of triangles (low-poly) or
 *  two interlaced waves (classic). One canvas per world unit along the wall. */
export function borderTexture(wall: string, c1: string, c2: string, motif: 'triangles' | 'waves' = 'triangles'): THREE.Texture {
  const key = `${wall}|${c1}|${c2}|${motif}|${style.grain}`;
  let t = borderCache.get(key);
  if (t) return t;
  const [cv, x] = canvas(128, 32);
  x.fillStyle = shade(wall, -0.1); x.fillRect(0, 0, 128, 32);
  x.fillStyle = shade(wall, -0.2); x.fillRect(0, 0, 128, 3); x.fillRect(0, 29, 128, 3);
  if (motif === 'waves') {
    // Two waves a half-period apart, each completing two cycles per canvas so the band
    // tiles seamlessly along the wall.
    x.lineCap = 'round';
    for (const [colour, phase, width] of [[c2, Math.PI, 5], [c1, 0, 6.5]] as const) {
      x.strokeStyle = colour; x.lineWidth = width;
      x.beginPath();
      for (let px = -2; px <= 130; px += 2) {
        const py = 16 + Math.sin((px / 128) * Math.PI * 4 + phase) * 6.5;
        if (px === -2) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.stroke();
    }
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 4;
    borderCache.set(key, t);
    return t;
  }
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
