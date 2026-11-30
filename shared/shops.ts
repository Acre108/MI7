import { CLOTH_COLOURS, HAIR_COLOURS, SKIN_TONES } from './avatar';
import type { AvatarLook } from './types';

export type PurchaseKind = 'item' | 'material' | 'pet' | 'garment';
export interface StockItem { kind: PurchaseKind; id: string }
export const SHOP_COUNTER = 'shop-counter';
// Beside the entrance, not in front of it, with the keeper behind.
export const SHOP_COUNTER_TILE = { x: 6, z: 5 };
export const SHOPKEEPER_TILE = { x: SHOP_COUNTER_TILE.x, z: SHOP_COUNTER_TILE.z - 1 };

interface Shopkeeper { name: string; role: string; look: AvatarLook }

function keeper(name: string, role: string, skin: number, hair: AvatarLook['hair'], hairColor: number,
    top: AvatarLook['top'], topColor: number, accessories: Pick<AvatarLook, 'hat' | 'neck'> = {}): Shopkeeper {
  return {
    name, role,
    look: {
      skin: SKIN_TONES[skin], hair, hairColor: HAIR_COLOURS[hairColor], top, topColor: CLOTH_COLOURS[topColor],
      bottom: 'trousers', bottomColor: CLOTH_COLOURS[11], ...accessories,
    },
  };
}

const keepers: Record<string, Shopkeeper> = {
  'hearth-bakery': keeper('Mabel', 'Baker', 2, 'bun', 1, 'pinafore', 6, { hat: 'isfj-hat' }),
  'finch-books': keeper('Ari', 'Bookseller', 5, 'curly', 0, 'hoodie', 7),
  'wild-stem': keeper('Fern', 'Florist', 1, 'bob', 5, 'pinafore', 10, { hat: 'blossom-sun-hat' }),
  'market-clock': keeper('Ivo', 'Clockmaker', 3, 'crop', 9, 'tee', 7, { hat: 'istp-hat' }),
  'clay-and-kiln': keeper('Priya', 'Potter', 4, 'bun', 0, 'pinafore', 8, { hat: 'isfp-hat' }),
  'jhana-home-stores': keeper('Elspeth', 'Postmistress', 0, 'bob', 9, 'tee', 7, { hat: 'estj-hat' }),
  'bridge-stores': keeper('Rhys', 'Furniture maker', 1, 'tuft', 2, 'stripe', 2),
  'gwern-mill': keeper('Gwen', 'Miller', 3, 'crop', 1, 'tee', 6, { neck: 'rosy-neckerchief' }),
  'sunday-studio': keeper('Noor', 'Furniture designer', 4, 'bob', 0, 'pinafore', 4),
  'quay-fittings': keeper('Dev', 'Bathroom fitter', 5, 'crop', 0, 'hoodie', 9, { hat: 'intj-hat' }),
  'harbour-pets': keeper('Kit', 'Animal keeper', 2, 'curly', 3, 'hoodie', 2),
  'sea-glass': keeper('Morgan', 'Chandler', 1, 'none', 9, 'stripe', 7, { hat: 'entj-hat' }),
  'promenade-outfitters': keeper('Val', 'Outfitter', 3, 'bob', 6, 'pinafore', 5, { neck: 'leaf-knit-scarf' }),
};

export interface Shop {
  id: string;
  name: string;
  street: string;
  roomId: string;
  stock: StockItem[];
  keeper: Shopkeeper;
}

function shop(id: string, name: string, street: string, frontage: number, items: Partial<Record<PurchaseKind, string[]>>): Shop {
  const stock: StockItem[] = (['item', 'material', 'pet', 'garment'] as const)
    .flatMap(kind => (items[kind] ?? []).map(id => ({ kind, id })));
  return { id, name, street, roomId: `${street}:building-${frontage}`, stock, keeper: keepers[id] };
}

export const SHOPS = [
  shop('hearth-bakery', 'Hearth Bakery', 'willow-lane', 2, { item: ['kitchen-unit'], material: ['checker-lino'] }),
  shop('finch-books', 'Finch Books', 'willow-lane', 8, { item: ['log-bookcase', 'cube-shelf', 'botanical-print'] }),
  shop('wild-stem', 'Wild Stem', 'willow-lane', 14, {
    item: ['potted-fern', 'monstera', 'succulent', 'box-bush', 'holly-bush', 'hydrangea', 'wicker-chair', 'potting-bench', 'grass-mat'],
    material: ['fern-paper'],
  }),
  shop('market-clock', 'Market Clock', 'willow-lane', 21, { item: ['brass-lantern', 'globe-lamp', 'wall-sconce'] }),
  shop('clay-and-kiln', 'Clay & Kiln', 'willow-lane', 35, { item: ['tulip-vase', 'terrazzo-plinth'], material: ['terracotta-tile'] }),
  shop('jhana-home-stores', 'Post Office & Home Stores', 'chapel-lane', 8, {
    item: ['plaid-armchair', 'quilted-bed', 'knit-rug', 'pinboard'], material: ['tartan-paper', 'sandstone-tile', 'sage-limewash'],
  }),
  shop('bridge-stores', 'Bridge Stores', 'mill-lane', 8, { item: ['log-stool', 'stump-table', 'spindle-chair'] }),
  shop('gwern-mill', 'Gwern Mill', 'mill-lane', 29, { material: ['log-wall', 'driftwood-boards'] }),
  shop('sunday-studio', 'Sunday Studio', 'quay-market', 2, { item: ['pill-sofa', 'oval-table', 'squiggle-rug', 'abstract-print'] }),
  shop('quay-fittings', 'Quay Fittings', 'quay-market', 9, { item: ['bath-tub', 'bath-toilet', 'bath-basin'] }),
  shop('harbour-pets', 'Harbour Pets', 'quay-market', 16, { pet: ['clover-rabbit'] }),
  shop('sea-glass', 'Sea Glass & Chandlery', 'stoa-promenade', 3, {
    item: ['deckchair', 'driftwood-bench', 'hut-dresser', 'shell-lamp', 'rope-rug', 'sandcastle', 'lifebuoy'],
    material: ['hut-stripes', 'seafoam-check'],
  }),
  shop('promenade-outfitters', 'Promenade Outfitters', 'stoa-promenade', 11, {
    item: ['rain-chain', 'snow-globe', 'balcony-parasol', 'sun-catcher'],
    garment: ['puddle-jumper', 'paper-parasol', 'starry-night'],
  }),
];

export const SHOP_BY_ID = new Map(SHOPS.map(shop => [shop.id, shop]));
export const SHOP_BY_ROOM = new Map(SHOPS.map(shop => [shop.roomId, shop]));
export const stockKey = ({ kind, id }: StockItem) => `${kind}:${id}`;
const shopByStock = new Map(SHOPS.flatMap(shop => shop.stock.map(item => [stockKey(item), shop] as const)));
export const shopForStock = (item: StockItem) => shopByStock.get(stockKey(item));
