import * as THREE from 'three';
import { PETS, type PetMotion } from '../../../shared/pets';
import { positionAlong } from '../../../shared/pathfinding';
import { buildPart } from './models';

export function petModel(id: string) {
  const root = new THREE.Group();
  for (const [name, parts] of Object.entries(PETS.get(id)!.parts)) {
    const group = new THREE.Group();
    group.name = name;
    for (const part of parts) {
      const mesh = buildPart(part);
      mesh.castShadow = true;
      group.add(mesh);
    }
    root.add(group);
  }
  return root;
}

export class PetView {
  readonly group = new THREE.Group();
  private pets = new Map<string, { model: THREE.Group; motion: PetMotion; greetUntil: number }>();

  sync(motions: PetMotion[]) {
    for (const [uid, pet] of this.pets) if (!motions.some(m => m.uid === uid)) {
      this.group.remove(pet.model);
      this.pets.delete(uid);
    }
    for (const motion of motions) this.update(motion);
  }

  update(motion: PetMotion) {
    const existing = this.pets.get(motion.uid);
    if (existing) { existing.motion = motion; return; }
    if (!PETS.has(motion.def)) return;
    const model = petModel(motion.def);
    model.traverse(o => { o.userData.pet = motion.uid; });
    this.group.add(model);
    this.pets.set(motion.uid, { model, motion, greetUntil: 0 });
  }

  greet(uid: string) {
    const pet = this.pets.get(uid);
    if (pet) pet.greetUntil = performance.now() + 900;
  }

  frame(now: number) {
    for (const { model, motion, greetUntil } of this.pets.values()) {
      const elapsed = Math.max(0, now - motion.start);
      const pos = positionAlong(motion.from, motion.path, PETS.get(motion.def)!.speed, elapsed);
      const hop = pos.done ? 0 : Math.abs(Math.sin(elapsed * .01));
      const greeting = Math.max(0, greetUntil - performance.now()) / 900;
      model.position.set(pos.x + .5, hop * .13 + Math.abs(Math.sin(greeting * Math.PI * 2)) * .19, pos.z + .5);
      if (pos.heading !== null) model.rotation.y = pos.heading;
      model.scale.y = pos.done && motion.idle === 'rest' ? .8 : 1;
      model.getObjectByName('head')!.rotation.x = pos.done && motion.idle === 'sniff' ? .11 * (1 + Math.sin(elapsed * .008)) : 0;
      model.getObjectByName('feet')!.rotation.x = hop * .28;
      model.getObjectByName('tail')!.rotation.y = greeting * Math.sin(greeting * 24);
    }
  }
}
