// Tokens, inventory and set bonuses. All grants happen here, on the server.

import { FURNITURE, inSeason, MATERIALS, nextSeasonLabel, THEMES } from '../shared/catalogue';
import type { Season } from '../shared/weather';
import { PETS } from '../shared/pets';
import { FINISH_LIST } from '../shared/finishes';
import { canWear, GARMENTS, shopSource } from '../shared/clothing';
import type { Reward, UserProfile } from '../shared/types';
import type { UserData, UserRow } from './store';

export function toProfile(row: UserRow): UserProfile {
  const d = row.data;
  return {
    id: row.id, username: row.username, avatar: d.avatar, tokens: d.tokens, inventory: d.inventory,
    materials: d.materials, collection: d.collection, bonuses: d.bonuses, apartmentId: d.apartmentId, isNew: d.isNew,
    traits: d.traits ?? {}, traitsTakenAt: d.personaTakenAt ?? {}, playSeen: d.playSeen ?? {}, traitsPublic: d.traitsPublic ?? true, wardrobe: d.wardrobe ?? [], finishes: d.finishes ?? [],
    settlement: d.settlement ?? null,
  };
}

export function addItem(d: UserData, id: string, n = 1) {
  d.inventory[id] = (d.inventory[id] ?? 0) + n;
  if (!d.collection.includes(id)) d.collection.push(id);
}

/** A piece comes back to its owner, from a room it can't stay in: into the inventory, or,
 *  if it's no longer sold (`boughtBack`), as pebbles. Returns the pebbles paid. */
export function giveBack(d: UserData, id: string): number {
  const refund = FURNITURE[id]?.boughtBack;
  if (refund === undefined) { addItem(d, id); return 0; }
  d.tokens += refund;
  return refund;
}

/** Buy back every piece in the inventory that's no longer sold (windows, since they became
 *  part of the building). Returns the pebbles paid, 0 if there were none. */
export function buyBack(d: UserData): number {
  let paid = 0;
  for (const [id, n] of Object.entries(d.inventory)) {
    const refund = FURNITURE[id]?.boughtBack;
    if (refund === undefined) continue;
    paid += refund * n;
    delete d.inventory[id];
  }
  d.tokens += paid;
  // A set that only lacked a piece that's gone completes now.
  if (paid) checkSets(d);
  return paid;
}

export function takeItem(d: UserData, id: string): boolean {
  if (!d.inventory[id]) return false;
  d.inventory[id] -= 1;
  if (d.inventory[id] <= 0) delete d.inventory[id];
  return true;
}

/** Grant any set bonuses the player has just earned. Returns the bonus item ids. */
export function checkSets(d: UserData): string[] {
  const out: string[] = [];
  for (const t of THEMES) {
    if (d.bonuses.includes(t.id)) continue;
    if (t.items.every((id) => d.collection.includes(id))) {
      d.bonuses.push(t.id);
      addItem(d, t.bonus);
      out.push(t.bonus);
    }
  }
  return out;
}

/**
 * Repeating the same activity pays less for a while: the first three rewards in
 * any 30 minutes pay in full, the next three pay half, then a quarter.
 */
export function diminishing(d: UserData, key: string, now = Date.now()): number {
  const WINDOW = 30 * 60 * 1000;
  const log = (d.activity[key] ?? []).filter((t) => now - t < WINDOW);
  const mult = log.length < 3 ? 1 : log.length < 6 ? 0.5 : 0.25;
  log.push(now);
  d.activity[key] = log;
  return mult;
}

export function grant(d: UserData, r: { tokens: number; items?: string[]; materials?: string[]; garments?: string[]; finishes?: string[]; label: string; multiplier?: number }): Reward {
  const tokens = Math.max(0, Math.round(r.tokens));
  d.tokens += tokens;
  const items = (r.items ?? []).filter((id) => FURNITURE[id]);
  for (const id of items) addItem(d, id);
  const materials = (r.materials ?? []).filter((id) => MATERIALS[id] && !d.materials.includes(id));
  d.materials.push(...materials);
  const garments = GARMENTS.filter(g => r.garments?.includes(g.id) && !d.wardrobe?.includes(g.id)).map(g => g.id);
  if (garments.length) (d.wardrobe ??= []).push(...garments);
  const finishes = FINISH_LIST.filter(f => r.finishes?.includes(f.id) && !d.finishes?.includes(f.id)).map(f => f.id);
  if (finishes.length) (d.finishes ??= []).push(...finishes);
  const bonusItems = checkSets(d);
  return { tokens, items, materials, garments, finishes, bonusItems, label: r.label, multiplier: r.multiplier ?? 1 };
}

/** `season` is the block's current season: seasonal pieces only sell in theirs. */
export function buy(d: UserData, id: string, kind: 'item' | 'material' | 'pet' | 'garment', season: Season): string | null {
  if (kind === 'garment') {
    const g = GARMENTS.find(x => x.id === id);
    if (!g) return 'Unknown garment';
    if (canWear(g, d.wardrobe ?? [])) return 'You already own that';
    const sale = shopSource(g);
    if (!sale) return `Not for sale: ${(g.availability as { label: string }).label.toLowerCase()}`;
    if (!sale.seasons.includes(season)) return `Not in season: ${sale.label.toLowerCase()}`;
    if (d.tokens < sale.shop) return 'Not enough pebbles';
    d.tokens -= sale.shop;
    (d.wardrobe ??= []).push(g.id);
    return null;
  }
  if (kind === 'pet') {
    const pet = PETS.get(id);
    if (!pet) return 'Unknown pet';
    if (d.tokens < pet.price) return 'Not enough pebbles';
    d.tokens -= pet.price;
    addItem(d, id);
    return null;
  }
  if (kind === 'item') {
    const def = FURNITURE[id];
    if (!def) return 'Unknown item';
    if (def.price === null) return def.source ? `Not for sale: ${def.source.label.toLowerCase()}` : 'Not for sale';
    if (!inSeason(def, season)) return `Not in season: ${nextSeasonLabel(def, season).toLowerCase()}`;
    if (d.tokens < def.price) return 'Not enough pebbles';
    d.tokens -= def.price;
    addItem(d, id);
    return null;
  }
  const m = MATERIALS[id];
  if (!m) return 'Unknown material';
  if (d.materials.includes(id)) return 'You already own that';
  if (m.price === null) return m.source ? `Not for sale: ${m.source.label.toLowerCase()}` : 'Not for sale';
  if (d.tokens < m.price) return 'Not enough pebbles';
  d.tokens -= m.price;
  d.materials.push(id);
  return null;
}
