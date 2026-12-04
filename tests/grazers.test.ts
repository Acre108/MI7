import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Object3D } from 'three';
import { makeGrazer, updateGrazers } from '../client/src/render/grazers';

test('an animal avoids another animal’s destination in their shared field', () => {
  const field = { x0: 0, x1: 20, z0: 0, z1: 20 };
  const sheepModel = new Object3D();
  sheepModel.position.set(5, 0, 5);
  const cowModel = new Object3D();
  cowModel.position.set(11, 0, 5);
  const sheep = makeGrazer(sheepModel, field, 1, 0.24);
  const cow = makeGrazer(cowModel, field, 2, 0.18);
  sheep.wait = 0;
  cow.tx = 8;

  // The first candidate is the cow’s destination. The second is clear.
  const rolls = [0.5, 0.875, 0.5, 0.125, 0.5];
  updateGrazers([sheep, cow], 0.1, false, () => rolls.shift()!);
  assert.deepEqual([sheep.tx, sheep.tz], [2, 5]);
});
