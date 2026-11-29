// The Roof Terrace: a shared outdoor space on top of the block, up the stairs from
// every flat. Open to the sky on three sides behind a railing, and windier than the
// Court below. The north side is the stair tower's wall, with the door in it, so the
// rooftop keeps the north/west wall rule (AGENTS.md) and needs no wall model of its own.
//
//   x: 0           7            14
//  z0 ═══door═══════════════════   stair tower wall (north)
//     │ decking        │ gravel  ┊
//   4 │ (tables, beds) │  lawn   ┊   ┊ = railing on the open edges
//   8 │                │         ┊
//  12 ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄

import { groundMask } from './ground';
import type { RoomLayout, RoomShape, Rot } from './types';

/** Letters from shared/ground.ts: d decking, s gravel, g lawn, t vegetable patch (a little
 *  roof garden), b planting bed. */
const ROOF_GROUND = [
  'dddddddddddddd',
  'dddddddddddddd',
  'ddddddssssssss',
  'ttddddssssssss',
  'ttddddssgggggs',
  'ttddddssgggggs',
  'ddddddssgggggs',
  'ddddddssgggggs',
  'ddddddssssssss',
  'ddddddddddddbb',
  'ddddddddddddbb',
  'bbbbddddddbbbb',
];

export const ROOFTOP_ID = 'rooftop';

export const rooftopShape: RoomShape = {
  id: ROOFTOP_ID,
  name: 'The Roof Terrace',
  width: 14,
  depth: 12,
  ground: ROOF_GROUND,
  mask: groundMask(ROOF_GROUND),
  walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: 14 }],
  wallRows: 7,
  door: { wall: 'n', u: 2, x: 2, z: 0, to: 'out' },
  capacity: 30,
  outdoor: true,
  edge: 'railing',
  wind: 1.6,
  // The block's other roofs round it, the courtyard below and the harbour beyond.
  backdrop: 'roof',
};

export function rooftopLayout(): RoomLayout {
  const it = (uid: string, def: string, x: number, z: number, rot: Rot = 0) => ({ uid, def, x, z, rot });
  return {
    floor: 'oak-planks', // unused outdoors: the ground comes from the shape
    wall: 'buttermilk-plaster',
    items: [
      // Along the stair tower: the water tank and chimney stacks, kept to the back.
      it('tank', 'water-tank', 11, 0), it('chim1', 'chimney-stack', 6, 0), it('chim2', 'chimney-stack', 8, 0),
      // A café corner on the decking.
      it('ptable', 'parasol-table', 3, 6),
      it('chair1', 'cafe-chair', 2, 6, 1), it('chair2', 'cafe-chair', 4, 6, 3),
      it('chair3', 'cafe-chair', 3, 7, 2), it('chair4', 'cafe-chair', 3, 5, 0),
      // Deckchairs on the lawn, facing the open sky.
      it('deck1', 'deckchair', 8, 4, 2), it('deck2', 'deckchair', 10, 4, 2), it('deck3', 'deckchair', 12, 4, 2),
      it('scope', 'roof-telescope', 11, 8),
      it('bench1', 'park-bench', 6, 10, 2), it('bench2', 'park-bench', 1, 9, 2),
      // Strings of lights between posts, and pots to soften the edges.
      it('light1', 'string-light-post', 1, 2), it('light2', 'string-light-post', 13, 3), it('light3', 'string-light-post', 9, 9),
      it('lemon', 'lemon-tree', 5, 2), it('mon1', 'monstera', 0, 10), it('fern1', 'potted-fern', 4, 10),
      it('planter', 'planter-box', 8, 8),
      it('box1', 'box-bush', 0, 6), it('box2', 'box-bush', 0, 7), it('holly', 'holly-bush', 13, 8),
    ],
    wallItems: [],
  };
}
