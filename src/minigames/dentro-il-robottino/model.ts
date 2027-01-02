// Il robottino su ruote, 25 cm (qui un'unità sono 10 cm): dodici pezzi veri, in codice. Ogni pezzo ha l'origine
// nel suo posto; colori e superfici stanno sui vertici, così ciascuno costa un disegno solo.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaced } from '../../rendering/surfaces';
import { painted, scatter } from '../shell/stage';
import type { Piece } from './logic';

export type V = readonly [number, number, number];
type Part = THREE.BufferGeometry;

/** Dove sta ogni pezzo nel robottino. */
export const HOME: Readonly<Record<Piece, V>> = {
  coperchio: [0, 0.5, 0],
  'vite-1': [-0.7, 1.125, 0.36],
  'vite-2': [0.68, 1.125, 0.36],
  batteria: [-0.46, 0.65, 0],
  connettore: [0.4, 0.7, 0.42],
  scheda: [0.4, 0.7, 0],
  'vite-3': [0.66, 0.65, 0.28],
  'vite-4': [-0.66, 0.65, 0.28],
  telaio: [0, 0.6, 0],
  motore: [-0.75, 0.42, 0.1],
  ingranaggio: [-0.34, 0.36, 0.28],
  ruota: [-0.34, 0.36, 0.72],
};

const X: V = [0, 0, Math.PI / 2];
const Z: V = [Math.PI / 2, 0, 0];
const STEEL = '#b9bec6';
const BRASS = '#c99a45';
const BLACK = '#17181b';

function bit(shape: Part, color: string, at: V = [0, 0, 0], turn?: V, metal = false): Part {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  if (geometry !== shape) shape.dispose();
  surfaced(geometry, metal ? 'metal' : 'paint');
  if (turn) geometry.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
  geometry.translate(...at);
  const c = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Una scatola smussata; le lamelle sottili restano vive, che tanto non si vede. */
const box = (w: number, h: number, d: number, color: string, at: V, turn?: V, metal = false, seg = 1) => {
  const thin = Math.min(w, h, d);
  const shape =
    thin < 0.04
      ? new THREE.BoxGeometry(w, h, d)
      : new RoundedBoxGeometry(w, h, d, seg, thin * (seg > 1 ? 0.33 : 0.2));
  return bit(shape, color, at, turn, metal);
};
/** Cilindro con l'asse in verticale; `X` lo sdraia lungo x, `Z` lungo z. */
const rod = (r: number, long: number, color: string, at: V, turn?: V, metal = false, sides = 14, top = r) =>
  bit(new THREE.CylinderGeometry(top, r, long, sides), color, at, turn, metal);
const wire = (color: string, radius: number, ...points: V[]) =>
  bit(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
      10,
      radius,
      5,
    ),
    color,
  );

function merge(parts: Part[]): Part {
  const one = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return one;
}

/** Una faccia stampata: scritte, piste, etichette. */
function print(
  width: number,
  height: number,
  w: number,
  d: number,
  draw: (c: CanvasRenderingContext2D) => void,
  shape: Part = new THREE.PlaneGeometry(w, d),
): THREE.Mesh {
  const map = painted(width, height, draw);
  const mesh = new THREE.Mesh(
    shape.rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, roughness: 0.55 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

export interface Model {
  solid: Part;
  prints?: THREE.Mesh[];
}

/** Come appare un pezzo: `variant` 0 è quello giusto, `broken` è quello da cambiare. */
export interface Look {
  variant: number;
  broken: boolean;
  teeth: number;
}
export const teethOf = ({ variant, teeth }: Look): number => teeth + [0, 2, -2][variant]!;
export const spokesOf = (variant: number): number => [5, 3, 7][variant]!;

function screw(): Model {
  return {
    solid: merge([
      rod(0.115, 0.016, '#8a8f96', [0, 0.008, 0], undefined, true, 16),
      rod(0.085, 0.045, STEEL, [0, 0.036, 0], undefined, true, 16, 0.07),
      box(0.11, 0.012, 0.026, BLACK, [0, 0.06, 0]),
      box(0.026, 0.012, 0.11, BLACK, [0, 0.06, 0]),
      rod(0.035, 0.2, '#8a8f96', [0, -0.1, 0], undefined, true, 8),
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        rod(0.052, 0.012, STEEL, [0, -0.04 - i * 0.03, 0], undefined, true, 8, 0.036),
      ),
    ]),
  };
}

function lid(): Model {
  const shell = '#e7dfcf';
  return {
    solid: merge([
      box(2.1, 0.62, 1.26, shell, [0, 0.31, 0], undefined, false, 3),
      box(2.13, 0.07, 1.29, '#3f4a52', [0, 0.045, 0]),
      box(1.02, 0.03, 0.8, '#2f5c66', [-0.02, 0.615, -0.08]),
      ...[0, 1, 2, 3, 4].map((i) => box(0.05, 0.012, 0.46, BLACK, [-0.34 + i * 0.13, 0.634, -0.12])),
      // Le sedi delle viti, svasate.
      ...[-0.7, 0.68].flatMap((x) => [
        rod(0.15, 0.02, '#b7ae9d', [x, 0.615, 0.36], undefined, false, 20),
        rod(0.075, 0.022, BLACK, [x, 0.617, 0.36], undefined, false, 12),
      ]),
      rod(0.09, 0.022, BLACK, [0.74, 0.617, -0.08]),
      // La visiera davanti, le fiancate e l'antenna.
      box(0.09, 0.3, 0.9, '#10161c', [1.025, 0.36, 0], undefined, true),
      ...[-1, 1].map((s) => box(1.5, 0.07, 0.02, '#e8890c', [-0.1, 0.25, s * 0.632])),
      ...[-1, 1].map((s) => box(0.5, 0.16, 0.02, '#c9c1b0', [0.52, 0.42, s * 0.628])),
      rod(0.07, 0.07, '#3f4a52', [-0.8, 0.64, -0.34]),
      rod(0.016, 0.34, STEEL, [-0.8, 0.82, -0.34], undefined, true, 8),
      bit(new THREE.SphereGeometry(0.05, 8, 6), '#e8890c', [-0.8, 1.0, -0.34]),
    ]),
  };
}

/** Gli occhi sulla visiera e la spia sul coperchio: si accendono quando il robottino è in funzione. */
export function eyes(material: THREE.Material): THREE.Mesh {
  const pair = [-0.2, 0.2].map((z) =>
    new THREE.CylinderGeometry(0.085, 0.085, 0.03, 20).rotateZ(Math.PI / 2).translate(1.075, 0.36, z),
  );
  const spot = new THREE.SphereGeometry(0.06, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  return new THREE.Mesh(merge([...pair, spot.translate(0.74, 0.628, -0.08)]), material);
}

function battery({ broken }: Look): Model {
  /** La batteria gonfia ha la pancia. */
  const swell = (geometry: Part): Part => {
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) / 0.36;
      const v = at.getZ(i) / 0.41;
      if (broken && at.getY(i) > 0.08)
        at.setY(i, at.getY(i) + 0.17 * Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v));
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  const pack = new RoundedBoxGeometry(0.7, 0.2, 0.8, 3, 0.06).translate(0, 0.1, 0);
  const label = print(
    256,
    256,
    0.54,
    0.58,
    (c) => {
      c.fillStyle = '#e9e4d6';
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#1f3d57';
      c.fillRect(0, 0, 256, 62);
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.font = 'bold 38px sans-serif';
      c.fillText('Li-ion 2S', 128, 44);
      c.fillStyle = '#1b1b1b';
      c.font = 'bold 66px sans-serif';
      c.fillText('7,4 V', 128, 140);
      c.font = '30px sans-serif';
      c.fillText('2200 mAh', 128, 186);
      c.font = 'bold 44px sans-serif';
      c.fillText('+', 40, 234);
      c.fillText('−', 216, 234);
      if (broken) {
        const stain = c.createRadialGradient(150, 110, 5, 140, 120, 130);
        stain.addColorStop(0, 'rgba(105,55,10,0.9)');
        stain.addColorStop(0.6, 'rgba(160,95,20,0.45)');
        stain.addColorStop(1, 'rgba(160,95,20,0)');
        c.fillStyle = stain;
        c.fillRect(0, 0, 256, 256);
      }
    },
    new THREE.PlaneGeometry(0.54, 0.58, 6, 6),
  );
  // La stampa segue la faccia di sopra, pancia compresa.
  label.geometry.translate(0, 0.203, 0);
  swell(label.geometry);
  return {
    solid: merge([
      bit(swell(pack), broken ? '#5f6658' : '#2b6a78'),
      box(0.64, 0.12, 0.04, '#1d2226', [0, 0.09, 0.4]),
      wire('#c8372d', 0.022, [0.16, 0.14, -0.4], [0.18, 0.2, -0.5], [0.33, 0.1, -0.47]),
      wire(BLACK, 0.022, [0.06, 0.14, -0.4], [0.1, 0.22, -0.53], [0.33, 0.07, -0.51]),
      box(0.1, 0.08, 0.12, '#e2a51c', [0.35, 0.08, -0.48]),
    ]),
    prints: [label],
  };
}

function board({ variant, broken }: Look): Model {
  const chip = (x: number, z: number, w: number, d: number): Part[] => [
    box(w, 0.07, d, broken && w > 0.25 ? '#2a1a10' : BLACK, [x, 0.08, z]),
    ...[-1, 1].flatMap((s) =>
      [-0.3, -0.1, 0.1, 0.3].map((k) =>
        box(0.06, 0.012, 0.025, STEEL, [x + s * (w / 2 + 0.022), 0.05, z + k * d], undefined, true),
      ),
    ),
  ];
  const cap = (x: number, z: number, r: number, color: string): Part[] => [
    rod(r, 0.13, color, [x, 0.108, z]),
    rod(r * 0.85, 0.012, STEEL, [x, 0.178, z], undefined, true),
  ];
  const blue = '#1f4a8c';
  const parts = [
    () => [chip(-0.12, 0.02, 0.3, 0.3), cap(0.24, -0.25, 0.075, blue), cap(0.25, 0.02, 0.075, blue)],
    () => [chip(0.14, 0.02, 0.3, 0.3), ...[-0.25, -0.03, 0.19].map((z) => cap(-0.25, z, 0.07, BLACK))],
    () => [chip(-0.2, -0.1, 0.17, 0.2), chip(0.14, 0.12, 0.17, 0.2), cap(0.22, -0.24, 0.11, '#7a2b26')],
  ][variant]!().flat(2);
  const top = print(256, 256, 0.84, 0.84, (c) => {
    c.fillStyle = variant === 2 ? '#1c6a58' : '#1d6b39';
    c.fillRect(0, 0, 256, 256);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(190,240,190,0.28)';
    for (let i = 0; i < 26; i++) {
      const x = scatter(i + variant * 40) * 256;
      const y = scatter(i + 90) * 256;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 30, y + 30 * (i % 2 ? 1 : -1));
      c.lineTo(x + 90, y + 30 * (i % 2 ? 1 : -1));
      c.stroke();
      c.fillStyle = '#d8b35a';
      c.fillRect(x - 3, y - 3, 7, 7);
    }
    c.fillStyle = '#d8b35a';
    for (const x of [16, 240])
      for (const y of [16, 240]) {
        c.beginPath();
        c.arc(x, y, 12, 0, 7);
        c.fill();
      }
    c.fillStyle = '#eef4ea';
    c.font = 'bold 20px monospace';
    c.fillText(['C1 C2', 'C1 C2 C3', 'U1 U2'][variant]!, 70, 244);
    if (broken) {
      const burn = c.createRadialGradient(70, 200, 4, 80, 190, 95);
      burn.addColorStop(0, '#0a0502');
      burn.addColorStop(0.45, 'rgba(25,12,4,0.92)');
      burn.addColorStop(0.75, 'rgba(120,70,15,0.7)');
      burn.addColorStop(1, 'rgba(120,70,15,0)');
      c.fillStyle = burn;
      c.fillRect(0, 60, 220, 196);
    }
  });
  top.geometry.translate(0, 0.0415, 0);
  return {
    solid: merge([
      box(0.86, 0.04, 0.86, '#154d2a', [0, 0.02, 0]),
      ...parts,
      box(0.5, 0.05, 0.08, variant === 2 ? '#d9d5c8' : BLACK, [0, 0.065, -0.37]),
      ...[-3, -2, -1, 0, 1, 2, 3].map((i) =>
        box(0.018, 0.09, 0.018, BRASS, [i * 0.065, 0.1, -0.37], undefined, true),
      ),
      box(0.07, 0.035, 0.045, broken ? '#3a2a20' : '#e8f0d0', [-0.3, 0.058, 0.27]),
      box(0.16, 0.06, 0.09, STEEL, [0.08, 0.07, 0.3], undefined, true),
    ]),
    prints: [top],
  };
}

function plug(): Model {
  return {
    solid: merge([
      box(0.28, 0.12, 0.14, '#ece8dc', [0, 0.04, 0]),
      box(0.1, 0.03, 0.12, '#cfc9ba', [0, 0.11, -0.01]),
      box(0.24, 0.05, 0.05, BLACK, [0, 0.03, -0.08]),
      wire('#c8372d', 0.022, [-0.08, 0.04, 0.06], [-0.1, 0.06, 0.15], [-0.08, -0.22, 0.16]),
      wire('#e2a51c', 0.022, [0, 0.04, 0.06], [0.01, 0.07, 0.17], [0.02, -0.22, 0.16]),
      wire('#2f6fd0', 0.022, [0.08, 0.04, 0.06], [0.11, 0.06, 0.15], [0.12, -0.22, 0.16]),
    ]),
  };
}

function frame(): Model {
  const plate = '#55606c';
  return {
    solid: merge([
      box(1.86, 0.05, 1.08, plate, [0, 0.025, 0], undefined, true),
      ...[-1, 1].map((s) => box(1.86, 0.09, 0.045, '#3d4651', [0, 0.055, s * 0.53], undefined, true)),
      ...[-0.91, -0.02, 0.91].map((x) => box(0.04, 0.035, 1.02, '#3d4651', [x, 0.062, 0], undefined, true)),
      ...[0.04, 0.76].flatMap((x) =>
        [-0.36, 0.36].map((z) => rod(0.042, 0.05, BRASS, [x, 0.075, z], undefined, true, 6)),
      ),
      ...[-0.8, -0.12].map((x) => box(0.035, 0.07, 0.6, '#c8cdd3', [x, 0.08, -0.08], undefined, true)),
      // Le asole per i cavi e le sedi delle due viti.
      ...[-0.52, -0.32].map((x) => box(0.09, 0.006, 0.4, BLACK, [x, 0.052, -0.1])),
      ...[-0.66, 0.66].map((x) => rod(0.13, 0.012, '#252b32', [x, 0.054, 0.28], undefined, true, 20)),
    ]),
  };
}

function motor({ variant, broken }: Look): Model {
  const r = [0.165, 0.13, 0.17][variant]!;
  const long = [0.34, 0.44, 0.24][variant]!;
  const can = ['#c3c8ce', '#b0b6bd', '#d2a648'][variant]!;
  const cap = [BLACK, '#ece8dc', '#b3342b'][variant]!;
  const end = -long / 2;
  return {
    solid: merge([
      bit(new THREE.CylinderGeometry(r, r, long, 22).scale(1, 1, 0.86), can, [0, 0, 0], X, true),
      ...[-0.25, 0.25].map((k) =>
        rod(r * 1.02, 0.018, '#6c737b', [k * long, 0, 0], X, true, 22).scale(1, 1, 0.9),
      ),
      rod(r * 0.96, 0.07, cap, [end - 0.035, 0, 0], X, false, 20),
      rod(0.06, 0.04, STEEL, [long / 2 + 0.02, 0, 0], X, true),
      rod(0.022, 0.13, STEEL, [long / 2 + 0.07, 0, 0], X, true, 8),
      rod(0.055, 0.07, BRASS, [long / 2 + 0.1, 0, 0], X, true, 12),
      ...Array.from({ length: 8 }, (_, i) =>
        box(0.07, 0.02, 0.022, BRASS, [long / 2 + 0.1, 0.06, 0], undefined, true).rotateX((i * Math.PI) / 4),
      ),
      ...[-0.07, 0.07].map((z) => box(0.05, 0.05, 0.022, BRASS, [end - 0.08, 0.04, z], undefined, true)),
      wire(BLACK, 0.022, [end - 0.09, 0.04, -0.07], [end - 0.17, 0, -0.12], [end - 0.08, -0.2, -0.16]),
      ...(broken
        ? [
            // Il filo rosso staccato, col rame scoperto per aria.
            wire(
              '#c8372d',
              0.026,
              [end - 0.04, -0.2, 0.18],
              [end - 0.2, 0.08, 0.24],
              [end - 0.08, 0.27, 0.2],
            ),
            wire(
              '#d98a4a',
              0.012,
              [end - 0.08, 0.27, 0.2],
              [end - 0.03, 0.31, 0.19],
              [end + 0.03, 0.3, 0.22],
            ),
          ]
        : [
            wire('#c8372d', 0.026, [end - 0.09, 0.04, 0.07], [end - 0.17, 0, 0.14], [end - 0.08, -0.2, 0.17]),
          ]),
    ]),
  };
}

function gear(look: Look): Model {
  const n = teethOf(look);
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    // Il dente mancante sta in alto, dove si vede.
    const tip = look.broken && i === Math.round(n / 4) ? 0.17 : 0.25;
    for (const [k, radius] of [
      [0, 0.18],
      [0.24, tip],
      [0.52, tip],
      [0.76, 0.18],
    ] as const) {
      const a = (i + k - 0.38) * step;
      shape[i || k ? 'lineTo' : 'moveTo'](Math.cos(a) * radius, Math.sin(a) * radius);
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    shape.holes.push(new THREE.Path().absarc(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.035, 0, 7, true));
  }
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    bevelSegments: 1,
    curveSegments: 3,
  }).translate(0, 0, -0.035);
  // Dove il dente si è spezzato resta il segno scuro.
  const snapped = Math.round(n / 4) * step;
  return {
    solid: merge([
      ...(look.broken ? [box(0.022, 0.1, 0.082, '#7a4a22', [0.176, 0, 0]).rotateZ(snapped)] : []),
      bit(body, '#f0e4c2'),
      rod(0.066, 0.14, BRASS, [0, 0, 0], Z, true, 16),
      rod(0.028, 0.144, BLACK, [0, 0, 0], Z, false, 8),
    ]),
  };
}

function wheel({ variant, broken }: Look): Model {
  const ring = (points: [number, number][], color: string, metal = false) =>
    bit(
      new THREE.LatheGeometry(
        points.map((p) => new THREE.Vector2(...p)),
        20,
      ),
      color,
      [0, 0, 0],
      Z,
      metal,
    );
  const spokes = spokesOf(variant);
  const parts = [
    ring(
      [
        [0.255, -0.09],
        [0.32, -0.11],
        [0.35, -0.08],
        [0.35, 0.08],
        [0.32, 0.11],
        [0.255, 0.09],
        [0.255, -0.09],
      ],
      '#232428',
    ),
    ring(
      [
        [0.2, -0.07],
        [0.262, -0.085],
        [0.262, 0.085],
        [0.2, 0.07],
        [0.2, -0.07],
      ],
      '#e3ddcd',
    ),
    ...Array.from({ length: 22 }, (_, i) => i)
      // Alla ruota crepata manca un pezzo di battistrada.
      .filter((i) => !broken || i < 3 || i > 6)
      .map((i) => box(0.045, 0.03, 0.17, '#1a1b1e', [0, 0.36, 0]).rotateZ((i * Math.PI * 2) / 22)),
    ...Array.from({ length: spokes }, (_, i) =>
      box(0.055, broken && i === 1 ? 0.07 : 0.19, 0.05, '#e3ddcd', [
        0,
        broken && i === 1 ? 0.17 : 0.11,
        0.02,
      ]).rotateZ((i * Math.PI * 2) / spokes),
    ),
    rod(0.075, 0.13, '#9aa0a8', [0, 0, 0.02], Z, true, 18),
    rod(0.04, 0.17, BRASS, [0, 0, 0.03], Z, true, 6),
  ];
  if (broken)
    for (const [x, y, turn] of [
      [0.115, 0.2, 0.5],
      [0.16, 0.25, -0.6],
      [0.15, 0.305, 0.4],
    ] as const)
      parts.push(box(0.018, 0.09, 0.016, '#2a0d05', [x, y, 0.098], [0, 0, turn]));
  return { solid: merge(parts) };
}

const MAKE: Readonly<Record<Piece, (look: Look) => Model>> = {
  coperchio: lid,
  'vite-1': screw,
  'vite-2': screw,
  batteria: battery,
  connettore: plug,
  scheda: board,
  'vite-3': screw,
  'vite-4': screw,
  telaio: frame,
  motore: motor,
  ingranaggio: gear,
  ruota: wheel,
};

export const model = (piece: Piece, look: Look): Model => MAKE[piece](look);

/** La base, che non si smonta: vasca, asse, l'altra ruota, la rotellina davanti. */
export function base(): Part {
  const tub = '#454d57';
  const wall = (w: number, h: number, d: number, x: number, z: number) =>
    box(w, h, d, tub, [x, 0.24 + h / 2, z]);
  const far = wheel({ variant: 0, broken: false, teeth: 0 }).solid;
  far.rotateY(Math.PI).translate(-0.34, 0.36, -0.72);
  return merge([
    box(2.08, 0.08, 1.18, '#333a43', [0, 0.22, 0]),
    wall(2.08, 0.26, 0.07, 0, -0.57),
    // I varchi per l'asse e per il motore.
    wall(0.42, 0.26, 0.07, -0.83, 0.57),
    wall(1.08, 0.26, 0.07, 0.5, 0.57),
    wall(0.07, 0.26, 1.14, 1.01, 0),
    wall(0.07, 0.26, 0.42, -1.01, -0.36),
    wall(0.07, 0.26, 0.3, -1.01, 0.42),
    box(0.1, 0.17, 1.22, '#1d1f23', [1.09, 0.3, 0]),
    ...[-0.3, 0.3].map((z) => rod(0.055, 0.04, '#0f2630', [1.145, 0.31, z], X, true)),
    rod(0.032, 1.0, STEEL, [-0.34, 0.36, -0.22], Z, true, 8),
    rod(0.1, 0.09, tub, [0.72, 0.17, 0]),
    bit(new THREE.SphereGeometry(0.085, 10, 6), STEEL, [0.72, 0.085, 0], undefined, true),
    box(0.3, 0.12, 0.3, '#2a2f36', [-0.76, 0.28, 0.1]),
    box(0.4, 0.03, 0.6, '#1d5c33', [0.45, 0.285, -0.14]),
    box(0.14, 0.09, 0.14, BLACK, [0.52, 0.34, -0.22]),
    box(0.24, 0.1, 0.08, '#ece8dc', [0.42, 0.43, 0.56]),
    wire('#e2a51c', 0.02, [0.35, 0.4, 0.5], [0.25, 0.32, 0.2], [0.4, 0.31, -0.1]),
    wire('#c8372d', 0.02, [0.3, 0.3, -0.3], [-0.1, 0.34, -0.4], [-0.75, 0.3, -0.25]),
    far,
  ]);
}
