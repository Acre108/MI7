import type { Part, ThemeId } from '../types';

export const PAL = {
  honey: '#dca46a', oak: '#c68a55', walnut: '#9b6a45', pine: '#e8c48f', drift: '#d3c6b0', bark: '#8a6248',
  cream: '#f7ecd9', linen: '#efe2cc', white: '#fbf7f1', butter: '#f6d88a', peach: '#f5b896', coral: '#ec9a86',
  blush: '#f2bcc4', rose: '#e59aa6', sage: '#a8c79e', mint: '#b4e0cd', leaf: '#86b56f', fern: '#6e9f5f',
  moss: '#9db67c', sky: '#a9d0ea', powder: '#c8dbf3', sea: '#86bccb', navy: '#6884a3', lilac: '#c8b5e6',
  plum: '#a58fc0', terracotta: '#d98b67', clay: '#c47a5a', sand: '#ecd5aa', stone: '#ddd5c9',
  charcoal: '#625a5e', iron: '#756d6f', brass: '#d8b36a', glow: '#ffe2a8', tomato: '#dd7766', lemon: '#f4dc6b',
  daylight: '#d6ecf7',
} as const;

// ---------------------------------------------------------------- part helpers
type O = Partial<Part>;
export const B = (size: Part['size'], at: Part['at'], c: string, o: O = {}): Part => ({ s: 'box', size, at, c, r: 0.06, ...o });
export const C = (size: Part['size'], at: Part['at'], c: string, o: O = {}): Part => ({ s: 'cyl', size, at, c, r: 0.03, ...o });
export const S = (size: Part['size'], at: Part['at'], c: string, o: O = {}): Part => ({ s: 'sphere', size, at, c, ...o });
export const K = (size: Part['size'], at: Part['at'], c: string, o: O = {}): Part => ({ s: 'cone', size, at, c, ...o });
export const T = (size: Part['size'], at: Part['at'], c: string, o: O = {}): Part => ({ s: 'torus', size, at, c, ...o });

export const rad = (d: number) => (d * Math.PI) / 180;

/** Leaves fanning out from a point: ellipsoids tilted up and yawed round. */
export function fronds(n: number, y: number, reach: number, size: Part['size'], c: string, tilt = -32, yaw0 = 0): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < n; i++) {
    const yaw = yaw0 + (360 / n) * i;
    out.push(S(size, [Math.sin(rad(yaw)) * reach, y, Math.cos(rad(yaw)) * reach], c, { rot: [tilt, yaw, 0], t: 'leaf', role: 'natural' }));
  }
  return out;
}

/** A row of books from x0 to x1 on a shelf at height y. Deterministic. */
export function books(y: number, x0: number, x1: number, z: number, seed: number): Part[] {
  const colours = [PAL.coral, PAL.sage, PAL.butter, PAL.powder, PAL.lilac, PAL.terracotta, PAL.mint, PAL.rose];
  const out: Part[] = [];
  let x = x0;
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  while (x < x1 - 0.1) {
    const w = 0.08 + rnd() * 0.06;
    const h = 0.32 + rnd() * 0.12;
    if (rnd() < 0.12) { x += 0.12; continue; }
    out.push(B([w, h, 0.5], [x + w / 2, y, z], colours[Math.floor(rnd() * colours.length)], { r: 0.015 }));
    x += w + 0.01;
  }
  return out;
}

// ---------------------------------------------------------------- furniture
export const quiz = (id: string, label: string) => ({ type: 'quiz' as const, id, label });
export const game = (id: string, label: string) => ({ type: 'minigame' as const, id, label });
export const setBonus = (id: ThemeId, label: string) => ({ type: 'set' as const, id, label });
