import { rabbit } from './pets/cabin';
import type { Part } from './types';

export type Tile = [number, number];
export interface PlacedPet { uid: string; def: string; x: number; z: number }
export interface PetMotion {
  uid: string; def: string; from: Tile; path: Tile[]; start: number; idle: 'sniff' | 'rest';
}
export interface PetDef {
  id: string; name: string; desc: string; price: number; speed: number;
  parts: Record<'body' | 'head' | 'tail' | 'feet', Part[]>;
  idle: PetMotion['idle'][];
  likedFurniture?: string;
}
export const PETS = new Map<string, PetDef>([[rabbit.id, rabbit]]);
export const PET_LIMIT = 3;
