// Low-poly part recipes (docs/plan-low-poly-style.md, stage 1). Geometry goes on the
// outline: one bevel on boxes, 6–12 sides on rounds depending on size. Upholstery (role
// 'fabric') and glowing shades keep smooth normals so they turn gently into shadow.
// Everything else is flat-shaded so each plane reads. Natural parts (role 'natural':
// leaves, bark, flowers, fruit, soil) never come here; models.ts keeps them rounded.
//
// Each recipe matches its classic counterpart's size and placement convention, so
// footprints, seat heights and stacking are unchanged.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Part } from '../../../shared/types';
import { kikiEdges, styleRadius } from './style';

/** Side count for a round part of diameter `w`. A stool gets 10, a drawer pull 6. */
export function sidesFor(w: number) {
  const sides = w < 0.12 ? 6 : w < 0.45 ? 8 : w < 1.2 ? 10 : 12;
  return kikiEdges() ? Math.max(5, sides - 3) : sides;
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

/** A unit disc (diameter 1, thickness 1, axis y) for a squashed sphere: straight sides
 *  between a chamfer at each face, set in by a fifth of the radius and a third of the
 *  thickness, so it keeps the sphere's rounded edge in two planes. Scaled to the part. */
function chamferedDisc(seg: number) {
  const pts = [[0, 0], [0.4, 0], [0.5, 0.3], [0.5, 0.7], [0.4, 1], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, seg, Math.PI / seg);
  g.translate(0, -0.5, 0);
  // A polygon is narrower across its flats than its corners; stretch each way to fill the
  // unit box exactly, so the disc covers the part's footprint as the sphere did.
  g.computeBoundingBox();
  const box = g.boundingBox!;
  g.scale(1 / (box.max.x - box.min.x), 1, 1 / (box.max.z - box.min.z));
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
      const want = styleRadius(p.r ?? 0.06) * (smooth ? 1.25 : 1);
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
      if (kikiEdges()) return { geo: get('pointed', () => new THREE.OctahedronGeometry(0.5)), scale: unit() };
      // A hard sphere squashed flat one way (a fan back, a basin, a dish) is really a disc.
      // Faceted as a sphere it splits into uneven slivers, so build a chamfered disc on its
      // thin axis instead: a clean polygon outline with one bevel. Upholstery keeps the
      // soft sphere.
      const thin = [w, h, d].indexOf(Math.min(w, h, d));
      const others = [w, h, d].filter((_, i) => i !== thin);
      if (!smooth && [w, h, d][thin] < 0.4 * Math.min(...others)) {
        const seg = p.seg && p.seg <= 6 ? p.seg : sidesFor(Math.max(...others));
        const geo = get(`disc|${thin}|${seg}`, () => {
          const g = chamferedDisc(seg);
          if (thin === 0) g.rotateZ(Math.PI / 2);
          if (thin === 2) g.rotateX(Math.PI / 2);
          return g;
        });
        return { geo, scale: unit() };
      }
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
