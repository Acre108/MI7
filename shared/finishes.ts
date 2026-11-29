import type { AvatarLook, FurnitureDef, PartRole, PartTexture } from './types';
import { GARMENT_FINISH_SLOTS } from './clothing';

/** Number of colours read by each surface recipe. Terrazzo accepts additional chip colours. */
export const MATERIAL_PALETTE_SIZE = {
  planks: 3, tile: 3, hex: 3, terrazzo: 2, checker: 2, plaster: 2,
  logs: 3, tartan: 3, stripes: 2, fern: 2,
} as const;

export interface FinishDef {
  id: string;
  name: string;
  roles: PartRole[];
  pattern: PartTexture;
  colors: [string, string];
  sheen: 'matte' | 'soft' | 'gloss';
  metalness?: number;
  glassOpacity?: number;
  source: { quizId: string; outcome: string };
}

function personaFinish(quizId: string, outcome: string, id: string, name: string, roles: PartRole[],
  pattern: PartTexture, colors: FinishDef['colors'], sheen: FinishDef['sheen'],
  properties: Pick<FinishDef, 'metalness' | 'glassOpacity'> = {}): FinishDef {
  return { id, name, roles, pattern, colors, sheen, source: { quizId, outcome }, ...properties };
}

export const FINISH_LIST: FinishDef[] = [{
  id: 'dip-dye', name: 'Dip-Dye', roles: ['fabric', 'hard'], pattern: 'dip-dye',
  colors: ['#fff1d6', '#518d96'], sheen: 'soft',
  source: { quizId: 'conflict', outcome: 'compromise' },
}, {
  id: 'tool-chest-enamel', name: 'Tool-Chest Enamel', roles: ['hard', 'metal'], pattern: 'enamel-bands',
  colors: ['#c6443e', '#ffedca'], sheen: 'gloss',
  source: { quizId: 'work-compass', outcome: 'R' },
}, {
  id: 'telescope-brass', name: 'Telescope Brass', roles: ['metal'], pattern: 'brushed-rings',
  colors: ['#d2aa58', '#755338'], sheen: 'gloss', metalness: .32,
  source: { quizId: 'work-compass', outcome: 'I' },
}, {
  id: 'painters-canvas', name: 'Painter’s Canvas', roles: ['fabric'], pattern: 'paint-strokes',
  colors: ['#f1e4cc', '#d97865'], sheen: 'matte',
  source: { quizId: 'work-compass', outcome: 'A' },
}, {
  id: 'chalkboard-slate', name: 'Chalkboard Slate', roles: ['wood', 'hard'], pattern: 'chalk-border',
  colors: ['#386052', '#c6d9bf'], sheen: 'matte',
  source: { quizId: 'work-compass', outcome: 'S' },
}, {
  id: 'market-awning', name: 'Market Awning', roles: ['fabric'], pattern: 'stripe',
  colors: ['#bc4359', '#f6d790'], sheen: 'soft',
  source: { quizId: 'work-compass', outcome: 'E' },
}, {
  id: 'rolltop-walnut', name: 'Rolltop Walnut', roles: ['wood'], pattern: 'slat-grain',
  colors: ['#80583f', '#4d3228'], sheen: 'soft',
  source: { quizId: 'work-compass', outcome: 'C' },
},
  personaFinish('big-five', 'O', 'shell-inlay', 'Shell Inlay', ['wood', 'hard'], 'shell-inlay', ['#d8bc9b', '#fbebda'], 'soft'),
  personaFinish('big-five', 'C', 'polished-walnut', 'Polished Walnut', ['wood'], 'wood', ['#56352c', '#7a5141'], 'gloss'),
  personaFinish('big-five', 'E', 'confetti-terrazzo', 'Confetti Terrazzo', ['hard'], 'terrazzo', ['#f3e3cb', '#e197ab'], 'soft'),
  personaFinish('big-five', 'A', 'brushed-cotton', 'Brushed Cotton', ['fabric'], 'fabric', ['#d79ea7', '#efc6c2'], 'matte'),
  personaFinish('big-five', 'N', 'rain-on-glass-glaze', 'Rain-on-Glass Glaze', ['glass', 'hard'], 'rain-drops',
    ['#b8cad4', '#e8fcff'], 'gloss', { glassOpacity: .65 }),
  personaFinish('conflict', 'compete', 'bold-bandstripe', 'Bold Bandstripe', ['fabric'], 'band', ['#c95349', '#ffead1'], 'soft'),
  personaFinish('conflict', 'collaborate', 'woven-rattan', 'Woven Rattan', ['wood', 'fabric'], 'weave', ['#b98954', '#e6c08b'], 'matte'),
  personaFinish('conflict', 'avoid', 'cloud-fleece', 'Cloud Fleece', ['fabric'], 'fleece', ['#eddfc8', '#fff8e7'], 'matte'),
  personaFinish('conflict', 'accommodate', 'olive-branch-print', 'Olive Branch Print', ['fabric'], 'paper', ['#f2e7d0', '#76946f'], 'matte'),
  personaFinish('element', 'earth', 'raku-glaze', 'Raku Glaze', ['hard'], 'crackle', ['#aa7056', '#573e3d'], 'gloss'),
  personaFinish('element', 'water', 'ripple-glass', 'Ripple Glass', ['glass'], 'ripples',
    ['#68a5ba', '#b8eae1'], 'gloss', { glassOpacity: .48 }),
  personaFinish('element', 'air', 'feather-voile', 'Feather Voile', ['fabric'], 'feather', ['#e5e5e3', '#9da9c0'], 'soft'),
  personaFinish('element', 'fire', 'ember-lacquer', 'Ember Lacquer', ['wood', 'metal'], 'ember-gloss', ['#8f342f', '#cf6243'], 'gloss'),
  personaFinish('four-styles', 'D', 'brushed-steel', 'Brushed Steel', ['metal'], 'brushed-lines',
    ['#a9b5c4', '#667588'], 'soft', { metalness: .4 }),
  personaFinish('four-styles', 'I', 'sunburst-print', 'Sunburst Print', ['fabric'], 'sunburst', ['#df816b', '#fbe09c'], 'matte'),
  personaFinish('four-styles', 'S', 'oak-heartwood', 'Oak Heartwood', ['wood'], 'oak-grain', ['#ba8960', '#885c42'], 'soft'),
  personaFinish('four-styles', 'C', 'graph-paper', 'Graph Paper', ['fabric', 'hard'], 'blueprint-grid', ['#f5ecdc', '#8aa8c6'], 'matte'),
  personaFinish('market-day', 'host', 'cherry-picnic-check', 'Cherry Picnic Check', ['fabric'], 'gingham', ['#f7e4d6', '#b63855'], 'matte'),
  personaFinish('market-day', 'maker', 'stallboard-pine', 'Stallboard Pine', ['wood'], 'stallboard', ['#dfbc88', '#947355'], 'soft'),
  personaFinish('market-day', 'scout', 'lane-map-print', 'Lane Map Print', ['fabric', 'hard'], 'street-map', ['#f0e5d1', '#8ab4ca'], 'matte'),
  personaFinish('kegan', 'instrumental', 'ledger-ruling', 'Ledger Ruling', ['fabric', 'hard'], 'blueprint-grid', ['#f4ead2', '#b5534a'], 'matte'),
  personaFinish('kegan', 'socialized', 'club-colours', 'Club Colours', ['fabric'], 'stripe', ['#2f4a6d', '#e8c25f'], 'soft'),
  personaFinish('kegan', 'self-authoring', 'marbled-endpaper', 'Marbled Endpaper', ['fabric', 'hard'], 'marbled', ['#e9dcc0', '#3e5f78'], 'matte'),
  personaFinish('kegan', 'self-transforming', 'crosscurrent-weave', 'Crosscurrent Weave', ['fabric', 'wood'], 'weave', ['#4f8f8a', '#d9a55a'], 'matte'),
];
export const FINISHES = new Map(FINISH_LIST.map(f => [f.id, f]));

export function fitsFurniture(finish: FinishDef, def: FurnitureDef) {
  return def.parts.some(p => p.role && finish.roles.includes(p.role));
}

export function validGarmentFinishes(look: AvatarLook, owned: readonly string[]) {
  return GARMENT_FINISH_SLOTS.every(slot => {
    const id = look[`${slot}Finish`];
    return id === undefined || (!!look[slot] && owned.includes(id) && FINISHES.get(id)?.roles.includes('fabric'));
  });
}
