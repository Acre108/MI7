import type { FurnitureDef, Part } from '../types';
import { B, C, S } from './parts';

// Flat-painted architectural pieces share one vertex-coloured mesh per building.
const cream = '#fff0d3', slate = '#4e626b', glass = '#8cb5ba', brick = '#b46a54';
const box = (size: Part['size'], at: Part['at'], c: string): Part => B(size, at, c, { r: 0 });
function fixture(id: string, name: string, size: FurnitureDef['size'], height: number, parts: Part[]): FurnitureDef {
  return { id, name, desc: name, size, height, parts, theme: 'fixtures', kind: 'floor', price: null, batchParts: true };
}

function windowBay(x: number, y: number, w: number, h: number): Part[] {
  return [
    box([w + 0.16, h + 0.16, 0.10], [x, y - 0.08, 1.81], cream),
    box([w, h, 0.10], [x, y, 1.87], glass),
    box([0.055, h, 0.05], [x, y, 1.94], cream),
    box([w, 0.055, 0.05], [x, y + h * 0.62, 1.94], cream),
    box([w + 0.26, 0.09, 0.28], [x, y - 0.14, 1.87], slate),
  ];
}

function house(id: string, name: string, plaster: string, trim: string, roof: string, sign?: string) {
  const h = sign ? 3.35 : 2.85;
  const parts: Part[] = [
    box([4.72, h, 3.6], [0, 0, 0], plaster),
    box([4.8, 0.18, 3.68], [0, 0, 0], slate),
    { s: 'gable', size: [5, 1.3, 3.95], at: [0, h, 0], c: roof },
    box([0.36, 1.25, 0.38], [1.52, h + 0.47, -0.9], brick),
    box([0.46, 0.11, 0.48], [1.52, h + 1.65, -0.9], cream),
    box([0.80, 1.45, 0.1], [1.25, 0.15, 1.86], trim),
    box([0.54, 0.56, 0.04], [1.25, 0.88, 1.93], glass),
    box([1.0, 0.14, 0.48], [1.25, 0, 1.78], '#cfbe9f'),
    ...windowBay(-0.88, 0.57, sign ? 2.15 : 1.36, 0.93),
    ...windowBay(-1.22, h - 0.89, 0.70, 0.65),
    ...windowBay(1.22, h - 0.89, 0.70, 0.65),
  ];
  if (sign) {
    parts.push({ ...box([4.38, 0.44, 0.12], [0, 1.88, 1.88], trim), lettering: sign });
    for (let i = 0; i < 9; i++) {
      const x = -1.88 + i * 0.47, c = i % 2 ? cream : trim;
      parts.push(B([0.475, 0.09, 0.67], [x, 1.68, 2.13], c, { r: 0, rot: [14, 0, 0] }),
        box([0.475, 0.13, 0.06], [x, 1.54, 2.44], c));
    }
  } else {
    for (const x of [-1.85, 0.1]) parts.push(box([0.33, 1.12, 0.08], [x, 0.48, 1.87], trim));
  }
  return fixture(id, name, [5, 5], h + 1.76, parts);
}

export const villageFurniture: FurnitureDef[] = [
  house('lane-bakery', 'Hearth Bakery', '#edb580', '#a84939', '#984f41', 'HEARTH BAKERY'),
  house('lane-books', 'Finch Books', '#bed0ca', '#315c60', slate, 'FINCH BOOKS'),
  house('lane-pottery', 'Clay & Kiln', '#e5c69e', '#785045', '#697982', 'CLAY & KILN'),
  house('lane-florist', 'Wild Stem', '#e9bbae', '#587443', '#8b604e', 'WILD STEM'),
  house('lane-cottage', 'Sage Cottage', '#eeddb9', '#74958b', '#6c7781'),
  fixture('lane-clockhouse', 'Market Clock', [4, 4], 6.2, [
    box([3.75, 2.85, 3.65], [0, 0, 0], '#cc977d'),
    { s: 'gable', size: [4, 1.0, 3.95], at: [0, 2.85, 0], c: slate },
    box([1.35, 2.23, 1.3], [0, 3.02, 0.18], cream),
    { s: 'cone', size: [2.35, 1.05, 2.35], at: [0, 5.15, 0.18], c: '#648c83', seg: 4, rot: [0, 45, 0] },
    C([1.03, 0.075, 1.03], [0, 4.55, 0.87], slate, { rot: [90, 0, 0], r: 0 }),
    C([0.88, 0.075, 0.88], [0, 4.55, 0.92], cream, { rot: [90, 0, 0], r: 0 }),
    box([0.048, 0.32, 0.05], [0, 4.59, 0.99], slate),
    B([0.24, 0.05, 0.05], [0.09, 4.52, 0.99], slate, { r: 0, rot: [0, 0, -28] }),
    ...windowBay(-1.05, 0.75, 0.78, 1.15), ...windowBay(1.05, 0.75, 0.78, 1.15),
    box([0.78, 1.65, 0.1], [0, 0, 1.88], '#4d7771'),
  ]),
  fixture('lane-postbox', 'Pillar Box', [1, 1], 1.28, [
    C([0.48, 1.08, 0.48], [0, 0, 0], '#ad4038'), C([0.56, 0.16, 0.56], [0, 0, 0], slate),
    S([0.56, 0.24, 0.56], [0, 0.99, 0], '#c55445'), box([0.26, 0.055, 0.035], [0, 0.86, 0.24], slate),
    box([0.17, 0.20, 0.03], [0, 0.48, 0.24], cream),
  ]),
  fixture('lane-stall', 'Orchard Stall', [3, 2], 2.1, [
    box([2.72, 0.74, 1.45], [0, 0, 0], '#a27350'),
    ...[-1.22, 1.22].flatMap(x => [-0.65, 0.65].map(z => box([0.09, 1.98, 0.09], [x, 0, z], '#825d42'))),
    ...[-1, 0, 1].map((x, i) => box([0.89, 0.19, 1.15], [x * 0.86, 0.74, 0], ['#dc9150', '#a5ab60', '#c56350'][i])),
    ...Array.from({ length: 7 }, (_, i) => box([0.42, 0.16, 1.94], [(i - 3) * 0.42, 1.97, 0], i % 2 ? cream : '#bd7356')),
  ]),
];
