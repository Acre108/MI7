import type { AvatarLook, FurnitureDef, PartRole, PartTexture } from './types';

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
  source: { quizId: string; outcome: string };
}

export const FINISH_LIST: FinishDef[] = [{
  id: 'dip-dye', name: 'Dip-Dye', roles: ['fabric', 'hard'], pattern: 'dip-dye',
  colors: ['#fff1d6', '#518d96'], sheen: 'soft',
  source: { quizId: 'conflict', outcome: 'compromise' },
}];
export const FINISHES = new Map(FINISH_LIST.map(f => [f.id, f]));

export function fitsFurniture(finish: FinishDef, def: FurnitureDef) {
  return def.parts.some(p => p.role && finish.roles.includes(p.role));
}

export function validGarmentFinishes(look: AvatarLook, owned: readonly string[]) {
  return (['top', 'bottom', 'neck'] as const).every(slot => {
    const id = look[`${slot}Finish`];
    return id === undefined || (!!look[slot] && owned.includes(id) && FINISHES.get(id)?.roles.includes('fabric'));
  });
}
