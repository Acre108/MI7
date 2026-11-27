// Catalogue and inventory thumbnails, rendered once per item and style with a small
// offscreen renderer and cached as data URLs.

import * as THREE from 'three';
import { FURNITURE } from '../../../shared/catalogue';
import { PETS } from '../../../shared/pets';
import { petModel } from './pets';
import { buildUmbrella } from './avatar';
import { UMBRELLAS } from '../../../shared/clothing';
import { buildFurniture } from './models';
import { illustrative, lightBalance, styleKey } from './style';
import { materialCanvas } from './textures';

let renderer: THREE.WebGLRenderer | null = null;
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
const cache = new Map<string, string>();
const queue: { id: string; kind: 'material' | 'furniture'; resolve: (url: string) => void; signal?: AbortSignal }[] = [];
let busy = false;

const thumbnailKey = (kind: 'material' | 'furniture', id: string) => `${kind}:${id}:${styleKey()}`;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(160, 160);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  sun.position.set(3, 6, 5);
  scene.add(hemi, sun);
}

function render(id: string): string {
  if (!renderer) setup();
  const balance = lightBalance();
  const painted = illustrative();
  hemi.color.set(painted ? balance.sky : '#fff6e8');
  hemi.groundColor.set(painted ? balance.ground : '#d9bfa3');
  hemi.intensity = 2.2 * (painted ? balance.hemi : 1);
  sun.color.set(painted ? balance.sunColor : '#fff0d6');
  sun.intensity = 1.8 * (painted ? balance.sun : 1);
  renderer!.toneMappingExposure = painted ? balance.exposure : 1;
  const def = FURNITURE[id];
  // Umbrellas share the furniture thumbnails: an open one, shaft and all.
  const umbrella = UMBRELLAS.find((g) => g.id === id);
  if (!def && !PETS.has(id) && !umbrella) return '';
  const model = umbrella ? buildUmbrella(umbrella).root : PETS.has(id) ? petModel(id) : buildFurniture(def, { noHalo: true });
  if (def?.kind === 'wall') model.rotation.y = -Math.PI / 5;
  // Seen from the side, a little from above and tipped, so the canopy and the handle both show.
  if (umbrella) model.rotation.set(0.15, 0, -0.3);
  scene.add(model);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const r = Math.max(size.x, size.y, size.z) * 0.72 + 0.05;
  camera.left = -r; camera.right = r; camera.top = r; camera.bottom = -r;
  const dir = def?.kind === 'wall' ? new THREE.Vector3(0.2, 0.25, 1) : umbrella ? new THREE.Vector3(0.3, 0.45, 1) : new THREE.Vector3(1, 0.85, 1);
  camera.position.copy(centre).addScaledVector(dir.normalize(), 20);
  camera.lookAt(centre);
  camera.updateProjectionMatrix();
  renderer!.render(scene, camera);
  const url = renderer!.domElement.toDataURL('image/png');
  scene.remove(model);
  return url;
}

function pump() {
  if (busy) return;
  busy = true;
  const step = () => {
    const start = performance.now();
    while (queue.length && performance.now() - start < 12) {
      const job = queue.shift()!;
      if (job.signal?.aborted) { job.resolve(''); continue; }
      const key = thumbnailKey(job.kind, job.id);
      let url = cache.get(key);
      if (!url) {
        url = job.kind === 'material' ? swatch(job.id) : render(job.id);
        cache.set(key, url);
      }
      job.resolve(url);
    }
    if (queue.length) requestAnimationFrame(step); else busy = false;
  };
  requestAnimationFrame(step);
}

export function thumbnail(id: string, signal?: AbortSignal, kind: 'material' | 'furniture' = 'furniture'): Promise<string> {
  const hit = cache.get(thumbnailKey(kind, id));
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => { queue.push({ kind, id, resolve, signal }); pump(); });
}

/** Fill an <img> with an item thumbnail as soon as it's ready. */
export function thumbInto(img: HTMLImageElement, id: string, signal?: AbortSignal, kind: 'material' | 'furniture' = 'furniture') {
  if (kind === 'furniture') img.alt = FURNITURE[id]?.name ?? PETS.get(id)?.name ?? UMBRELLAS.find((g) => g.id === id)?.name ?? id;
  thumbnail(id, signal, kind).then((url) => {
    if (!url || signal?.aborted) return;
    img.src = url;
    img.classList.add('ready');
  });
}

/** Only queue catalogue models within a row of the scrollable modal. */
export function observeThumbnails(root: HTMLElement) {
  const controller = new AbortController();
  const load = (img: HTMLImageElement) => {
    if (img.dataset.material) thumbInto(img, img.dataset.material, controller.signal, 'material');
    else thumbInto(img, img.dataset.furniture!, controller.signal);
  };
  const observer = new IntersectionObserver((entries) => {
    if (controller.signal.aborted) return;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const img = entry.target as HTMLImageElement;
      observer.unobserve(img);
      load(img);
    }
  }, { root, rootMargin: '160px 0px' });
  // At the top, the first card can start in the next frame, before observer delivery.
  const first = root.scrollTop === 0 ? root.querySelector('.shop-card img[data-furniture], .shop-card img[data-material]') : null;
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-furniture], img[data-material]')) {
    if (img === first) load(img);
    else observer.observe(img);
  }
  return () => { observer.disconnect(); controller.abort(); };
}

export function swatch(materialId: string): string {
  const key = thumbnailKey('material', materialId);
  let s = cache.get(key);
  if (!s) { s = materialCanvas(materialId).toDataURL('image/png'); cache.set(key, s); }
  return s;
}
