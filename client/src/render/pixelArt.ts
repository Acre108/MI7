import * as THREE from 'three';
import { ART_PALETTE, ART_SIZE, type PixelArt } from '../../../shared/creative';

const PALETTE_RGB = ART_PALETTE.map(([, hex]) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));

/** Draws the whole image in one write: this runs on every pointer move while drawing. */
export function paintPixels(canvas: HTMLCanvasElement, art: Pick<PixelArt, 'kind' | 'pixels'>, repeat = 1) {
  const size = ART_SIZE[art.kind];
  const side = size * repeat;
  if (canvas.width !== side) canvas.width = canvas.height = side;
  const image = new ImageData(side, side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const [r, g, b] = PALETTE_RGB[parseInt(art.pixels[(y % size) * size + x % size], 16)] ?? PALETTE_RGB[0];
      const i = (y * side + x) * 4;
      image.data[i] = r; image.data[i + 1] = g; image.data[i + 2] = b; image.data[i + 3] = 255;
    }
  }
  canvas.getContext('2d')!.putImageData(image, 0, 0);
}

export const hiddenArt = new Set<string>();

export function attachPixelArt(obj: THREE.Group, art?: PixelArt) {
  const old = obj.getObjectByName('pixel-art') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | undefined;
  if (old) {
    old.geometry.dispose();
    old.material.map?.dispose();
    old.material.dispose();
    old.removeFromParent();
  }
  if (!art || hiddenArt.has(art.revision)) return;
  const rug = art.kind === 'pattern';
  const canvas = document.createElement('canvas');
  paintPixels(canvas, art, rug ? 3 : 1);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestMipmapLinearFilter;
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(rug ? 1.74 : 0.7, rug ? 1.74 : 0.7),
    new THREE.MeshStandardMaterial({ map, roughness: 1 }));
  surface.name = 'pixel-art';
  surface.userData.ownedGeometry = true;
  surface.userData.ownedArt = true;
  surface.receiveShadow = true;
  if (rug) {
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.051;
  } else surface.position.set(0, 0.5, 0.134);
  obj.children[0].add(surface);
}
