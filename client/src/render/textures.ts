// Procedural textures drawn on canvases. Simple, readable patterns rather than
// photoreal detail: grain, weave, terrazzo chips, plaster mottling.

import * as THREE from 'three';
import type { GroundKind } from '../../../shared/ground';
import { MATERIALS } from '../../../shared/catalogue';
import type { PartTexture } from '../../../shared/types';
import { drawLowPolyGround, drawLowPolyMaterial, drawLowPolyPart } from './lowpolyTextures';
import { gouache, illustrative, lowPoly, style, styleKey, tone } from './style';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function shade(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return `#${c.getHexString()}`;
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, r: () => number, alpha = 0.06) {
  for (let i = 0; i < amount; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 1.4})`;
    const s = 1 + r() * 2;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

function toTexture(c: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function paintStroke(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tilt: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.3, y - h * 0.3, x + w, y + tilt);
  ctx.lineTo(x + w * 0.91, y + h * 0.36 + tilt);
  ctx.lineTo(x + w * 0.64, y + h * 0.48 + tilt);
  ctx.lineTo(x + w * 0.8, y + h * 0.65 + tilt);
  ctx.quadraticCurveTo(x + w * 0.32, y + h * 1.28, x - w * 0.04, y + h * 0.68);
  ctx.fill();
}

/** Dry, irregular strokes that wrap across the tile edges. */
function brushStrokes(ctx: CanvasRenderingContext2D, size: number, r: () => number, shape: 'grain' | 'dab' | 'wash', strength: number, pigments = ['#303030', '#fff']) {
  const count = { grain: 22, dab: 30, wash: 14 }[shape];
  const width = { grain: 0.37, dab: 0.16, wash: 0.65 }[shape];
  const height = { grain: 0.027, dab: 0.085, wash: 0.34 }[shape];
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = r() * size, y = r() * size;
    const w = size * (0.09 + r() * width);
    const h = size * (0.012 + r() * height);
    const tilt = (r() - 0.5) * h * 1.5;
    ctx.fillStyle = pigments[Math.floor(r() * pigments.length)];
    ctx.globalAlpha = strength * (0.35 + r() * 0.65);
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const px = x + dx, py = y + dy;
      if (px + w < 0 || px - w * 0.1 > size || py + h * 2 < 0 || py - h * 2 > size) continue;
      paintStroke(ctx, px, py, w, h, tilt);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- furniture part textures

const partCache = new Map<string, THREE.Texture>();
const twoToneParts = new Set<PartTexture>([
  'stripe', 'band', 'plaid', 'terrazzo', 'paper', 'squiggle', 'dip-dye',
  'enamel-bands', 'brushed-rings', 'paint-strokes', 'chalk-border', 'slat-grain', 'blueprint-grid', 'contour-lines', 'marbled',
  'gingham',
  'shell-inlay', 'rain-drops', 'fleece', 'crackle', 'ripples', 'feather', 'ember-gloss',
  'brushed-lines', 'sunburst', 'oak-grain', 'stallboard', 'street-map', 'stars',
]);

/** Greyscale textures get multiplied by the part colour; two-tone ones carry their own colour. */
export function partTexture(kind: PartTexture, c: string, c2?: string): { map: THREE.Texture; tinted: boolean } | null {
  if (kind === 'plain' || kind === 'glow') return null;
  const twoTone = twoToneParts.has(kind);
  const key = `${twoTone ? `${kind}|${c}|${c2}` : kind}|${styleKey()}`;
  let tex = partCache.get(key);
  if (!tex) {
    tex = toTexture((lowPoly() && drawLowPolyPart(kind)) || drawPart(kind, c, c2 ?? '#ffffff'));
    partCache.set(key, tex);
  }
  return { map: tex, tinted: !twoTone };
}

function drawPart(kind: PartTexture, c: string, c2: string): HTMLCanvasElement {
  const S = 128;
  const [cv, x] = canvas(S);
  const r = rng(kind.length * 977 + c.charCodeAt(2));
  switch (kind) {
    case 'shell-inlay': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      brushStrokes(x, S, r, 'grain', .2, [shade(c, -.14)]);
      chips(x, S, r, [c2, '#d9c8dd', '#d2e1d8', '#fff3df'], 29, 2.5, 8);
      break;
    }
    case 'rain-drops': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 34; i++) {
        const px = 4 + r() * 120, py = 4 + r() * 120, size = 1.5 + r() * 5;
        x.fillStyle = shade(c, -.11); x.beginPath(); x.ellipse(px, py, size * .72, size, .28, 0, Math.PI * 2); x.fill();
        x.fillStyle = c2; x.beginPath(); x.ellipse(px - size * .2, py - size * .25, size * .45, size * .52, .28, 0, Math.PI * 2); x.fill();
      }
      break;
    }
    case 'fleece': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      brushStrokes(x, S, r, 'dab', .34, [c2]);
      for (let i = 0; i < 230; i++) {
        x.fillStyle = r() < .8 ? c2 : shade(c, -.07);
        x.globalAlpha = .2 + r() * .35;
        x.beginPath(); x.arc(r() * S, r() * S, 1 + r() * 3, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
      break;
    }
    case 'crackle': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      brushStrokes(x, S, r, 'wash', .31, [c2, shade(c, .18)]);
      const points = Array.from({ length: 8 }, (_, row) =>
        Array.from({ length: 8 }, (_, col): [number, number] => [col * 20 - 5 + (r() - .5) * 15, row * 20 - 5 + (r() - .5) * 15]));
      x.strokeStyle = c2; x.lineWidth = .85;
      for (let row = 0; row < points.length - 1; row++) {
        for (let col = 0; col < points[row].length - 1; col++) {
          const a = points[row][col], b = points[row][col + 1], down = points[row + 1][col];
          x.beginPath(); x.moveTo(...a); x.lineTo(...b);
          x.moveTo(...a); x.lineTo(...down);
          if (r() < .39) x.lineTo(...b);
          x.stroke();
        }
      }
      break;
    }
    case 'ripples': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      for (let i = -1; i < 9; i++) {
        for (const [offset, tint, width] of [[0, shade(c, -.09), 4], [3, c2, 2.7]] as const) {
          x.strokeStyle = tint; x.lineWidth = width;
          x.beginPath();
          for (let px = 0; px <= S; px += 2) x.lineTo(px, i * 16 + offset + Math.sin(px * Math.PI / 32 + i * .7) * 5);
          x.stroke();
        }
      }
      break;
    }
    case 'feather': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.strokeStyle = c2; x.globalAlpha = .6;
      for (const [px, py, angle] of [[34, 41, .43], [92, 88, -.6]]) {
        x.save(); x.translate(px, py); x.rotate(angle);
        x.lineWidth = 1.8; x.beginPath(); x.moveTo(0, 28); x.quadraticCurveTo(-2, 0, 4, -28); x.stroke();
        for (let i = 0; i < 10; i++) {
          const y = 17 - i * 4.1, breadth = 5 + Math.sin((i + 1) / 11 * Math.PI) * 9;
          x.lineWidth = 1.15; x.beginPath(); x.moveTo(-breadth, y - 7); x.quadraticCurveTo(-6, y - 2, 0, y);
          x.quadraticCurveTo(breadth * .6, y - 4, breadth, y - 12); x.stroke();
        }
        x.restore();
      }
      x.globalAlpha = 1;
      break;
    }
    case 'ember-gloss': {
      const gradient = x.createLinearGradient(0, 0, S, S);
      gradient.addColorStop(0, c); gradient.addColorStop(.36, c2); gradient.addColorStop(.63, c); gradient.addColorStop(1, shade(c, -.09));
      x.fillStyle = gradient; x.fillRect(0, 0, S, S);
      brushStrokes(x, S, r, 'grain', .14, [c2]);
      break;
    }
    case 'brushed-lines': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 180; i++) {
        x.fillStyle = i % 3 ? c2 : shade(c, .19); x.globalAlpha = r() * .36;
        x.fillRect(r() * S, r() * S, 9 + r() * S, .5 + r());
      }
      x.globalAlpha = 1;
      break;
    }
    case 'sunburst': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.fillStyle = c2;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        x.beginPath();
        x.moveTo(64 + 23 * Math.cos(a), 64 + 23 * Math.sin(a));
        x.lineTo(64 + 97 * Math.cos(a - .12), 64 + 97 * Math.sin(a - .12));
        x.lineTo(64 + 97 * Math.cos(a + .12), 64 + 97 * Math.sin(a + .12)); x.fill();
      }
      x.beginPath(); x.arc(64, 64, 17, 0, Math.PI * 2); x.fill();
      break;
    }
    case 'oak-grain':
    case 'stallboard': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      if (kind === 'stallboard') {
        for (let row = 0; row < 4; row++) {
          const y = row * 32, seam = row * 31 % 86 + 14;
          x.fillStyle = shade(c, (r() - .5) * .12); x.fillRect(0, y + 1, seam, 31);
          x.fillStyle = c2; x.fillRect(0, y, S, 1.4); x.fillRect(seam, y, 1.6, 32);
          x.fillRect(seam - 7, y + 9, 14, 5); x.fillRect(seam - 7, y + 21, 14, 5);
        }
      }
      x.strokeStyle = c2;
      for (let i = 0; i < 36; i++) {
        const y = r() * S, bend = kind === 'oak-grain' ? 3.4 : 1.25;
        x.globalAlpha = .15 + r() * .28;
        x.lineWidth = .5 + r() * 1.8;
        x.beginPath();
        for (let px = 0; px <= S; px += 4) x.lineTo(px, y + Math.sin(px * Math.PI / 64 + i) * bend);
        x.stroke();
      }
      x.globalAlpha = 1;
      break;
    }
    case 'street-map': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.lineJoin = 'round'; x.lineCap = 'round';
      const roads = [
        [[0, 32], [45, 32], [78, 57], [128, 57]], [[15, 0], [15, 62], [35, 81], [35, 128]],
        [[0, 100], [79, 100], [112, 85], [128, 85]], [[86, 0], [86, 43], [109, 68], [109, 128]],
      ];
      for (const [width, tint] of [[7, c2], [3, '#f6f2e7']] as const) {
        x.strokeStyle = tint; x.lineWidth = width;
        for (const road of roads) { x.beginPath(); for (const [px, py] of road) x.lineTo(px, py); x.stroke(); }
      }
      x.strokeStyle = '#ce756b'; x.lineWidth = 3.2;
      x.beginPath(); x.moveTo(15, 32); x.lineTo(45, 32); x.lineTo(78, 57); x.lineTo(108, 57); x.stroke();
      x.fillStyle = '#ce756b';
      for (const [px, py] of [[15, 32], [108, 57], [35, 100]]) { x.beginPath(); x.arc(px, py, 3.8, 0, Math.PI * 2); x.fill(); }
      break;
    }
    case 'stars': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.fillStyle = c2;
      for (const [px, py, radius] of [[28, 29, 10], [87, 19, 7], [64, 68, 11], [107, 93, 8], [22, 105, 6]]) {
        x.beginPath();
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4, edge = i % 2 ? radius * .38 : radius;
          x.lineTo(px + edge * Math.cos(angle), py + edge * Math.sin(angle));
        }
        x.fill();
      }
      break;
    }
    case 'dip-dye': {
      const dye = x.createLinearGradient(0, 0, 0, S);
      dye.addColorStop(0.38, c); dye.addColorStop(0.62, c2);
      x.fillStyle = dye; x.fillRect(0, 0, S, S);
      break;
    }
    case 'enamel-bands': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.strokeStyle = c2; x.lineWidth = 5;
      x.strokeRect(8, 8, S - 16, S - 16);
      x.strokeStyle = shade(c, -.12); x.lineWidth = 2;
      x.strokeRect(14, 14, S - 28, S - 28);
      break;
    }
    case 'brushed-rings': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      for (let radius = 3; radius < S * .75; radius += 2) {
        const groove = radius % 12 === 3;
        x.strokeStyle = groove ? c2 : shade(c, (r() - .5) * .12);
        x.globalAlpha = groove ? .51 : .48;
        x.lineWidth = groove ? 2 : .7;
        x.beginPath(); x.arc(S / 2, S / 2, radius, 0, Math.PI * 2); x.stroke();
      }
      x.globalAlpha = 1;
      break;
    }
    case 'paint-strokes': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      for (const [i, pigment] of [c2, '#7fb8ce', '#cb984c', c2, '#7fb8ce'].entries()) {
        x.fillStyle = pigment;
        const px = [12, 52, 9, 63, 41][i], py = [23, 48, 76, 87, 108][i], width = [86, 65, 65, 56, 58][i];
        paintStroke(x, px, py, width, 17, i % 2 ? 8 : -15);
        x.fillStyle = shade(pigment, .08);
        paintStroke(x, px + 4, py + 3, width - 14, 6, i % 2 ? 8 : -15);
      }
      noise(x, S, S, 540, r, .08);
      break;
    }
    case 'chalk-border': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      brushStrokes(x, S, r, 'wash', .09, [c2]);
      x.strokeStyle = c2; x.lineWidth = 1.6; x.lineCap = 'round';
      for (let side = 0; side < 4; side++) {
        x.save(); x.translate(S / 2, S / 2); x.rotate(side * Math.PI / 2); x.translate(-S / 2, -S / 2);
        x.globalAlpha = .71;
        x.beginPath(); x.moveTo(15, 13); x.quadraticCurveTo(40, 9, 60, 14);
        x.quadraticCurveTo(88, 18, 114, 11); x.stroke();
        for (const px of [27, 62, 97]) {
          x.beginPath();
          x.moveTo(px - 4, 22); x.lineTo(px + 4, 28); x.moveTo(px + 3, 21); x.lineTo(px - 3, 29);
          x.stroke();
        }
        x.restore();
      }
      noise(x, S, S, 400, r, .06);
      break;
    }
    case 'slat-grain': {
      for (let y = 0; y < S; y += 16) {
        const slat = x.createLinearGradient(0, y, 0, y + 16);
        slat.addColorStop(0, c2); slat.addColorStop(.2, shade(c, .07));
        slat.addColorStop(.52, c); slat.addColorStop(1, c2);
        x.fillStyle = slat; x.fillRect(0, y, S, 16);
        x.strokeStyle = shade(c, -.09); x.lineWidth = .6;
        for (const offset of [5, 8, 11]) {
          const phase = r() * Math.PI * 2;
          x.beginPath();
          for (let px = 0; px <= S; px += 4) x.lineTo(px, y + offset + Math.sin(px * Math.PI / 32 + phase));
          x.stroke();
        }
      }
      break;
    }
    case 'blueprint-grid': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.fillStyle = c2;
      for (let i = 0; i < S; i += 16) {
        x.globalAlpha = i % 64 ? .48 : .84;
        const width = i % 64 ? 1 : 2;
        x.fillRect(i, 0, width, S); x.fillRect(0, i, S, width);
      }
      x.globalAlpha = 1;
      break;
    }
    case 'contour-lines': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.strokeStyle = c2; x.lineWidth = 1.5;
      for (const [cx, cy] of [[56, 60], [120, 132]]) {
        for (let radius = 10; radius <= 65; radius += 9) {
          x.beginPath();
          for (let i = 0; i < 48; i++) {
            const angle = i / 48 * Math.PI * 2;
            const edge = radius * (1 + .16 * Math.cos(3 * angle) + .09 * Math.sin(5 * angle));
            x.lineTo(cx + edge * Math.cos(angle), cy + edge * Math.sin(angle) * .77);
          }
          x.closePath(); x.stroke();
        }
      }
      noise(x, S, S, 270, r, .06);
      break;
    }
    case 'marbled': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      for (let i = -4; i < 8; i++) {
        x.strokeStyle = i % 2 ? c2 : shade(c, .15);
        x.globalAlpha = .25 + r() * .35;
        x.lineWidth = 2 + r() * 11;
        x.beginPath();
        x.moveTo(-8, i * 21); x.bezierCurveTo(38, i * 21 - 22, 54, i * 21 + 60, S + 8, i * 21 + 46);
        x.stroke();
      }
      x.globalAlpha = 1;
      break;
    }
    case 'wood': {
      x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, S, S);
      if (gouache()) {
        brushStrokes(x, S, r, 'grain', 0.32);
        break;
      }
      for (let i = 0; i < 14; i++) {
        const y0 = r() * S;
        x.strokeStyle = `rgba(90,60,30,${0.08 + r() * 0.1})`;
        x.lineWidth = 1 + r() * 2;
        x.beginPath();
        for (let px = 0; px <= S; px += 8) x.lineTo(px, y0 + Math.sin(px / 18 + i) * 3);
        x.stroke();
      }
      noise(x, S, S, 300, r, 0.04);
      break;
    }
    case 'fabric': {
      x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, S, S);
      x.globalAlpha = 0.07;
      for (let i = 0; i < S; i += 3) { x.fillStyle = '#000'; x.fillRect(i, 0, 1, S); x.fillRect(0, i, S, 1); }
      x.globalAlpha = 1;
      noise(x, S, S, 500, r, 0.03);
      break;
    }
    case 'weave': {
      x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, S, S);
      const n = 8, s = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const horiz = (i + j) % 2 === 0;
        const g = x.createLinearGradient(i * s, j * s, horiz ? i * s : (i + 1) * s, horiz ? (j + 1) * s : j * s);
        g.addColorStop(0, '#d0d0d0'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#cacaca');
        x.fillStyle = g;
        x.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
      }
      break;
    }
    case 'knit': {
      x.fillStyle = '#e2e2e2'; x.fillRect(0, 0, S, S);
      const cols = 8, rows = 10, w = S / cols, h = S / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        x.fillStyle = '#fbfbfb';
        for (const side of [-1, 1]) {
          x.beginPath();
          x.ellipse(i * w + w / 2 + side * w * 0.2, j * h + h / 2, w * 0.24, h * 0.62, side * 0.5, 0, Math.PI * 2);
          x.fill();
        }
      }
      noise(x, S, S, 200, r, 0.04);
      break;
    }
    case 'stripe':
    case 'band': {
      const n = 6, s = S / n;
      for (let i = 0; i < n; i++) {
        x.fillStyle = i % 2 ? c2 : c;
        if (kind === 'stripe') x.fillRect(i * s, 0, s, S); else x.fillRect(0, i * s, S, s);
      }
      noise(x, S, S, 250, r, 0.03);
      break;
    }
    case 'plaid': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.globalAlpha = 0.45;
      x.fillStyle = c2;
      for (let i = 0; i < S; i += 32) { x.fillRect(i + 4, 0, 10, S); x.fillRect(0, i + 4, S, 10); }
      x.globalAlpha = 0.25;
      x.fillStyle = shade(c, -0.25);
      for (let i = 0; i < S; i += 32) { x.fillRect(i + 22, 0, 3, S); x.fillRect(0, i + 22, S, 3); }
      x.globalAlpha = 1;
      break;
    }
    case 'gingham': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.fillStyle = c2; x.globalAlpha = .6;
      for (let i = 0; i < S; i += 32) { x.fillRect(i, 0, 16, S); x.fillRect(0, i, S, 16); }
      x.globalAlpha = 1;
      noise(x, S, S, 310, r, .04);
      break;
    }
    case 'terrazzo': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      chips(x, S, r, ['#e59aa6', '#a8c79e', '#f6d88a', '#86bccb', '#cdb8a8'], 70, 2, 7);
      noise(x, S, S, 300, r, 0.03);
      break;
    }
    case 'leaf': {
      x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, S, S);
      if (gouache()) {
        brushStrokes(x, S, r, 'dab', 0.19);
        brushStrokes(x, S, r, 'wash', 0.11);
        break;
      }
      x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(S / 2, 0); x.lineTo(S / 2, S); x.stroke();
      x.strokeStyle = 'rgba(0,0,0,0.12)'; x.lineWidth = 2;
      for (let y = 8; y < S; y += 14) {
        x.beginPath(); x.moveTo(S / 2, y); x.lineTo(S * 0.1, y - 10); x.moveTo(S / 2, y); x.lineTo(S * 0.9, y - 10); x.stroke();
      }
      break;
    }
    case 'paper': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.strokeStyle = c2; x.fillStyle = c2; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(S * 0.5, S * 0.92); x.quadraticCurveTo(S * 0.42, S * 0.5, S * 0.55, S * 0.1); x.stroke();
      for (let k = 0; k < 9; k++) {
        const t = 0.15 + k * 0.085;
        const px = S * (0.5 - 0.05 * Math.sin(t * 3)), py = S * (0.92 - t * 0.85);
        const len = S * (0.22 - k * 0.016);
        for (const side of [-1, 1]) {
          x.beginPath();
          x.ellipse(px + side * len / 2, py - 4, len / 2, 4, side * -0.4, 0, Math.PI * 2);
          x.fill();
        }
      }
      noise(x, S, S, 200, r, 0.03);
      break;
    }
    case 'squiggle': {
      x.fillStyle = c; x.fillRect(0, 0, S, S);
      x.strokeStyle = c2; x.lineWidth = 6; x.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const cx = r() * S, cy = r() * S, a = r() * Math.PI;
        x.beginPath();
        for (let t = -1; t <= 1; t += 0.1) {
          const px = cx + Math.cos(a) * t * 22 + Math.sin(t * 6) * Math.sin(a) * 6;
          const py = cy + Math.sin(a) * t * 22 - Math.sin(t * 6) * Math.cos(a) * 6;
          if (t === -1) x.moveTo(px, py); else x.lineTo(px, py);
        }
        x.stroke();
      }
      break;
    }
  }
  if (gouache() && ['fabric', 'weave', 'knit', 'stripe', 'plaid', 'squiggle'].includes(kind)) {
    brushStrokes(x, S, r, 'grain', 0.17);
  }
  return cv;
}

function chips(x: CanvasRenderingContext2D, S: number, r: () => number, colours: string[], n: number, min: number, max: number) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colours[Math.floor(r() * colours.length)];
    const cx = r() * S, cy = r() * S, rad = min + r() * (max - min);
    x.beginPath();
    const sides = 4 + Math.floor(r() * 3);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + r() * 0.6;
      const rr = rad * (0.6 + r() * 0.5);
      x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    x.fill();
  }
}

// ---------------------------------------------------------------- room materials

const matCache = new Map<string, HTMLCanvasElement>();
const roomPigments: Record<string, string[]> = {
  'oak-planks': ['#b77a45', '#a7693b', '#c5894c'],
  'buttermilk-plaster': ['#ead9b4', '#b99465', '#f5e5c0'],
  'sage-limewash': ['#83a381', '#587a68', '#aec099'],
  'checker-lino': ['#e8d8b8', '#518899'],
};

/** Canvas for a floor or wall material. Floors cover 2×2 tiles, walls 1×1 units. */
export function materialCanvas(id: string): HTMLCanvasElement {
  const cacheKey = `${id}|${styleKey()}`;
  let cv = matCache.get(cacheKey);
  if (cv) return cv;
  const m = MATERIALS[id] ?? MATERIALS['oak-planks'];
  // The display palette (style.ts `tone`) recolours materials as drawn; saved ids stay.
  const shown = m.colors.map((c) => tone(c));
  const low = lowPoly() ? drawLowPolyMaterial(m.pattern, shown) : null;
  if (low) { matCache.set(cacheKey, low); return low; }
  const S = 256;
  const [c, x] = canvas(S);
  const r = rng(id.length * 131 + id.charCodeAt(0) * 7);
  const colors = (illustrative() && roomPigments[id]) || shown;
  const [a, b = a, d = a] = colors;
  switch (m.pattern) {
    case 'planks': {
      const rows = 5, h = S / rows, painted = gouache();
      for (let j = 0; j < rows; j++) {
        let px = -r() * 160;
        while (px < S) {
          const len = 140 + r() * 140;
          const base = [a, b, d][Math.floor(r() * 3)];
          x.fillStyle = base;
          x.fillRect(px, j * h, len, h);
          if (painted) {
            for (let k = 0; k < 5; k++) {
              x.fillStyle = shade(base, k % 2 ? 0.045 : -0.045);
              const w = len * (0.18 + r() * 0.43);
              const sx = px + 8 + r() * (len - w - 16);
              const sy = j * h + 6 + r() * (h - 17);
              paintStroke(x, sx, sy, w, 2 + r() * 5, (r() - 0.5) * 5);
            }
          } else {
            for (let k = 0; k < 4; k++) {
              x.strokeStyle = `rgba(80,50,20,${0.06 + r() * 0.06})`; x.lineWidth = 1;
              const y = j * h + 3 + r() * (h - 6);
              x.beginPath(); x.moveTo(px, y); x.bezierCurveTo(px + len / 3, y + 2, px + len * 0.6, y - 2, px + len, y); x.stroke();
            }
          }
          x.fillStyle = 'rgba(70,40,20,0.16)'; x.fillRect(px, j * h, 2, h);
          px += len;
        }
        x.fillStyle = 'rgba(70,40,20,0.18)'; x.fillRect(0, j * h, S, 2);
        x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, j * h + 2, S, 2);
      }
      break;
    }
    case 'tile': {
      const n = 4, s = S / n;
      x.fillStyle = shade(a, -0.12); x.fillRect(0, 0, S, S);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        x.fillStyle = [a, b, d][Math.floor(r() * 3)];
        roundRect(x, i * s + 3, j * s + 3, s - 6, s - 6, 8); x.fill();
      }
      noise(x, S, S, 900, r, 0.04);
      break;
    }
    case 'hex': {
      x.fillStyle = shade(a, -0.18); x.fillRect(0, 0, S, S);
      const R = S / 8, w = Math.sqrt(3) * R;
      for (let row = -1; row < 7; row++) for (let col = -1; col < 6; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * R * 1.5;
        x.fillStyle = [a, b, d][Math.floor(r() * 3)];
        x.beginPath();
        for (let k = 0; k < 6; k++) { const ang = Math.PI / 6 + (k * Math.PI) / 3; x.lineTo(cx + Math.cos(ang) * (R - 3), cy + Math.sin(ang) * (R - 3)); }
        x.fill();
      }
      noise(x, S, S, 800, r, 0.05);
      break;
    }
    case 'terrazzo': {
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      chips(x, S, r, shown.slice(1), 260, 2, 9);
      noise(x, S, S, 900, r, 0.03);
      break;
    }
    case 'checker': {
      const n = 4, s = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? b : a; x.fillRect(i * s, j * s, s, s); }
      noise(x, S, S, 600, r, 0.03);
      break;
    }
    case 'plaster': {
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      if (gouache()) {
        brushStrokes(x, S, r, 'wash', 0.28, [b, d]);
        break;
      }
      for (let i = 0; i < 60; i++) {
        const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 30 + r() * 50);
        g.addColorStop(0, b + '66'); g.addColorStop(1, b + '00');
        x.fillStyle = g; x.fillRect(0, 0, S, S);
      }
      noise(x, S, S, 1200, r, 0.025);
      break;
    }
    case 'logs': {
      const n = 3, h = S / n;
      for (let j = 0; j < n; j++) {
        const g = x.createLinearGradient(0, j * h, 0, (j + 1) * h);
        const base = [a, b, d][j % 3];
        g.addColorStop(0, shade(base, -0.14)); g.addColorStop(0.25, shade(base, 0.05)); g.addColorStop(0.6, base); g.addColorStop(1, shade(base, -0.2));
        x.fillStyle = g; x.fillRect(0, j * h, S, h);
        for (let k = 0; k < 5; k++) {
          x.strokeStyle = 'rgba(80,50,20,0.1)';
          const y = j * h + 8 + r() * (h - 16);
          x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(S / 3, y + 3, (S * 2) / 3, y - 3, S, y); x.stroke();
        }
      }
      break;
    }
    case 'tartan': {
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      x.globalAlpha = 0.35; x.fillStyle = b;
      for (let i = 0; i < S; i += 64) { x.fillRect(i + 10, 0, 18, S); x.fillRect(0, i + 10, S, 18); }
      x.globalAlpha = 0.3; x.fillStyle = d;
      for (let i = 0; i < S; i += 64) { x.fillRect(i + 44, 0, 6, S); x.fillRect(0, i + 44, S, 6); }
      x.globalAlpha = 1;
      noise(x, S, S, 800, r, 0.025);
      break;
    }
    case 'stripes': {
      const n = 4, s = S / n;
      for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * s, 0, s, S); }
      noise(x, S, S, 800, r, 0.025);
      break;
    }
    case 'fern': {
      x.fillStyle = a; x.fillRect(0, 0, S, S);
      x.strokeStyle = b; x.fillStyle = b; x.lineWidth = 2;
      const sprig = (cx: number, cy: number, ang: number, len: number) => {
        x.save(); x.translate(cx, cy); x.rotate(ang);
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len); x.stroke();
        for (let k = 1; k < 7; k++) {
          const y = -len * (k / 7), l = len * 0.32 * (1 - k / 9);
          for (const side of [-1, 1]) { x.beginPath(); x.ellipse((side * l) / 2, y + 3, l / 2, 3, side * -0.5, 0, Math.PI * 2); x.fill(); }
        }
        x.restore();
      };
      for (const [cx, cy, ang] of [[60, 110, -0.3], [190, 90, 0.35], [125, 230, 0.1], [250, 240, -0.2], [-5, 240, 0.2]]) sprig(cx, cy, ang, 80);
      noise(x, S, S, 600, r, 0.02);
      break;
    }
    default: {
      const unknownPattern: never = m.pattern;
      throw new Error(`Unknown material pattern: ${unknownPattern}`);
    }
  }
  matCache.set(cacheKey, c);
  return c;
}

const matTexCache = new Map<string, THREE.Texture>();
export function materialTexture(id: string): THREE.Texture {
  const key = `${id}|${styleKey()}`;
  let t = matTexCache.get(key);
  if (!t) { t = toTexture(materialCanvas(id)); matTexCache.set(key, t); }
  return t;
}

function roundRect(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, rad: number) {
  x.beginPath();
  x.moveTo(px + rad, py);
  x.arcTo(px + w, py, px + w, py + h, rad);
  x.arcTo(px + w, py + h, px, py + h, rad);
  x.arcTo(px, py + h, px, py, rad);
  x.arcTo(px, py, px + w, py, rad);
  x.closePath();
}

// ---------------------------------------------------------------- soft shadows / glows

let blob: THREE.Texture | null = null;
/** Radial falloff used for contact shadows (fake ambient occlusion) under furniture and avatars. */
export function blobTexture(): THREE.Texture {
  if (blob) return blob;
  const [c, x] = canvas(128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  blob = new THREE.CanvasTexture(c);
  return blob;
}

let edge: THREE.Texture | null = null;
/** Linear falloff for the darkening where floor meets wall. */
export function edgeTexture(): THREE.Texture {
  if (edge) return edge;
  const [c, x] = canvas(4, 64);
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 64);
  edge = new THREE.CanvasTexture(c);
  return edge;
}

let glow: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  if (glow) return glow;
  const [c, x] = canvas(128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,226,170,0.9)'); g.addColorStop(0.35, 'rgba(255,214,150,0.35)'); g.addColorStop(1, 'rgba(255,210,140,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glow = new THREE.CanvasTexture(c);
  glow.colorSpace = THREE.SRGBColorSpace;
  return glow;
}

// ---------------------------------------------------------------- outdoors

const groundCache = new Map<string, THREE.Texture>();

/** Outdoor surfaces: one recipe per kind in shared/ground.ts's GROUND table. Each canvas
 *  covers 2×2 tiles, like floors. */
export function groundTexture(kind: GroundKind): THREE.Texture {
  const vibrant = illustrative();
  const painted = gouache();
  const low = !vibrant && lowPoly();
  const key = vibrant ? `${kind}|illustrative` : low ? `${kind}|lp|${style.grain}` : kind;
  let t = groundCache.get(key);
  if (t) return t;
  const lowCanvas = low ? drawLowPolyGround(kind) : null;
  if (lowCanvas) {
    t = toTexture(lowCanvas);
    groundCache.set(key, t);
    return t;
  }
  const S = 256;
  const [c, x] = canvas(S);
  const r = rng(kind.charCodeAt(0) * 977);
  switch (kind) {
    case 'g': { // grass
      const grass = vibrant ? '#739d47' : '#a3c785';
      const patches = vibrant ? ['#a6b858aa', '#52804baa'] : ['#b2d394aa', '#93bb76aa'];
      x.fillStyle = grass; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) {
        const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 20 + r() * 40);
        g.addColorStop(0, patches[r() < 0.5 ? 0 : 1]);
        g.addColorStop(1, grass + '00');
        x.fillStyle = g; x.fillRect(0, 0, S, S);
      }
      if (painted) {
        brushStrokes(x, S, r, 'wash', 0.23, ['#3b794b', '#a6ad49', '#b9bd61']);
        brushStrokes(x, S, r, 'dab', 0.46, ['#577c39', '#9baa4e', '#afba62']);
      }
      for (let i = 0; i < (painted ? 140 : 900); i++) {
        const px = r() * S, py = r() * S, len = 3 + r() * 5;
        x.strokeStyle = r() < 0.5 ? 'rgba(70,120,50,0.28)' : 'rgba(220,240,190,0.3)';
        x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - len); x.stroke();
      }
      for (let i = 0; i < 14; i++) { // daisies
        const px = r() * S, py = r() * S;
        x.fillStyle = '#fbf7f1';
        for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(px + Math.cos(k * 1.26) * 2.4, py + Math.sin(k * 1.26) * 2.4, 1.8, 0, 7); x.fill(); }
        x.fillStyle = '#f4dc6b'; x.beginPath(); x.arc(px, py, 1.4, 0, 7); x.fill();
      }
      break;
    }
    case 'c': { // cobbles
      x.fillStyle = '#b9ad9d'; x.fillRect(0, 0, S, S);
      const n = 8, s = S / n;
      for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) {
        const ox = (j % 2) * s / 2;
        x.fillStyle = ['#ddd3c4', '#d2c6b4', '#e5ddcf', '#cbbfae'][Math.floor(r() * 4)];
        roundRect(x, i * s + ox + 2 + r() * 2, j * s + 2 + r() * 2, s - 5, s - 5, 9); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.18)';
        roundRect(x, i * s + ox + 5, j * s + 4, s - 14, 5, 3); x.fill();
      }
      noise(x, S, S, 900, r, 0.05);
      break;
    }
    case 'd': { // decking: weathered boards with gaps and nail heads, for roofs and balconies
      const n = 6, s = S / n;
      x.fillStyle = '#7a5a40'; x.fillRect(0, 0, S, S);
      const boards = vibrant ? ['#b07a4f', '#a26f47', '#bb8758', '#9c6943'] : ['#c99b72', '#bd8f66', '#d3a77e', '#b88a62'];
      for (let j = 0; j < n; j++) {
        // Each row of boards breaks at a different point, like real decking.
        const cut = r() * S;
        for (const [x0, x1] of [[0, cut], [cut, S]]) {
          x.fillStyle = boards[Math.floor(r() * boards.length)];
          x.fillRect(x0 + 1, j * s + 1.5, x1 - x0 - 2, s - 3);
          x.strokeStyle = 'rgba(90,60,40,0.25)'; x.lineWidth = 1;
          for (let k = 0; k < 3; k++) {
            const gy = j * s + 5 + r() * (s - 10);
            x.beginPath(); x.moveTo(x0 + 2, gy); x.bezierCurveTo(x0 + (x1 - x0) * 0.3, gy + 2, x0 + (x1 - x0) * 0.7, gy - 2, x1 - 2, gy); x.stroke();
          }
          x.fillStyle = 'rgba(60,45,35,0.5)';
          for (const nx of [x0 + 6, x1 - 6]) for (const ny of [j * s + 7, j * s + s - 7]) { x.beginPath(); x.arc(nx, ny, 1.4, 0, 7); x.fill(); }
        }
      }
      if (painted) brushStrokes(x, S, r, 'wash', 0.18, ['#9c6943', '#c99b72']);
      noise(x, S, S, 900, r, 0.04);
      break;
    }
    case 's': { // gravel
      x.fillStyle = '#e4d7bf'; x.fillRect(0, 0, S, S);
      chips(x, S, r, ['#d3c4a8', '#efe5d2', '#c9b99d', '#ddd0b8'], 700, 2, 5);
      noise(x, S, S, 1200, r, 0.05);
      break;
    }
    case 'b': { // planting bed: dark soil with low leaves and flowers
      x.fillStyle = vibrant ? '#73503a' : '#8f6a4e'; x.fillRect(0, 0, S, S);
      noise(x, S, S, 1600, r, 0.08);
      const leaves = vibrant ? ['#558d41', '#356d49'] : ['#86b56f', '#6e9f5f'];
      for (let i = 0; i < 70; i++) {
        x.fillStyle = leaves[r() < 0.5 ? 0 : 1];
        x.beginPath(); x.ellipse(r() * S, r() * S, 7 + r() * 8, 4 + r() * 4, r() * 3, 0, 7); x.fill();
      }
      if (painted) brushStrokes(x, S, r, 'dab', 0.65, ['#4f843b', '#3e7244', '#719a47']);
      const flowers = vibrant ? ['#d75638', '#e6b12e', '#8963c4', '#d778a3', '#f5e5b1'] : ['#ec9a86', '#f6d88a', '#c8b5e6', '#f2bcc4', '#fbf7f1'];
      for (let i = 0; i < (painted ? 15 : 40); i++) {
        x.fillStyle = flowers[Math.floor(r() * flowers.length)];
        if (painted) {
          const px = 16 + r() * (S - 42), py = 16 + r() * (S - 32);
          for (let k = 0; k < 5; k++) {
            paintStroke(x, px + (r() - 0.5) * 22, py + (r() - 0.5) * 19, 6 + r() * 8, 3 + r() * 3, (r() - 0.5) * 8);
          }
        } else {
          x.beginPath(); x.arc(r() * S, r() * S, 3 + r() * 2.5, 0, 7); x.fill();
        }
      }
      break;
    }
    case 'w': // pond
    case 'o': { // stepping stones: the same water; the stones are meshes (World.buildSteppingStones)
      x.fillStyle = vibrant ? '#398197' : '#86bfd2'; x.fillRect(0, 0, S, S);
      if (painted) brushStrokes(x, S, r, 'wash', 0.35, ['#1f5c82', '#479e9c', '#5fa8aa']);
      for (let i = 0; i < 26; i++) {
        x.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.2})`; x.lineWidth = 2;
        const px = r() * S, py = r() * S, w = 14 + r() * 26;
        for (const dx of [-S, 0, S]) { x.beginPath(); x.ellipse(px + dx, py, w, w * 0.3, 0, 0.2, Math.PI - 0.2); x.stroke(); }
      }
      break;
    }
    case 'f': { // wildflower meadow: longer, tussocky grass thick with flowers
      const grass = vibrant ? '#6f9a45' : '#9cc27e';
      x.fillStyle = grass; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 30; i++) {
        const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 16 + r() * 34);
        g.addColorStop(0, vibrant ? '#4f7f40aa' : '#86b06aaa');
        g.addColorStop(1, grass + '00');
        x.fillStyle = g; x.fillRect(0, 0, S, S);
      }
      for (let i = 0; i < (painted ? 160 : 700); i++) {
        const px = r() * S, py = r() * S, len = 5 + r() * 7;
        x.strokeStyle = r() < 0.5 ? 'rgba(60,110,45,0.3)' : 'rgba(215,235,180,0.32)';
        x.lineWidth = 1.3;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 4, py - len); x.stroke();
      }
      const flowers = vibrant ? ['#f5e5b1', '#e6b12e', '#d778a3', '#8963c4', '#d75638', '#ffffff'] : ['#fbf7f1', '#f6d88a', '#f2bcc4', '#c8b5e6', '#ec9a86', '#ffffff'];
      for (let i = 0; i < 90; i++) {
        const px = r() * S, py = r() * S, rad = 2 + r() * 2.2;
        x.fillStyle = flowers[Math.floor(r() * flowers.length)];
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; x.beginPath(); x.arc(px + Math.cos(a) * rad, py + Math.sin(a) * rad, rad * 0.7, 0, 7); x.fill(); }
        x.fillStyle = '#f2c94c'; x.beginPath(); x.arc(px, py, rad * 0.55, 0, 7); x.fill();
      }
      break;
    }
    case 'a': { // sand: pale, rippled by the wind, with a few shells
      x.fillStyle = vibrant ? '#e2c48a' : '#f0dcb4'; x.fillRect(0, 0, S, S);
      noise(x, S, S, 2600, r, 0.07);
      x.strokeStyle = vibrant ? 'rgba(170,130,70,0.22)' : 'rgba(190,160,110,0.2)'; x.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const py = r() * S, amp = 3 + r() * 4, ph = r() * 6;
        x.beginPath();
        for (let px = 0; px <= S; px += 8) { const y = py + Math.sin(px / 22 + ph) * amp; if (px) x.lineTo(px, y); else x.moveTo(px, y); }
        x.stroke();
      }
      for (let i = 0; i < 6; i++) {
        x.fillStyle = ['#fbf3e6', '#f2bcc4', '#e9d6c0'][Math.floor(r() * 3)];
        x.beginPath(); x.ellipse(r() * S, r() * S, 3 + r() * 2, 2 + r() * 1.5, r() * 3, 0, 7); x.fill();
      }
      break;
    }
    case 'p': { // flagstones: big irregular slabs with mossy joints
      x.fillStyle = vibrant ? '#7f8a6a' : '#a9b293'; x.fillRect(0, 0, S, S);
      const slabs = vibrant ? ['#b7b0a3', '#a9a294', '#c3bcae', '#9e978a'] : ['#d6d0c4', '#cbc4b6', '#e0dacf', '#c2bbad'];
      const n = 3, s = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const ox = (j % 2) * s * 0.4;
        for (const dx of [-S, 0]) {
          x.fillStyle = slabs[Math.floor(r() * slabs.length)];
          roundRect(x, i * s + ox + dx + 3 + r() * 3, j * s + 3 + r() * 3, s - 8 - r() * 4, s - 8 - r() * 4, 6); x.fill();
        }
      }
      noise(x, S, S, 1400, r, 0.06);
      break;
    }
    case 'e': { // dirt path: packed earth with ruts and pebbles
      x.fillStyle = vibrant ? '#a07650' : '#c4a07a'; x.fillRect(0, 0, S, S);
      noise(x, S, S, 2200, r, 0.08);
      x.strokeStyle = vibrant ? 'rgba(90,60,35,0.18)' : 'rgba(120,90,60,0.16)'; x.lineWidth = 5;
      for (const y0 of [S * 0.33, S * 0.66]) { x.beginPath(); x.moveTo(0, y0); x.bezierCurveTo(S * 0.3, y0 + 6, S * 0.7, y0 - 6, S, y0); x.stroke(); }
      chips(x, S, r, vibrant ? ['#8a6544', '#b8946a', '#7a5a3e'] : ['#ad8a64', '#d6b892', '#9c7b58'], 160, 1.5, 3.5);
      break;
    }
    case 't': { // vegetable patch: dark soil in rows, with leafy crops along each row
      x.fillStyle = vibrant ? '#5f402c' : '#7d5a40'; x.fillRect(0, 0, S, S);
      noise(x, S, S, 1600, r, 0.08);
      const rows = 4, s = S / rows;
      const leaves = vibrant ? ['#4f8a3c', '#6aa04a', '#3f7a44'] : ['#7fb366', '#9cc77f', '#6aa35f'];
      for (let j = 0; j < rows; j++) {
        x.fillStyle = 'rgba(40,25,15,0.25)'; x.fillRect(0, j * s + s * 0.78, S, s * 0.16);
        for (let px = 10; px < S; px += 22) {
          const cy = j * s + s * 0.45, col = leaves[Math.floor(r() * leaves.length)];
          for (let k = 0; k < 5; k++) {
            x.fillStyle = col;
            x.beginPath(); x.ellipse(px + (r() - 0.5) * 8, cy + (r() - 0.5) * 6, 5 + r() * 3, 3 + r() * 2, r() * 3, 0, 7); x.fill();
          }
          if (r() < 0.25) { x.fillStyle = r() < 0.5 ? '#dd7766' : '#f0a24a'; x.beginPath(); x.arc(px, cy + 4, 2.5, 0, 7); x.fill(); }
        }
      }
      break;
    }
    default: {
      // Every kind in shared/ground.ts needs a recipe here; this line stops the build if one is missing.
      const missing: never = kind;
      throw new Error(`No ground texture for '${missing}'`);
    }
  }
  t = toTexture(c);
  groundCache.set(key, t);
  return t;
}

const facadeCache = new Map<boolean, THREE.Texture>();
/** The building's outer brick, for the Court's walls (1×1 world units per canvas). */
export function facadeTexture(): THREE.Texture {
  const vibrant = illustrative();
  const painted = gouache();
  const cached = facadeCache.get(vibrant);
  if (cached) return cached;
  const S = 256;
  const [c, x] = canvas(S);
  const r = rng(4242);
  x.fillStyle = vibrant ? '#bca382' : '#f0dfca'; x.fillRect(0, 0, S, S);
  const bricks = vibrant ? ['#a8533b', '#b86446', '#c4714c', '#994a3a'] : ['#e3a98a', '#dc9c7d', '#e8b496', '#d8977a'];
  const rows = 8, h = S / rows, w = S / 4;
  for (let j = 0; j < rows; j++) for (let i = -1; i < 5; i++) {
    const brick = bricks[Math.floor(r() * bricks.length)];
    const bx = i * w + (j % 2) * w / 2 + 2, by = j * h + 2;
    x.fillStyle = brick;
    roundRect(x, bx, by, w - 4, h - 4, 3); x.fill();
    if (painted) {
      x.fillStyle = shade(brick, 0.055);
      paintStroke(x, bx + 5 + r() * 8, by + 5 + r() * 8, 25 + r() * 19, 5 + r() * 4, (r() - 0.5) * 5);
      x.fillStyle = shade(brick, -0.045);
      paintStroke(x, bx + 9 + r() * 15, by + 18, 16 + r() * 18, 3 + r() * 3, (r() - 0.5) * 4);
    }
  }
  noise(x, S, S, painted ? 450 : 1400, r, 0.04);
  const facade = toTexture(c);
  facadeCache.set(vibrant, facade);
  return facade;
}

/** Soft blobs, tileable, white on black: used as an alpha map for drifting cloud shade. */
export function cloudTexture(): THREE.Texture {
  const S = 256;
  const [c, x] = canvas(S);
  const r = rng(99);
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const px = r() * S, py = r() * S, rad = 25 + r() * 55;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(px + dx - rad, py + dy - rad, rad * 2, rad * 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let puddle: THREE.Texture | null = null;
/** An irregular soft-edged puddle, white on black, for an alpha map. */
export function puddleTexture(): THREE.Texture {
  if (puddle) return puddle;
  const [c, x] = canvas(128);
  const r = rng(7);
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
  x.filter = 'blur(4px)';
  x.fillStyle = '#fff';
  for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(40 + r() * 48, 44 + r() * 40, 16 + r() * 14, 10 + r() * 10, r() * 3, 0, 7); x.fill(); }
  puddle = new THREE.CanvasTexture(c);
  return puddle;
}

let dot: THREE.Texture | null = null;
/** A soft round dot for snowflakes. */
export function dotTexture(): THREE.Texture {
  if (dot) return dot;
  const [c, x] = canvas(32);
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  dot = new THREE.CanvasTexture(c);
  return dot;
}
