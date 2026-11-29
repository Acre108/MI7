export const KUDOS_ALLOWANCE = 5;
export const BRASS_COST = 5;
export const WEEK = 7 * 24 * 60 * 60 * 1000;
const FIRST_MONDAY = 4 * 24 * 60 * 60 * 1000;

export function kudosWeek(now: number) {
  return Math.floor((now - FIRST_MONDAY) / WEEK) * WEEK + FIRST_MONDAY;
}

export type Provider = 'twitter' | 'substack';
export type ArtKind = 'picture' | 'pattern';
export const ART_SIZE = { picture: 32, pattern: 16 } as const;
export const ART_LIMIT = 12;
export const ART_PALETTE = [
  ['White', '#fff9ed'], ['Black', '#24232a'], ['Grey', '#777785'], ['Brown', '#845142'],
  ['Red', '#c94a52'], ['Coral', '#ed8576'], ['Orange', '#e99843'], ['Yellow', '#f4cd62'],
  ['Olive', '#858740'], ['Green', '#489466'], ['Mint', '#92cf9f'], ['Teal', '#3f8996'],
  ['Blue', '#4971b3'], ['Sky', '#88b8e0'], ['Purple', '#8061a4'], ['Pink', '#de9ec0'],
] as const;
export const ART_DISPLAY = { picture: 'pixel-frame', pattern: 'pixel-rug' } as const;

export interface PixelArt {
  id: string;
  revision: string;
  version: 1;
  kind: ArtKind;
  title: string;
  pixels: string;
}
export type ArtRevision = Pick<PixelArt, 'id' | 'revision'>;

export interface WorkLink {
  id: Provider;
  revision: string;
  caption: string;
  url: string;
}

export type WorkCard = WorkLink | { id: 'art'; revision: string; art: PixelArt };
export type CardId = WorkCard['id'];
/** A player's own Kudos left to give this week, and when the allowance comes back. */
export interface KudosAllowance { remaining: number; resetAt: number }
export interface WorkStand {
  cards: WorkCard[];
  owner: boolean;
  moderator: boolean;
  ownerName: string;
  brass: boolean;
  remaining: number;
  resetAt: number;
  given: boolean;
  earned?: number;
  received?: number;
}

export function validPixels(kind: ArtKind, pixels: unknown): pixels is string {
  return typeof kind === 'string' && Object.hasOwn(ART_SIZE, kind) && typeof pixels === 'string'
    && pixels.length === ART_SIZE[kind] ** 2 && !/[^0-9a-f]/.test(pixels);
}

const reserved = new Set(['home', 'explore', 'search', 'settings', 'messages', 'notifications',
  'compose', 'intent', 'share', 'login', 'signup', 'tos', 'privacy', 'i', 'account', 'about', 'help']);

export function workUrl(provider: Provider, input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 220) return null;
  const raw = input.trim();
  if (provider === 'twitter') {
    const handle = /^(?:https:\/\/(?:twitter\.com|x\.com)\/|@)?([a-z0-9_]{1,15})\/?$/i.exec(raw)?.[1]?.toLowerCase();
    return handle && !reserved.has(handle) ? `https://x.com/${handle}` : null;
  }
  if (provider === 'substack') {
    const slug = /^https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.substack\.com\/?$/i.exec(raw)?.[1]?.toLowerCase();
    return slug && !['www', 'support', 'on', 'open'].includes(slug) ? `https://${slug}.substack.com/` : null;
  }
  return null;
}
