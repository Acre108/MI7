// Low-poly part recipes (docs/plan-low-poly-style.md, stage 1). Geometry goes on the
// outline: one bevel on boxes, 6–12 sides on rounds depending on size, a folded blade
// for leaves. Upholstery (role 'fabric') and glowing shades keep smooth normals so they
// turn gently into shadow. Everything else is flat-shaded so each plane reads.
//
// Each recipe matches its classic counterpart's size and placement convention, so
// footprints, seat heights and stacking are unchanged.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Part } from '../../../shared/types';

/** Side count for a round part of diameter `w`. A stool gets 10, a drawer pull 6. */
export function sidesFor(w: number) {
  return w < 0.12 ? 6 : w < 0.45 ? 8 : w < 1.2 ? 10 : 12;
}

/** Split shared vertices so each triangle shades as one flat plane. */
export function facet(geo: THREE.BufferGeometry) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.computeVertexNormals();
  if (flat !== geo) geo.dispose();
  return flat;
}

/** A turned profile with a single chamfer at the rims instead of a rounded arc. */
function chamferedCylinder(rb: number, rt: number, h: number, bevel: number, seg: number) {
  const b = Math.min(bevel, rb * 0.5, rt * 0.5, h * 0.45);
  const pts = [new THREE.Vector2(0, 0)];
  if (b > 0.001) {
    pts.push(new THREE.Vector2(rb - b, 0), new THREE.Vector2(rb, b), new THREE.Vector2(rt, h - b), new THREE.Vector2(rt - b, h));
  } else pts.push(new THREE.Vector2(rb, 0), new THREE.Vector2(rt, h));
  pts.push(new THREE.Vector2(0, h));
  // Start half a side round so a flat face, not an edge, points to the front.
  const g = new THREE.LatheGeometry(pts, seg, Math.PI / seg);
  g.translate(0, -h / 2, 0);
  return g;
}

/** A leaf as two planes meeting at a raised midrib, tapering to a point at both ends.
 *  Unit size, like the sphere it replaces; both faces are built so it reads from below. */
function foldedBlade() {
  const stations = 5;
  const mid: THREE.Vector3[] = [], left: THREE.Vector3[] = [], right: THREE.Vector3[] = [];
  for (let i = 0; i < stations; i++) {
    const t = i / (stations - 1);
    const z = t - 0.5;
    const half = 0.5 * Math.sin(Math.PI * t) ** 0.75;
    mid.push(new THREE.Vector3(0, 0.3, z));
    left.push(new THREE.Vector3(-half, -0.2, z));
    right.push(new THREE.Vector3(half, -0.2, z));
  }
  const pos: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); // upper face
    pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z); // underside
  };
  for (let i = 0; i < stations - 1; i++) {
    tri(mid[i], mid[i + 1], left[i + 1]); tri(mid[i], left[i + 1], left[i]);
    tri(mid[i], right[i + 1], mid[i + 1]); tri(mid[i], right[i], right[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // UVs follow x and z, so the leaf texture's vein runs down the midrib.
  const uv: number[] = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] + 0.5, pos[i + 2] + 0.5);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Low-poly geometry for a part, using the caller's cache. Same contract as the classic
 *  geometryFor: the mesh is scaled by `scale` and centred on the part's middle. */
export function lowPolyGeometry(p: Part, cache: Map<string, THREE.BufferGeometry>): { geo: THREE.BufferGeometry; scale: THREE.Vector3 } {
  const [w, h, d] = p.size;
  const smooth = p.role === 'fabric' || p.t === 'glow';
  const shade = (g: THREE.BufferGeometry) => (smooth ? g : facet(g));
  const get = (key: string, make: () => THREE.BufferGeometry) => {
    const k = `lp|${key}|${smooth ? 's' : 'f'}`;
    let g = cache.get(k);
    if (!g) { g = shade(make()); cache.set(k, g); }
    return g;
  };
  const unit = (x = w, y = h, z = d) => new THREE.Vector3(x, y, z);
  switch (p.s) {
    case 'gable':
    case 'box': {
      if (p.s === 'gable' || p.r === 0) {
        if (p.s === 'gable') {
          const geo = get('gable', () => {
            const s = new THREE.Shape();
            s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0, 0.5); s.closePath();
            const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
            g.translate(0, 0, -0.5);
            return g;
          });
          return { geo, scale: unit() };
        }
        return { geo: get('box', () => new THREE.BoxGeometry()), scale: unit() };
      }
      // One broad bevel. Upholstery gets a wider one, since it carries the soft shading.
      const want = (p.r ?? 0.06) * (smooth ? 1.25 : 1);
      const r = Math.max(0.001, Math.min(want, Math.min(w, h, d) / 2 - 0.001));
      const geo = get(`box|${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 1, r));
      return { geo, scale: unit(1, 1, 1) };
    }
    case 'cyl': {
      const taper = p.taper ?? 1;
      // Keep a deliberately square or hexagonal part as authored; otherwise size decides.
      const seg = p.seg && p.seg <= 6 ? p.seg : sidesFor(Math.max(w, d));
      const geo = get(`cyl|${w}|${h}|${taper}|${p.r ?? 0.03}|${seg}`, () => chamferedCylinder(w / 2, (w / 2) * taper, h, p.r ?? 0.03, seg));
      return { geo, scale: unit(1, 1, d / w) };
    }
    case 'sphere': {
      if (p.t === 'leaf') return { geo: get('blade', foldedBlade), scale: unit() };
      const seg = p.seg && p.seg <= 6 ? p.seg : sidesFor(Math.max(w, d));
      const rings = Math.max(4, Math.round(seg * 0.6));
      // Facets sit inside the sphere through their vertices; nudge out so the part keeps its size.
      const out = 1 / Math.cos(Math.PI / seg);
      const geo = get(`sph|${seg}`, () => new THREE.SphereGeometry(0.5 * out, seg, rings, Math.PI / 2 - Math.PI / seg));
      return { geo, scale: unit() };
    }
    case 'cone': {
      const seg = p.seg ?? sidesFor(w);
      return { geo: get(`cone|${seg}`, () => new THREE.ConeGeometry(0.5, 1, seg)), scale: unit() };
    }
    case 'torus': {
      const tube = h / 2;
      const R = w / 2 - tube;
      const seg = Math.min(p.seg ?? 12, sidesFor(w) + 2);
      const geo = get(`tor|${R}|${tube}|${seg}`, () => {
        const g = new THREE.TorusGeometry(R, tube, 5, seg);
        g.rotateX(-Math.PI / 2);
        return g;
      });
      return { geo, scale: unit(1, 1, d / w) };
    }
    case 'capsule': {
      const seg = p.seg ? Math.min(p.seg, 10) : 8;
      return { geo: get(`cap|${seg}`, () => new THREE.CapsuleGeometry(0.5, 1, 2, seg)), scale: unit(w, h / 2, d) };
    }
  }
}
