// How things fit together on screen, checked by rule rather than by eye: doors fill their frames,
// a balcony's wall is flush with the facade it's set into, and nothing round a room is left
// standing where it hides the room's floor from any of the four views. Each of these was a
// visual bug found by hand; `npm run visual` catches the rest.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Mesh, type Object3D } from 'three';
import { doorModel, WALL_T, type DoorStyle } from '../client/src/render/world';
import { BLOCK_FACE, cutDrops, cutSide, FACE_PLATE, type RoomEdges } from '../client/src/render/backdrop';
import { cameraDirection } from '../shared/camera';
import { DOOR_ROWS, WALL_ROW_HEIGHT } from '../shared/rooms';

/** The bounds of every mesh under `root` tagged `fit`, together, in the root's frame. */
function bounds(root: Object3D, fit: string): Box3 {
  root.updateMatrixWorld(true);
  const box = new Box3();
  root.traverse((o) => { if ((o as Mesh).isMesh && o.userData.fit === fit) box.union(new Box3().setFromObject(o)); });
  return box;
}
function each(root: Object3D, fit: string): Box3[] {
  root.updateMatrixWorld(true);
  const out: Box3[] = [];
  root.traverse((o) => { if ((o as Mesh).isMesh && o.userData.fit === fit) out.push(new Box3().setFromObject(o)); });
  return out.sort((a, b) => a.min.x - b.min.x);
}

const STYLES: [string, DoorStyle][] = [
  ['a front door', { glazed: false }],
  ['a glazed door to daylight', { glazed: true, beyond: 'day' }],
  ['a glazed door to a lit room', { glazed: true, beyond: 'warm' }],
  ['a lift', { glazed: false, lift: true }],
];
const MM = 0.002;

for (const [name, style] of STYLES) test(`${name} fills its frame`, () => {
  const { group } = doorModel(style);
  const h = DOOR_ROWS * WALL_ROW_HEIGHT;
  const leaf = bounds(group, 'leaf');
  const [left, right] = each(group, 'jamb');
  const head = bounds(group, 'head');
  assert.ok(!leaf.isEmpty() && left && right && !head.isEmpty(), 'the door has a leaf, two jambs and a head');
  // Side to side: the leaf runs from one jamb's inside face to the other's, no gap, no overlap.
  assert.ok(Math.abs(leaf.min.x - left.max.x) < MM, `leaf's left edge ${leaf.min.x.toFixed(3)} meets the jamb at ${left.max.x.toFixed(3)}`);
  assert.ok(Math.abs(leaf.max.x - right.min.x) < MM, `leaf's right edge ${leaf.max.x.toFixed(3)} meets the jamb at ${right.min.x.toFixed(3)}`);
  // Within the opening, on the floor, and set in the wall: nothing pokes out past the frame.
  assert.ok(leaf.min.x >= -MM && leaf.max.x <= 1 + MM, 'the leaf is within the opening');
  assert.ok(Math.abs(leaf.min.y) < MM, 'the leaf stands on the floor');
  assert.ok(leaf.min.z >= -WALL_T - MM && leaf.max.z <= left.max.z, 'the leaf is in the wall, behind the frame');
  // The head spans both jambs, and sits over the top of the opening.
  assert.ok(head.min.x <= left.min.x + MM && head.max.x >= right.max.x - MM, 'the head covers both jambs');
  assert.ok(head.min.y <= h, 'the head comes down over the opening');
  if (style.lift) return;
  // Linings: from each side of the opening to the leaf, and over its top, through the wall,
  // so nothing behind the wall shows round the leaf.
  const [liningL, liningR] = each(group, 'lining');
  const top = bounds(group, 'lining-head');
  assert.ok(liningL && liningR && !top.isEmpty(), 'the opening is lined');
  assert.ok(Math.abs(liningL.min.x) < MM && Math.abs(liningL.max.x - leaf.min.x) < MM, 'the left lining meets the leaf');
  assert.ok(Math.abs(liningR.max.x - 1) < MM && Math.abs(liningR.min.x - leaf.max.x) < MM, 'the right lining meets the leaf');
  assert.ok(top.min.y <= leaf.max.y + MM && top.min.y >= leaf.max.y - 0.015, `the head lining at ${top.min.y.toFixed(3)} meets the leaf's top at ${leaf.max.y.toFixed(3)}`);
  assert.ok(Math.abs(top.max.y - h) < MM, 'the head lining fills the opening to its top');
  for (const b of [liningL, liningR, top]) assert.ok(b.min.z <= -WALL_T + MM && b.max.z >= -MM, 'a lining runs right through the wall');
});

test('a balcony’s wall is flush with the facade it’s set into', () => {
  // The room's wall is drawn as the facade: its inside face is at 0, and the wing's face
  // plate must sit just behind it, close enough not to show a step, never in front.
  const plate = BLOCK_FACE + FACE_PLATE;
  assert.ok(plate <= 0, `the facade's face (${plate.toFixed(3)}) is not in front of the wall`);
  assert.ok(plate > -0.01, `the facade's face (${plate.toFixed(3)}) is within 1 cm of the wall`);
  assert.ok(BLOCK_FACE > -WALL_T, 'the wing itself starts within the wall’s thickness');
  // The door's frame stands proud of both.
  const jamb = bounds(doorModel({ glazed: true, beyond: 'day' }).group, 'jamb');
  assert.ok(jamb.max.z > 0, 'the door frame stands proud of the wall');
});

test('nothing left standing round a room hides its floor, from any of the four views', () => {
  // A room the size of a balcony, with the margins the renderers give it.
  const W = 6, D = 4;
  const rooms: [string, RoomEdges, number][] = [
    ['a map room', { x0: -0.4, x1: W + 0.4, z0: -0.05, z1: D + 0.35 }, 0.05],
    ['a block balcony', { x0: -0.4, x1: W + 0.4, z0: BLOCK_FACE - 0.05, z1: D + 0.35 }, 0.15],
  ];
  // Seeded, so a failure repeats.
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const floor: [number, number][] = [];
  for (let x = 0; x <= W; x += 0.25) for (let z = 0; z <= D; z += 0.25) floor.push([x, z]);
  /** Whether the ray from (x, 0, z) along `d` passes through the box (which runs down to the ground). */
  const hits = (x: number, z: number, d: [number, number, number], lo: { x: number; z: number }, hi: { x: number; z: number }, top: number) => {
    let t0 = 1e-6, t1 = Infinity;
    for (const [o, dir, a, b] of [[x, d[0], lo.x, hi.x], [0, d[1], -100, top], [z, d[2], lo.z, hi.z]] as const) {
      if (Math.abs(dir) < 1e-9) { if (o < a || o > b) return false; continue; }
      const ta = (a - o) / dir, tb = (b - o) / dir;
      t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
      if (t0 > t1) return false;
    }
    return true;
  };
  for (const [name, room, edge] of rooms) {
    let standing = 0, dropped = 0;
    for (let i = 0; i < 4000; i++) {
      const w = 0.2 + rand() * 9, d = 0.2 + rand() * 9;
      const lo = { x: -30 + rand() * 66, z: -30 + rand() * 64 }, hi = { x: lo.x + w, z: lo.z + d };
      // Scenery stands round the room, never in it.
      if (hi.x > room.x0 && lo.x < room.x1 && hi.z > room.z0 && lo.z < room.z1) continue;
      const above = rand() < 0.5 ? rand() * 3 : rand() * 25;
      const side = cutSide(lo, hi, above, room, edge);
      for (let k = 0; k < 4; k++) {
        const az = Math.PI / 4 + (k * Math.PI) / 2;
        if (side && cutDrops(side, az)) { dropped++; continue; }
        standing++;
        const dir = cameraDirection(az);
        const hidden = floor.find(([x, z]) => hits(x, z, dir, lo, hi, above));
        assert.equal(hidden, undefined, `${name}, view ${k}: a box ${JSON.stringify({ lo, hi, above: +above.toFixed(2) })} left standing (${side ?? 'never cut'}) hides the floor at ${hidden}`);
      }
    }
    // Both outcomes happened, so the check tested something.
    assert.ok(standing > 1000 && dropped > 1000, `${name}: ${standing} left standing, ${dropped} dropped`);
  }
});
