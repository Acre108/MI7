import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, MeshBasicMaterial } from 'three';
import { buildFurniture, buildPart } from '../client/src/render/models';
import { keepsakeFurniture } from '../shared/furniture/keepsakes';
import { setShapeTraits, style, styleKey } from '../client/src/render/style';
import { B, S } from '../shared/furniture/parts';

test('the book turns and the solid hovers and spins within their furniture bounds', () => {
  const material = new MeshBasicMaterial();
  const originalMode = style.mode;
  try {
    for (const mode of ['classic', 'lowpoly'] as const) {
      style.mode = mode;
      for (const id of ['wordcel-writing-desk', 'orbiting-solid']) {
        const def = keepsakeFurniture.find(item => item.id === id)!;
        const model = buildFurniture(def, { ghost: material });
        const moving = model.getObjectByName(def.animation!.kind)!;
        model.userData.animateFurniture(0);
        const initialY = moving.position.y;
        for (let i = 1; i <= 48; i++) {
          model.userData.animateFurniture(i / 10);
          const bounds = new Box3().setFromObject(model, true);
          assert.ok(bounds.max.y <= def.height + .001 && bounds.min.y >= -.001);
          assert.ok(Math.max(bounds.max.x, -bounds.min.x) <= def.size[0] / 2);
          assert.ok(Math.max(bounds.max.z, -bounds.min.z) <= def.size[1] / 2);
        }
        model.userData.animateFurniture(2);
        if (id === 'wordcel-writing-desk') assert.ok(moving.rotation.z > .5);
        else {
          assert.ok(moving.rotation.y > 1);
          assert.notEqual(moving.position.y, initialY);
        }
      }
    }
  } finally {
    style.mode = originalMode;
    material.dispose();
  }
});

test('only the matching render mode changes when a shape result unlocks or a retake changes it', () => {
  const originalMode = style.mode;
  const material = new MeshBasicMaterial();
  const box = B([1, 1, 1], [0, 0, 0], '#ffffff');
  const sphere = S([1, 1, 1], [0, 0, 0], '#ffffff');
  const leaf = { ...sphere, role: 'natural' as const };
  const kiki = { element: 'fire', season: 'winter', houseplant: 'ivy' };
  const bouba = { ...kiki, season: 'summer' };
  try {
    style.mode = 'classic';
    setShapeTraits({});
    const classicKey = styleKey();
    const ordinaryBox = buildPart(box, material).geometry;
    assert.equal(setShapeTraits(kiki), false);
    assert.equal(styleKey(), classicKey);
    style.mode = 'lowpoly';
    const pointed = buildPart(sphere, material).geometry;
    assert.equal(pointed.type, 'OctahedronGeometry');
    const natural = buildPart(leaf, material).geometry;
    assert.equal(setShapeTraits(bouba), true);
    assert.notEqual(buildPart(sphere, material).geometry, pointed);
    assert.equal(buildPart(leaf, material).geometry, natural);
    assert.equal(setShapeTraits({ element: 'water' }), false);
    setShapeTraits(bouba);
    style.mode = 'classic';
    const rounded = buildPart(box, material).geometry;
    assert.ok(rounded.attributes.position.count > ordinaryBox.attributes.position.count);
    assert.notEqual(styleKey(), classicKey);
    assert.equal(setShapeTraits(bouba), false);
    assert.equal(setShapeTraits({}), true);
    assert.equal(buildPart(box, material).geometry, ordinaryBox);
  } finally {
    setShapeTraits({});
    style.mode = originalMode;
    material.dispose();
  }
});
