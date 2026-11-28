import type { AvatarLook, BodyKind, BottomStyle, HairStyle, TopStyle } from './types';
import { BOTTOMS, canWear, FOOTWEAR, GARMENTS, HATS, NECKWEAR, OUTFITS, TOPS, UMBRELLAS } from './clothing';

export const SKIN_TONES = ['#ffe0c7', '#f6c9a5', '#e8b08a', '#cf9168', '#a96e4c', '#7f5038'];
export const BODY_KINDS: BodyKind[] = ['human', 'alien', 'robot'];
/** Each body's own skin colours: human skin tones, alien pastels, robot plating. */
export const BODY_SKINS: Record<BodyKind, string[]> = {
  human: SKIN_TONES,
  alien: ['#b8e6a6', '#9fd9c8', '#c6b5ec', '#a9c8f0', '#f2b8d2', '#e6e08f'],
  robot: ['#c9ced6', '#e8e4dc', '#d8b46a', '#c98a63', '#8fb3c9', '#6f747c'],
  // Snowmen only (shared/snowman.ts); not in BODY_KINDS, so no player look can use it.
  snowman: ['#f3f6fa'],
};
/** Robots and snowmen have no hair: the hair row is hidden and the renderer skips it. */
export const hasHair = (body: BodyKind = 'human') => body !== 'robot' && body !== 'snowman';
export const bodyOf = (look: Pick<AvatarLook, 'body'>): BodyKind => look.body ?? 'human';
export const HAIR_COLOURS = ['#3b2f2f', '#6b4a35', '#a8693d', '#e0b46c', '#f1dcae', '#c45f4a', '#8f7fb8', '#7fb8a6', '#e9a3b6', '#d9d4cc'];
export const CLOTH_COLOURS = ['#ec9a86', '#f6d88a', '#a8c79e', '#a9d0ea', '#c8b5e6', '#f2bcc4', '#fbf7f1', '#6884a3', '#d98b67', '#86bccb', '#9db67c', '#625a5e'];
export const HAIR_STYLES: HairStyle[] = ['crop', 'bob', 'bun', 'curly', 'tuft', 'none'];
export const TOP_STYLES: TopStyle[] = TOPS.filter(g => canWear(g, [])).map(g => g.id);
export const BOTTOM_STYLES: BottomStyle[] = BOTTOMS.filter(g => canWear(g, [])).map(g => g.id);

export const STYLE_LABELS: Record<string, string> = {
  crop: 'Crop', bob: 'Bob', bun: 'Bun', curly: 'Curls', tuft: 'Tuft', none: 'Bald',
  human: 'Human', alien: 'Alien', robot: 'Robot',
};

export function randomLook(seed = Math.random()): AvatarLook {
  let s = Math.floor(seed * 233280);
  const pick = <T>(arr: T[]) => arr[(s = (s * 9301 + 49297) % 233280) % arr.length];
  return {
    skin: pick(SKIN_TONES),
    hair: pick(HAIR_STYLES.filter((h) => h !== 'none')),
    hairColor: pick(HAIR_COLOURS),
    top: pick(TOP_STYLES),
    topColor: pick(CLOTH_COLOURS),
    bottom: pick(BOTTOM_STYLES),
    bottomColor: pick(CLOTH_COLOURS),
  };
}

export function validLook(l: unknown): l is AvatarLook {
  const a = l as AvatarLook;
  return !!a && (a.body === undefined || BODY_KINDS.includes(a.body)) && BODY_SKINS[bodyOf(a)]?.includes(a.skin) && HAIR_STYLES.includes(a.hair) && HAIR_COLOURS.includes(a.hairColor)
    && TOPS.some(g => g.id === a.top) && CLOTH_COLOURS.includes(a.topColor)
    && BOTTOMS.some(g => g.id === a.bottom) && CLOTH_COLOURS.includes(a.bottomColor)
    && (a.neck === undefined || NECKWEAR.some(g => g.id === a.neck))
    && (a.hat === undefined || HATS.some(g => g.id === a.hat))
    && (a.feet === undefined || FOOTWEAR.some(g => g.id === a.feet))
    && (a.outfit === undefined || OUTFITS.some(g => g.id === a.outfit))
    && (a.topReversed === undefined || (typeof a.topReversed === 'boolean' && TOPS.some(g => g.id === a.top && 'reverseColor' in g)))
    && (a.umbrella === undefined || a.umbrella === 'none' || UMBRELLAS.some(g => g.id === a.umbrella));
}

/** Called after shape validation, so each equipped ID already belongs to its slot. */
export function ownsLook(look: AvatarLook, wardrobe: readonly string[]) {
  return GARMENTS.every(g => look[g.slot] !== g.id || canWear(g, wardrobe));
}
