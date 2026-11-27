import * as THREE from 'three';
import { groundAtTile } from '../../../shared/ground';
import { FURNITURE } from '../../../shared/catalogue';
import { cells } from '../../../shared/placement';
import type { RoomLayout, RoomShape } from '../../../shared/types';
import { illustrativeMaterial } from './illustrative';

const REACH = 0.58;
const COLORS = ['#76923c', '#839b49', '#9ba64b', '#628545'];

interface Tuft {
  x: number;
  z: number;
  height: number;
  sin: number;
  cos: number;
  tile: string;
  covered: boolean;
  bendX: number;
  bendZ: number;
  targetX: number;
  targetZ: number;
}

function geometry() {
  const points: number[] = [], colors: number[] = [];
  // Each blade widens near the ground and narrows to a curved, lighter tip.
  for (const [angle, height, lean] of [[0, 1, 0.31], [1.4, 0.72, 0.62], [2.9, 0.88, 0.46], [4.5, 0.62, 0.66]]) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const blade = [[-0.10, 0, 0], [0.10, 0, 0], [-0.07, height * 0.58, lean * 0.32],
      [0.07, height * 0.58, lean * 0.32], [0, height, lean]];
    for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) {
      const [x, y, z] = blade[i];
      points.push(x * cos + z * sin, y, z * cos - x * sin);
      const value = i < 2 ? 0.62 : i === 4 ? 1 : 0.86;
      colors.push(value, value, value);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.computeVertexNormals();
  return mesh;
}

/** One instanced draw for the lawn. Only tufts near walking feet and recovering
 * tufts need new transforms. Nothing here changes the walkable map. */
export class Grass {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly tufts: Tuft[] = [];
  private readonly tiles = new Map<string, number[]>();
  private readonly moving = new Set<number>();
  private readonly matrix = new THREE.Matrix4();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(shape: RoomShape) {
    let seed = 7319;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      if (!groundAtTile(shape, x, z)?.grows) continue;
      const tile = `${x},${z}`, indices: number[] = [];
      for (let i = 0; i < 7; i++) {
        const angle = random() * 2 * Math.PI;
        indices.push(this.tufts.length);
        this.tufts.push({
          tile, x: x + 0.12 + random() * 0.76, z: z + 0.12 + random() * 0.76,
          height: 0.095 + random() * 0.15, sin: Math.sin(angle), cos: Math.cos(angle),
          covered: false, bendX: 0, bendZ: 0, targetX: 0, targetZ: 0,
        });
      }
      this.tiles.set(tile, indices);
    }
    const material = illustrativeMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }));
    this.mesh = new THREE.InstancedMesh(geometry(), material, this.tufts.length);
    this.mesh.name = 'grass-tufts';
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const color = new THREE.Color();
    for (let i = 0; i < this.tufts.length; i++) {
      this.write(i, this.tufts[i]);
      this.mesh.setColorAt(i, color.set(COLORS[Math.floor(random() * COLORS.length)]));
    }
    this.mesh.computeBoundingSphere();
    if (this.mesh.boundingSphere) this.mesh.boundingSphere.radius += 0.3;
  }

  setLayout(layout: RoomLayout) {
    const occupied = new Set<string>();
    for (const item of layout.items) {
      const def = FURNITURE[item.def];
      if (!def || item.parent) continue;
      for (const [x, z] of cells(def, item.x, item.z, item.rot)) occupied.add(`${x},${z}`);
    }
    this.tufts.forEach((tuft, i) => {
      const covered = occupied.has(tuft.tile);
      if (tuft.covered === covered) return;
      tuft.covered = covered;
      this.write(i, tuft);
      this.mesh.instanceMatrix.needsUpdate = true;
    });
  }

  disturb(x: number, z: number) {
    if (!this.mesh.visible || this.reducedMotion.matches) return;
    for (let row = Math.floor(z - REACH); row <= Math.floor(z + REACH); row++) {
      for (let col = Math.floor(x - REACH); col <= Math.floor(x + REACH); col++) {
        for (const i of this.tiles.get(`${col},${row}`) ?? []) {
          const tuft = this.tufts[i], dx = tuft.x - x, dz = tuft.z - z;
          const distance = Math.hypot(dx, dz);
          if (tuft.covered || distance >= REACH) continue;
          const strength = (1 - distance / REACH) * 1.45 / Math.max(0.07, distance);
          tuft.targetX += dx * strength;
          tuft.targetZ += dz * strength;
          this.moving.add(i);
        }
      }
    }
  }

  update(dt: number, snow: number) {
    this.mesh.visible = snow < 0.65;
    if (!this.moving.size) return;
    for (const i of this.moving) {
      const tuft = this.tufts[i];
      const targetLength = Math.hypot(tuft.targetX, tuft.targetZ);
      const weight = 1 - Math.exp(-dt * (targetLength ? 19 : 4.5));
      const cap = Math.max(1, targetLength);
      tuft.bendX += (tuft.targetX / cap - tuft.bendX) * weight;
      tuft.bendZ += (tuft.targetZ / cap - tuft.bendZ) * weight;
      if (!targetLength && Math.hypot(tuft.bendX, tuft.bendZ) < 0.012) {
        tuft.bendX = tuft.bendZ = 0;
        this.moving.delete(i);
      }
      tuft.targetX = tuft.targetZ = 0;
      this.write(i, tuft);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private write(i: number, tuft: Tuft) {
    const h = tuft.height;
    this.matrix.set(
      h * tuft.cos, h * tuft.bendX, h * tuft.sin, tuft.x,
      0, h * (1 - Math.hypot(tuft.bendX, tuft.bendZ) * 0.42), 0, tuft.covered ? -1 : 0.005,
      -h * tuft.sin, h * tuft.bendZ, h * tuft.cos, tuft.z,
      0, 0, 0, 1,
    );
    this.mesh.setMatrixAt(i, this.matrix);
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
