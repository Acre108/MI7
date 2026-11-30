// What's pinned to a pinboard (shared/post.ts): each letter as a small sheet of lined paper,
// each postcard as its picture, slightly askew, with a pushpin. Postcard pictures are drawn
// here once, for the board and for the post.

import * as THREE from 'three';
import { POSTCARDS, type PinnedNote, type PostcardId } from '../../../shared/post';
import { tone } from './style';

/** Paint a postcard's picture. `colour` maps its colours through the palette in the world. */
export function drawPostcard(canvas: HTMLCanvasElement, id: PostcardId, colour: (hex: string) => string = hex => hex) {
  const card = POSTCARDS[id];
  const w = canvas.width = 160, h = canvas.height = 110;
  const g = canvas.getContext('2d')!;
  g.fillStyle = colour('#fbf7f1');
  g.fillRect(0, 0, w, h);
  const inset = 7, horizon = h * 0.6;
  g.fillStyle = colour(card.sky);
  g.fillRect(inset, inset, w - inset * 2, horizon - inset);
  g.fillStyle = colour(card.ground);
  g.fillRect(inset, horizon, w - inset * 2, h - horizon - inset);
  g.fillStyle = colour(card.accent);
  const dots = (n: number, top: number, bottom: number, r: number) => {
    for (let i = 0; i < n; i++) {
      const x = inset + 8 + ((i * 37) % (w - inset * 2 - 16)), y = top + ((i * 23) % Math.max(1, bottom - top));
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  };
  switch (card.motif) {
    case 'sun': case 'moon':
      g.beginPath(); g.arc(w * 0.72, horizon * 0.45, 13, 0, Math.PI * 2); g.fill();
      if (card.motif === 'moon') { g.fillStyle = colour(card.sky); g.beginPath(); g.arc(w * 0.72 + 6, horizon * 0.45 - 3, 11, 0, Math.PI * 2); g.fill(); }
      break;
    case 'boats':
      for (const x of [0.3, 0.6]) {
        g.beginPath(); g.moveTo(w * x, horizon + 6); g.lineTo(w * x + 16, horizon + 6); g.lineTo(w * x + 12, horizon + 12); g.lineTo(w * x + 4, horizon + 12); g.fill();
        g.beginPath(); g.moveTo(w * x + 8, horizon + 5); g.lineTo(w * x + 8, horizon - 14); g.lineTo(w * x + 17, horizon + 3); g.fill();
      }
      break;
    case 'roofs':
      for (let i = 0; i < 5; i++) {
        const x = inset + 6 + i * 29;
        g.beginPath(); g.moveTo(x, horizon); g.lineTo(x + 12, horizon - 14 - (i % 2) * 6); g.lineTo(x + 24, horizon); g.fill();
      }
      break;
    case 'flowers': dots(14, horizon + 6, h - inset - 4, 2.6); break;
    case 'flakes': dots(16, inset + 4, horizon - 4, 2); break;
  }
}

function paper(note: PinnedNote) {
  const canvas = document.createElement('canvas');
  if (note.card) {
    drawPostcard(canvas, note.card, tone);
  } else {
    canvas.width = 96; canvas.height = 120;
    const g = canvas.getContext('2d')!;
    g.fillStyle = tone('#f7ecd9');
    g.fillRect(0, 0, 96, 120);
    g.fillStyle = tone('#a9b8cc');
    for (let y = 26; y < 112; y += 10) g.fillRect(10, y, 76, 1.5);
    g.fillStyle = tone('#8a6248');
    g.fillRect(10, 10, 46, 5); // a heading's worth of ink
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const PIN_COLOURS = ['#ec9a86', '#a8c79e', '#a9d0ea', '#f6d88a', '#c8b5e6', '#e59aa6'];

/** Put a board's notes on it: up to three across and two down, in pin order. */
export function attachPins(obj: THREE.Group, pins: PinnedNote[] = []) {
  const old = obj.getObjectByName('pins');
  if (old) {
    old.traverse((o) => {
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (mesh.isMesh) { mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); }
    });
    old.removeFromParent();
  }
  if (!pins.length) return;
  const group = new THREE.Group();
  group.name = 'pins';
  pins.slice(0, 6).forEach((note, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const [w, h] = note.card ? [0.4, 0.28] : [0.27, 0.34];
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: paper(note), roughness: 0.9 }));
    const x = (col - 1) * 0.48, y = row === 0 ? 0.71 : 0.3;
    sheet.position.set(x, y, 0.09 + i * 0.001);
    sheet.rotation.z = Math.sin(i * 2.7 + note.sentAt % 7) * 0.08;
    sheet.receiveShadow = true;
    sheet.castShadow = true;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: tone(PIN_COLOURS[i % PIN_COLOURS.length]), roughness: 0.4 }));
    pin.position.set(x, y + h / 2 - 0.04, 0.105);
    group.add(sheet, pin);
  });
  // Clicks on the notes count as clicks on the board.
  group.traverse((o) => { o.userData.ownedGeometry = true; });
  obj.add(group);
}
