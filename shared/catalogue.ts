import type { FurnitureDef, FurnitureSectionId, MaterialDef, ThemeDef, ThemeId } from './types';
import type { Season } from './weather';
import { keepsakeFurniture } from './furniture/keepsakes';
import { werewolfInteractionFurniture } from './furniture/werewolfKeepsakes';
import { windowFurniture } from './furniture/windows';
import { cabinFurniture, cabinMaterials } from './furniture/cabin';
import { seasideFurniture, seasideMaterials } from './furniture/seaside';
import { gardenFurniture, gardenMaterials } from './furniture/garden';
import { studioFurniture, studioMaterials } from './furniture/studio';
import { courtFurniture } from './furniture/court';
import { villageFurniture } from './furniture/village';
import { weatherFurniture } from './furniture/weather';
import { rooftopFurniture } from './furniture/rooftop';
import { treeFurniture } from './furniture/trees';
import { essentialsFurniture } from './furniture/essentials';

export { PAL } from './furniture/parts';
export const FURNITURE_LIST: FurnitureDef[] = [
  ...cabinFurniture, ...seasideFurniture, ...gardenFurniture, ...studioFurniture, ...essentialsFurniture,
  ...courtFurniture, ...villageFurniture, ...rooftopFurniture, ...treeFurniture, ...weatherFurniture,
  ...keepsakeFurniture, ...werewolfInteractionFurniture, ...windowFurniture,
];
export const FURNITURE: Record<string, FurnitureDef> = Object.fromEntries(FURNITURE_LIST.map((d) => [d.id, d]));

// ---------------------------------------------------------------- materials
export const MATERIALS_LIST: MaterialDef[] = [...cabinMaterials, ...seasideMaterials, ...gardenMaterials, ...studioMaterials];
export const MATERIALS: Record<string, MaterialDef> = Object.fromEntries(MATERIALS_LIST.map((m) => [m.id, m]));

// ---------------------------------------------------------------- themes & sets
export const THEMES: ThemeDef[] = [
  {
    id: 'cabin', name: 'Cosy Cabin', colour: '#d9846b', blurb: 'Pine, plaid and the smell of woodsmoke.',
    items: ['log-stool', 'plaid-armchair', 'quilted-bed', 'stump-table', 'log-bookcase', 'knit-rug', 'brass-lantern', 'wood-stove'],
    bonus: 'long-clock',
  },
  {
    id: 'seaside', name: 'Seaside', colour: '#6fa9c4', blurb: 'Stripes, driftwood and a breeze off the water.',
    items: ['deckchair', 'driftwood-bench', 'hut-dresser', 'shell-lamp', 'rope-rug', 'sandcastle', 'lifebuoy', 'sailboat'],
    bonus: 'lighthouse-lamp',
  },
  {
    id: 'garden', name: 'Greenhouse', colour: '#7fab68', blurb: 'Leaves, terracotta and warm, damp air.',
    items: ['potted-fern', 'monstera', 'wicker-chair', 'potting-bench', 'succulent', 'grass-mat', 'botanical-print', 'wall-sconce', 'watering-can'],
    bonus: 'lemon-tree',
  },
  {
    id: 'studio', name: 'Sunday Studio', colour: '#a68cc9', blurb: 'Soft curves, terrazzo and a record on.',
    items: ['pill-sofa', 'oval-table', 'globe-lamp', 'terrazzo-plinth', 'cube-shelf', 'squiggle-rug', 'tulip-vase', 'abstract-print', 'record-player'],
    bonus: 'cloud-chair',
  },
];
export const THEME_BY_ID: Record<ThemeId, ThemeDef> = Object.fromEntries(THEMES.map((t) => [t.id, t])) as Record<ThemeId, ThemeDef>;

export const FURNITURE_SECTIONS: { id: FurnitureSectionId; name: string; colour: string; set?: ThemeDef }[] = [
  ...THEMES.map((set) => ({ id: set.id, name: set.name, colour: set.colour, set })),
  { id: 'essentials', name: 'Home Essentials', colour: '#8bac9c' },
  { id: 'weather', name: 'Weather', colour: '#8fb3cf' },
  { id: 'keepsakes', name: 'Keepsakes', colour: '#a68cc9' },
  { id: 'werewolf', name: 'Werewolf keepsakes', colour: '#a68cc9' },
];

export function furnitureInSection(id: FurnitureSectionId) {
  return FURNITURE_LIST.filter((item) => item.theme === id ||
    (id === 'keepsakes' && (item.source?.type === 'quiz' || item.source?.type === 'minigame')));
}

// ---------------------------------------------------------------- new players
export const STARTER_TOKENS = 200;
export const STARTER_INVENTORY: Record<string, number> = {
  'pill-sofa': 1, 'log-stool': 2, 'stump-table': 1, 'potted-fern': 1, 'shell-lamp': 1, 'knit-rug': 1, 'botanical-print': 1, 'succulent': 1,
};
export const STARTER_MATERIALS = ['oak-planks', 'buttermilk-plaster'];

// ---------------------------------------------------------------- seasonal pieces
const SEASON_ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** Can this piece (or garment) be bought in `season`? Without `seasons` it sells all year. */
export function inSeason(def: { seasons?: readonly Season[] }, season: Season) {
  return !def.seasons || def.seasons.includes(season);
}

/** "Back in winter": the next season, from `season`, when a seasonal piece is sold. */
export function nextSeasonLabel(def: { seasons?: readonly Season[] }, season: Season): string {
  const from = SEASON_ORDER.indexOf(season);
  for (let i = 1; i <= 4; i++) {
    const s = SEASON_ORDER[(from + i) % 4];
    if (def.seasons?.includes(s)) return `Back in ${s}`;
  }
  return 'Not sold now';
}
