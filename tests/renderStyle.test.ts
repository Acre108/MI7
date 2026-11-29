import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Mesh, MeshBasicMaterial } from 'three';
import { AvatarModel } from '../client/src/render/avatar';
import { randomLook } from '../shared/avatar';
import { buildFurniture, buildPart } from '../client/src/render/models';
import { keepsakeFurniture } from '../shared/furniture/keepsakes';
import { starSignFurniture } from '../shared/furniture/starSign';
import { ninePointsLamps } from '../shared/furniture/ninePoints';
import { personaKeepsakes } from '../shared/furniture/personaKeepsakes';
import { WALL_ROW_HEIGHT } from '../shared/rooms';
import { setShapeTraits, style, styleKey } from '../client/src/render/style';
import { B, S } from '../shared/furniture/parts';

test('quiz keepsake furniture fits its placement footprint in every render style', () => {
  const material = new MeshBasicMaterial();
  const originalMode = style.mode;
  try {
    for (const mode of ['classic', 'lowpoly', 'illustrative'] as const) {
      style.mode = mode;
      const triviaKeepsakes = keepsakeFurniture.filter(def => def.source?.type === 'quiz');
      for (const def of [...starSignFurniture, ...ninePointsLamps, ...personaKeepsakes, ...triviaKeepsakes]) {
        const model = buildFurniture(def, { ghost: material });
        const bounds = new Box3().setFromObject(model, true);
        const label = `${def.id} in ${mode}`;
        assert.ok(bounds.min.y >= -.001 && bounds.max.y <= def.height + .001, `${label}, height ${bounds.max.y}`);
        assert.ok(Math.max(bounds.max.x, -bounds.min.x) <= def.size[0] / 2, `${label}, width`);
        if (def.kind === 'wall') {
          assert.ok(bounds.min.z >= 0 && bounds.max.y <= def.size[1] * WALL_ROW_HEIGHT, `${label}, wall slot`);
        } else {
          assert.ok(Math.max(bounds.max.z, -bounds.min.z) <= def.size[1] / 2, `${label}, depth`);
        }
        if (def.rocking) {
          model.userData.rock(.055);
          const leaning = new Box3().setFromObject(model, true);
          assert.notEqual(leaning.max.z, bounds.max.z, `${label}, chair rocks`);
          assert.ok(Math.max(leaning.max.z, -leaning.min.z) <= def.size[1] / 2, `${label}, rocking depth`);
        }
      }
    }
  } finally {
    style.mode = originalMode;
    material.dispose();
  }
});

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

test('Kiki and Bouba avatars keep different meshes side by side in every room render style', () => {
  const originalMode = style.mode;
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  // Only the avatar's contact shadow needs a canvas for these plain outfits.
  const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => context }) } });
  const triangleCount = (avatar: AvatarModel) => {
    let count = 0;
    avatar.root.traverse(obj => {
      if (obj instanceof Mesh) count += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
    });
    return count;
  };
  try {
    const look = { ...randomLook(.5), top: 'tee', bottom: 'trousers', hair: 'crop' } as const;
    const kiki = new AvatarModel(look, 'kiki');
    const bouba = new AvatarModel(look, 'bouba');
    const pointed = triangleCount(kiki), rounded = triangleCount(bouba);
    assert.ok(pointed < rounded);
    for (const mode of ['classic', 'lowpoly', 'illustrative'] as const) {
      style.mode = mode;
      const roomStyle = styleKey();
      kiki.rebuildAppearance();
      bouba.rebuildAppearance();
      assert.equal(triangleCount(kiki), pointed);
      assert.equal(triangleCount(bouba), rounded);
      assert.equal(styleKey(), roomStyle);
    }
    kiki.state = 'sit';
    kiki.setShape('bouba');
    assert.equal(triangleCount(kiki), rounded);
    assert.equal(kiki.state, 'sit');
  } finally {
    style.mode = originalMode;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('in low-poly a squashed hard sphere becomes a disc of the same size, on any axis, and upholstery stays round', () => {
  const originalMode = style.mode;
  const material = new MeshBasicMaterial();
  try {
    for (const size of [[1, 1, 0.22], [0.22, 1, 1], [1, 0.22, 1]] as [number, number, number][]) {
      style.mode = 'classic';
      const round = buildPart(S(size, [0, 0, 0], '#ffffff', { role: 'wood' }), material);
      style.mode = 'lowpoly';
      const disc = buildPart(S(size, [0, 0, 0], '#ffffff', { role: 'wood' }), material);
      const cushion = buildPart(S(size, [0, 0, 0], '#ffffff', { role: 'fabric' }), material);
      const extent = (mesh: Mesh) => new Box3().setFromObject(mesh, true).getSize(new (round.position.constructor as any)()).toArray();
      // The disc fills the part's box on every axis, as the sphere does (within a facet).
      extent(disc).forEach((v: number, i: number) => assert.ok(Math.abs(v - size[i]) < 0.01, `disc ${size} axis ${i}: ${v}`));
      // A disc has flat faces: many vertices share the thin axis's extreme.
      const thin = size.indexOf(0.22), pos = disc.geometry.attributes.position;
      const top = Array.from({ length: pos.count }, (_, k) => pos.getComponent(k, thin)).filter(v => Math.abs(v - 0.5) < 1e-6).length;
      assert.ok(top >= 6, `disc ${size} has a flat face (${top} vertices on it)`);
      assert.notEqual(cushion.geometry, disc.geometry, 'upholstery keeps its own soft sphere');
    }
  } finally {
    style.mode = originalMode;
  }
});
