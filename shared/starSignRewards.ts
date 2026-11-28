import { STAR_SIGN } from './personas/star-sign';
import { C } from './furniture/parts';
import type { Part } from './types';

export const STAR_SIGN_PALETTES = {
  aries: { main: '#ac553a', trim: '#f5dfba', base: '#844637' },
  taurus: { main: '#60794c', trim: '#f7dfa0', base: '#465d3e' },
  gemini: { main: '#db786c', trim: '#ae98d9', base: '#986e9d' },
  cancer: { main: '#b35562', trim: '#f6ddd9', base: '#e4bbc0' },
  leo: { main: '#db882d', trim: '#ffd479', base: '#ac592c' },
  virgo: { main: '#ad884d', trim: '#f3d38e', base: '#bb9f7b' },
  libra: { main: '#774e80', trim: '#f2dec4', base: '#623d6b' },
  scorpio: { main: '#303653', trim: '#a98ad2', base: '#444966' },
  sagittarius: { main: '#89553c', trim: '#edb46d', base: '#64423c' },
  capricorn: { main: '#55667c', trim: '#dfebef', base: '#42536b' },
  aquarius: { main: '#417fa3', trim: '#a5dedb', base: '#326486' },
  pisces: { main: '#468f83', trim: '#a9ddd0', base: '#356c69' },
} as const;

export type StarSign = keyof typeof STAR_SIGN_PALETTES;

export function starSignLabel(sign: StarSign) {
  return `Get ${sign[0].toUpperCase() + sign.slice(1)} in ${STAR_SIGN.title}`;
}

/** A tapered curve drawn as overlapping sections. Points are centres in model space. */
export function curvedTrim(points: Part['at'][], start: number, end: number, colour: string, role: Part['role']): Part[] {
  return points.slice(1).map(([x, y, z], i) => {
    const [px, py, pz] = points[i];
    const dx = x - px, dy = y - py, dz = z - pz;
    const span = Math.hypot(dx, dy, dz);
    const width = start + (end - start) * i / (points.length - 1);
    const nextWidth = start + (end - start) * (i + 1) / (points.length - 1);
    const length = span + nextWidth * .32;
    return C([width, length, width], [(x + px) / 2, (y + py - length) / 2, (z + pz) / 2], colour, {
      role, taper: nextWidth / width,
      rot: [Math.acos(dy / span) * 180 / Math.PI, Math.atan2(dx, dz) * 180 / Math.PI, 0],
    });
  });
}
