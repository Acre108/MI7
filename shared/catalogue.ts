import type { FurnitureDef, FurnitureSectionId, MaterialDef, ThemeDef, ThemeId } from './types';
import { cabinFurniture } from './furniture/cabin';
import { seasideFurniture } from './furniture/seaside';
import { gardenFurniture } from './furniture/garden';
import { studioFurniture } from './furniture/studio';

export { PAL } from './furniture/parts';
export const FURNITURE_LIST: FurnitureDef[] = [...cabinFurniture, ...seasideFurniture, ...gardenFurniture, ...studioFurniture];
export const FURNITURE: Record<string, FurnitureDef> = Object.fromEntries(FURNITURE_LIST.map((d) => [d.id, d]));

// ---------------------------------------------------------------- materials
export const MATERIALS_LIST: MaterialDef[] = [
  // floors
  { id: 'oak-planks', name: 'Honey Oak Planks', surface: 'floor', theme: 'cabin', price: 0, pattern: 'planks', colors: ['#dcab78', '#d3a06c', '#e3b685'] },
  { id: 'sandstone-tile', name: 'Sandstone Tile', surface: 'floor', theme: 'seaside', price: 90, pattern: 'tile', colors: ['#ecd9b6', '#e3cba2', '#f2e3c6'] },
  { id: 'driftwood-boards', name: 'Driftwood Boards', surface: 'floor', theme: 'seaside', price: 110, pattern: 'planks', colors: ['#dad2c4', '#d0c7b7', '#e4dccf'] },
  { id: 'terracotta-tile', name: 'Terracotta Tile', surface: 'floor', theme: 'garden', price: 100, pattern: 'hex', colors: ['#d99a76', '#cf8a66', '#e3a986'] },
  { id: 'terrazzo', name: 'Terrazzo', surface: 'floor', theme: 'studio', price: null, source: { type: 'quiz', id: 'design', label: 'Perfect score in Design Eye' }, pattern: 'terrazzo', colors: ['#f1e8dc', '#e59aa6', '#a8c79e', '#f6d88a', '#86bccb'] },
  { id: 'checker-lino', name: 'Checker Lino', surface: 'floor', theme: 'studio', price: 90, pattern: 'checker', colors: ['#f4ead8', '#c8dbf3'] },
  // walls
  { id: 'buttermilk-plaster', name: 'Buttermilk Plaster', surface: 'wall', theme: 'studio', price: 0, pattern: 'plaster', colors: ['#f6e9cf', '#efdfc0'] },
  { id: 'log-wall', name: 'Log Wall', surface: 'wall', theme: 'cabin', price: 120, pattern: 'logs', colors: ['#d39b67', '#bf8656', '#e0ae7c'] },
  { id: 'tartan-paper', name: 'Tartan Paper', surface: 'wall', theme: 'cabin', price: 100, pattern: 'tartan', colors: ['#e7c9a8', '#c97b6a', '#9fb28f'] },
  { id: 'hut-stripes', name: 'Beach Hut Stripes', surface: 'wall', theme: 'seaside', price: 90, pattern: 'stripes', colors: ['#f7f1e6', '#a9d0ea'] },
  { id: 'fern-paper', name: 'Fern Wallpaper', surface: 'wall', theme: 'garden', price: 110, pattern: 'fern', colors: ['#eef0dc', '#8fb27c'] },
  { id: 'sage-limewash', name: 'Sage Limewash', surface: 'wall', theme: 'garden', price: 80, pattern: 'plaster', colors: ['#c9d9bd', '#b9cdab'] },
];
export const MATERIALS: Record<string, MaterialDef> = Object.fromEntries(MATERIALS_LIST.map((m) => [m.id, m]));

// ---------------------------------------------------------------- themes & sets
export const THEMES: ThemeDef[] = [
  {
    id: 'cabin', name: 'Cosy Cabin', colour: '#d9846b', blurb: 'Pine, plaid and the smell of woodsmoke.',
    items: ['log-stool', 'plaid-armchair', 'quilted-bed', 'stump-table', 'log-bookcase', 'knit-rug', 'brass-lantern', 'cabin-window', 'wood-stove'],
    bonus: 'long-clock',
  },
  {
    id: 'seaside', name: 'Seaside', colour: '#6fa9c4', blurb: 'Stripes, driftwood and a breeze off the water.',
    items: ['deckchair', 'driftwood-bench', 'hut-dresser', 'shell-lamp', 'rope-rug', 'sandcastle', 'lifebuoy', 'porthole', 'sailboat'],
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
  { id: 'keepsakes', name: 'Keepsakes', colour: '#a68cc9' },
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
