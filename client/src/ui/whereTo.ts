// "Where to?": what a house's front door and a corridor's lift open (docs/plan-homes.md §4).
// Around here lists the shared spaces of the place you're in; further afield opens the map.

import { PUBLIC_BLURB, PUBLIC_PLACE, SHAPES } from '../../../shared/rooms';
import { SETTLEMENT } from '../../../shared/settlements';
import { STARTER_PLACE } from '../../../shared/backdrops';
import { commonRoomIdFor } from '../../../shared/commonRoom';
import { VILLAGE_INTERIOR_IDS } from '../../../shared/villageInteriors';
import { corridorIdFor } from '../../../shared/corridor';
import { floorOf, floorsIn, hasFlats } from '../../../shared/backdrops';
import { app } from '../app';
import { sfx } from '../audio';
import { state } from '../state';
import { btn, h, modal } from './dom';

/** The place this room is in: a home's (or its balcony's or corridor's) address, else where you live. */
export function placeHere(): string {
  return state.room?.address?.place ?? PUBLIC_PLACE[state.room?.id ?? ''] ?? state.profile?.settlement ?? STARTER_PLACE;
}

/** The place's Common Room, which every building there shares, then its other public rooms. */
export function placesAround(place: string): { id: string; name: string; blurb: string }[] {
  // The starter flats are in Pebble Court's own block, in Port Schelling.
  const here = place === STARTER_PLACE ? 'marrowgate' : place;
  const common = SETTLEMENT[here] ? [{ id: commonRoomIdFor(here), name: 'Common Room', blurb: 'Sofas, a kettle on, and the neighbours' }] : [];
  return [...common, ...Object.entries(PUBLIC_PLACE).filter(([id, p]) => p === here && !VILLAGE_INTERIOR_IDS.has(id))
    .map(([id]) => ({ id, name: SHAPES[id]?.name ?? id, blurb: PUBLIC_BLURB[id] ?? '' }))];
}

/** Open the panel. `from` sets its title: the lift, or the front door. */
export function openWhereTo(from: 'lift' | 'out', onMap: () => void, onClose?: () => void) {
  const place = placeHere();
  const settlement = SETTLEMENT[place === STARTER_PLACE ? 'marrowgate' : place];
  const go = async (id: string) => { sfx.click(); m.close(); await app.goTo(id); };
  const around = placesAround(place).filter((p) => p.id !== state.room?.id);
  // In a lift, or at the door of a block's yard or roof, the building's other floors first,
  // each with its corridor.
  const addr = state.room?.address;
  const at = addr && (from === 'lift' || (state.room?.kind === 'public' && addr.floor !== undefined && hasFlats(addr.place))) ? addr : undefined;
  const home = state.profile && state.profile.apartmentId;
  const floors = at ? floorsIn(at.place).filter((f) => f !== floorOf(at)) : [];
  const body = h('div', { class: 'stack where-to' },
    floors.length ? h('h3', null, 'This building') : null,
    ...floors.map((f) => h('button', { class: 'where-to-row', type: 'button', onclick: () => go(corridorIdFor({ place: at!.place, building: at!.building, floor: f })) },
      h('b', null, `Floor ${f}`), f === 1 ? h('small', { class: 'muted-text' }, 'Just up from the street') : f === Math.max(...floorsIn(at!.place)) ? h('small', { class: 'muted-text' }, 'The top floor, under the roof') : null)),
    around.length ? h('h3', null, settlement ? `Around ${settlement.name}` : 'Around here') : null,
    ...around.map((p) => h('button', { class: 'where-to-row', type: 'button', onclick: () => go(p.id) },
      h('b', null, p.name), h('small', { class: 'muted-text' }, p.blurb))),
    h('h3', null, 'Further afield'),
    btn('Open the map', () => { m.close(); onMap(); }, 'ghost'));
  const m = modal(from === 'lift' ? 'Lift: where to?' : 'Where to?', body, { onClose });
}
