// I fianchi e il retro del garage: pannelli di cemento, finestre accese, serranda di servizio,
// pannello a circuito al neon, impianti, pluviali e lampade da parete.

import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  Mesh,
  PlaneGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { ALU, CONCRETE, CYAN, NAVY, ORANGE, type FacadeBatches } from './facade-kit';
import { Batch, C, merge, random } from './kit';
import { onPhone } from './phone';

/** Luce a terra ai piedi di una lampada da parete: punto sul muro, verso e misure. */
export interface Pool {
  x: number;
  z: number;
  turn: number;
  w: number;
  d: number;
}

/** Piani dei muri (x o z) del corpo dell'edificio. */
const SIDE_X = 13;
const BACK_Z = -29;
const SIDE_FRONT = -19.14;
const HEIGHT = 4.6;
const PLINTH = 0.5;

/** Rettangolo di muro in coordinate proprie: u lungo il muro, y in su. */
type Hole = readonly [u0: number, u1: number, y0: number, y1: number];

interface Kit {
  solid: Batch;
  glow: Batch;
  batches: FacadeBatches;
  pools: Pool[];
  /** I fondi delle stanze: restano a parte perché `Batch` riscriverebbe il ritaglio del dipinto. */
  rooms: BufferGeometry[];
}

/** Un muro con normale (nx, nz): tutto si posa con u lungo il muro e `out` in fuori. */
function wall(x: number, z: number, nx: number, nz: number) {
  const turn = Math.atan2(nx, nz);
  const at = (u: number, out: number): [number, number] => [x + nz * u + nx * out, z - nx * u + nz * out];
  const put = (batch: Batch, geometry: BufferGeometry, color: string, u: number, y: number, out: number) => {
    const [px, pz] = at(u, out);
    batch.add(geometry, color, px, y, pz, turn);
  };
  const box = (
    batch: Batch,
    w: number,
    h: number,
    d: number,
    color: string,
    u: number,
    y: number,
    out: number,
  ) => put(batch, new BoxGeometry(w, h, d), color, u, y, out);
  /** Solo la faccia in vista: per ciò che sta piatto sul muro, due triangoli invece di dodici. */
  const flat = (batch: Batch, w: number, h: number, color: string, u: number, y: number, out: number) =>
    put(batch, new PlaneGeometry(w, h), color, u, y, out);
  return { turn, at, put, box, flat };
}

type Wall = ReturnType<typeof wall>;

/** Zoccolo di pietra e pannelli, lasciando liberi i vani. */
function cladding(kit: Kit, face: Wall, half: number, holes: readonly Hole[], seed: number): void {
  const rand = random(seed);
  const cuts = [-half, half, ...holes.flatMap(([u0, u1]) => [u0, u1])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [u0, u1] = [cuts[i]!, cuts[i + 1]!];
    if (u1 - u0 < 0.05) continue;
    const middle = (u0 + u1) / 2;
    const covering = holes.filter((h) => h[0] < middle && h[1] > middle).sort((a, b) => a[2] - b[2]);
    const spans: [number, number][] = [];
    let from = 0;
    for (const [, , y0, y1] of covering) {
      if (y0 > from) spans.push([from, y0]);
      from = y1;
    }
    spans.push([from, HEIGHT]);
    const columns = Math.max(1, Math.round((u1 - u0) / 1.9));
    const w = (u1 - u0) / columns;
    for (const [y0, y1] of spans) {
      const base = Math.max(y0, PLINTH);
      if (y0 < PLINTH) {
        const top = Math.min(y1, PLINTH);
        face.box(kit.solid, u1 - u0, top - y0, 0.14, '#8d8578', middle, (y0 + top) / 2, 0.07);
      }
      if (y1 <= base) continue;
      face.box(kit.solid, u1 - u0, y1 - base, 0.012, '#6c655a', middle, (base + y1) / 2, 0.006);
      const rows = Math.max(1, Math.round((y1 - base) / 1.4));
      const h = (y1 - base) / rows;
      for (let c = 0; c < columns; c++)
        for (let r = 0; r < rows; r++) {
          const tone = CONCRETE[Math.floor(rand() * CONCRETE.length)]!;
          face.flat(kit.solid, w - 0.025, h - 0.025, tone, u0 + w * (c + 0.5), base + h * (r + 0.5), 0.06);
        }
    }
  }
}

/** Finestra a nastro con la stanza dipinta dietro, davanzale di pietra e cappello con la striscia di luce. */
function window(kit: Kit, face: Wall, u: number, width: number, y: number, h: number, from: number): void {
  const inside = new PlaneGeometry(width, h);
  const uv = inside.getAttribute('uv');
  const span = Math.min(1 - from, ((width / h) * 384 * 0.9) / 1024);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, from + uv.getX(i) * span, 0.05 + uv.getY(i) * 0.9);
  const tone = new Color('#f2d2a6');
  const colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) colors.set([tone.r, tone.g, tone.b], i * 3);
  inside.setAttribute('color', new BufferAttribute(colors, 3));
  const [x, z] = face.at(u, 0.016);
  kit.rooms.push(inside.rotateY(face.turn).translate(x, y + h / 2, z));
  face.put(kit.batches.pane, new PlaneGeometry(width, h), '#2a4a68', u, y + h / 2, 0.035);
  const { metal } = kit.batches;
  const modules = Math.round(width / 1.3);
  for (let i = 0; i <= modules; i++)
    face.box(metal, 0.06, h, 0.1, ALU, u - width / 2 + (width * i) / modules, y + h / 2, 0.05);
  face.box(metal, width, 0.05, 0.08, ALU, u, y + h * 0.74, 0.05);
  face.box(kit.solid, width + 0.18, 0.09, 0.2, CONCRETE[2], u, y - 0.04, 0.1);
  face.box(metal, width + 0.2, 0.1, 0.24, NAVY, u, y + h + 0.05, 0.12);
  face.box(kit.glow, width - 0.3, 0.025, 0.03, '#c99c66', u, y + h - 0.01, 0.12);
}

/** Lampada da parete: piastra, cappuccio, diffusore e la sua luce a terra. */
function lamp(kit: Kit, face: Wall, u: number, y: number): void {
  face.box(kit.batches.metal, 0.16, 0.32, 0.05, NAVY, u, y + 0.08, 0.09);
  face.box(kit.batches.metal, 0.4, 0.08, 0.2, NAVY, u, y + 0.2, 0.17);
  face.box(kit.glow, 0.3, 0.035, 0.13, '#ffd9a0', u, y + 0.145, 0.17);
  face.box(kit.glow, 0.09, 0.14, 0.02, '#ffd9a0', u, y + 0.05, 0.125);
  const [x, z] = face.at(u, 0.05);
  kit.pools.push({ x, z, turn: face.turn, w: 3.6, d: 1.8 });
}

/** Serranda di servizio con cassonetto, montanti, maniglia e tastierino. */
function shutter(kit: Kit, face: Wall, u: number): void {
  const { metal } = kit.batches;
  for (let i = 0; i < 15; i++)
    face.flat(metal, 3.2, 0.19, i % 2 ? '#7d8894' : '#66717e', u, 0.11 + i * 0.2, i % 2 ? 0.07 : 0.085);
  for (const side of [-1, 1]) face.box(metal, 0.16, 3.1, 0.18, NAVY, u + side * 1.68, 1.55, 0.09);
  face.box(metal, 3.52, 0.34, 0.26, NAVY, u, 3.2, 0.13);
  face.box(metal, 0.7, 0.06, 0.05, ORANGE, u, 1.05, 0.11);
  face.box(metal, 0.22, 0.34, 0.06, '#2b3038', u + 2.05, 1.35, 0.09);
  face.box(kit.glow, 0.1, 0.06, 0.02, '#6fae12', u + 2.05, 1.43, 0.125);
  for (const side of [-1, 1]) lamp(kit, face, u + side * 2.15, 2.75);
}

/** Il circuito al neon: un pannello scuro, il processore al centro e le piste coi loro nodi. */
function circuit(kit: Kit, face: Wall, u: number): void {
  const { metal } = kit.batches;
  const Y = 2.2;
  face.box(metal, 5.6, 2.5, 0.06, '#16233a', u, Y, 0.09);
  for (const side of [-1, 1]) {
    face.box(metal, 5.72, 0.07, 0.1, ALU, u, Y + side * 1.28, 0.11);
    face.box(metal, 0.07, 2.63, 0.1, ALU, u + side * 2.83, Y, 0.11);
  }
  const line = (u0: number, y0: number, u1: number, y1: number, color: string, out = 0.14) =>
    face.flat(
      kit.glow,
      Math.abs(u1 - u0) + 0.04,
      Math.abs(y1 - y0) + 0.04,
      color,
      u + (u0 + u1) / 2,
      Y + (y0 + y1) / 2,
      out,
    );
  // Sotto, una trama fitta e spenta dà profondità alla scheda.
  for (let i = 0; i < 9; i++) {
    const y = -1 + i * 0.25;
    const reach = 1.1 + ((i * 7) % 5) * 0.36;
    for (const side of [-1, 1]) {
      line(side * 0.5, y, side * reach, y, '#1d3f5c', 0.126);
      line(side * reach, y, side * reach, y + (i % 2 ? 0.16 : -0.16), '#1d3f5c', 0.126);
    }
  }
  face.box(metal, 0.9, 0.9, 0.05, '#2b3952', u, Y, 0.14);
  for (const side of [-1, 1]) {
    line(-0.52, side * 0.52, 0.52, side * 0.52, CYAN);
    line(side * 0.52, -0.52, side * 0.52, 0.52, CYAN);
  }
  face.flat(kit.glow, 0.34, 0.34, '#c77e0c', u, Y, 0.17);
  // Ogni pista: esce dal processore, va di lato, sale o scende e finisce in un nodo.
  const tracks = [
    [0.3, 1.5, 0.85],
    [0.0, 2.4, 0.45],
    [-0.3, 1.2, -0.95],
  ] as const;
  for (const side of [-1, 1])
    tracks.forEach(([start, reach, end], i) => {
      const color = i === 1 && side > 0 ? '#6fae12' : '#2792b5';
      line(side * 0.55, start, side * reach, start, color);
      line(side * reach, start, side * reach, end, color);
      line(side * reach, end, side * (reach + 0.25), end, color);
      face.flat(kit.glow, 0.14, 0.14, '#bff0ff', u + side * (reach + 0.3), Y + end, 0.145);
    });
}

/** Unità dell'aria su staffe, con la ventola e il tubo che sale. */
function cooler(kit: Kit, face: Wall, u: number, y: number): void {
  const { metal } = kit.batches;
  face.box(metal, 1.1, 0.75, 0.28, '#8d96a1', u, y, 0.22);
  const fan = u - 0.18;
  face.put(
    metal,
    new CylinderGeometry(0.29, 0.29, 0.02, onPhone(24, 14)).rotateX(Math.PI / 2),
    '#3d4550',
    fan,
    y,
    0.365,
  );
  for (let i = 0; i < 5; i++) {
    const blade = new BoxGeometry(0.2, 0.1, 0.008).rotateX(0.4).translate(0.14, 0.02, 0);
    face.put(metal, blade.rotateZ((i * Math.PI * 2) / 5), '#8b949f', fan, y, 0.383);
  }
  face.put(metal, new CylinderGeometry(0.065, 0.065, 0.04, 12).rotateX(Math.PI / 2), ALU, fan, y, 0.39);
  // La griglia della ventola, fili di 12 mm, sul telefono non si fa.
  for (const radius of onPhone([0.17, 0.3], []))
    face.put(metal, new TorusGeometry(radius, 0.012, 4, 24), ALU, fan, y, 0.4);
  for (const dy of [-0.2, -0.08, 0.04, 0.16])
    face.box(metal, 0.28, 0.035, 0.02, '#4a525c', u + 0.33, y + dy, 0.37);
  for (const side of [-1, 1]) face.box(metal, 0.06, 0.06, 0.34, NAVY, u + side * 0.42, y - 0.42, 0.17);
  face.box(metal, 0.07, HEIGHT - y - 0.3, 0.07, '#5b4a3e', u + 0.45, (HEIGHT + y + 0.3) / 2, 0.1);
}

/** Scala alla marinara retrattile: comincia sopra le teste e scavalca il cornicione. */
function ladder(kit: Kit, face: Wall, u: number): void {
  const { metal } = kit.batches;
  for (const side of [-1, 1]) {
    face.box(metal, 0.05, 3.6, 0.05, ALU, u + side * 0.3, 4.2, 0.5);
    for (const y of [2.6, 4.2]) face.box(metal, 0.04, 0.04, 0.46, NAVY, u + side * 0.3, y, 0.27);
  }
  for (let y = 2.55; y < 5.9; y += 0.32) face.box(metal, 0.58, 0.03, 0.03, ALU, u, y, 0.5);
}

function pipe(kit: Kit, face: Wall, u: number): void {
  face.put(kit.batches.metal, new CylinderGeometry(0.06, 0.06, HEIGHT, 7), '#7c4a32', u, HEIGHT / 2, 0.17);
  for (const y of [0.9, 2.6, 4]) face.box(kit.batches.metal, 0.18, 0.06, 0.2, NAVY, u, y, 0.14);
}

export function buildRear(
  solid: Batch,
  glow: Batch,
  batches: FacadeBatches,
  interior: Material,
): { pools: Pool[]; rooms: Mesh } {
  const kit: Kit = { solid, glow, batches, pools: [], rooms: [] };

  // Il vano fra le stanze e l'angolo, che dal fianco restava aperto.
  for (const side of [-1, 1])
    solid.box(0.75, HEIGHT, 3.11, C.wall, side * (SIDE_X - 0.375), HEIGHT / 2, -20.695);

  const half = (SIDE_FRONT - BACK_Z) / 2;
  for (const side of [-1, 1]) {
    const face = wall(side * SIDE_X, (SIDE_FRONT + BACK_Z) / 2, side, 0);
    const u = side * 0.2;
    cladding(kit, face, half, [[u - 2.9, u + 2.9, 1.35, 3.45]], 61 + side);
    window(kit, face, u, 5.6, 1.45, 1.9, side < 0 ? 0.02 : 0.04);
    for (const at of [-3.8, 3.9]) lamp(kit, face, at, 2.5);
    pipe(kit, face, side * 4.55);
  }

  // Retro: u cresce verso ovest (u = -x).
  const back = wall(0, BACK_Z, 0, -1);
  cladding(
    kit,
    back,
    SIDE_X,
    [
      [-11, -6.4, 1.4, 3.35],
      [-4.76, -1.24, 0, 3.37],
      [7.3, 11.1, 1.4, 3.35],
    ],
    67,
  );
  window(kit, back, -8.7, 4.4, 1.5, 1.75, 0.5);
  window(kit, back, 9.2, 3.6, 1.5, 1.75, 0.05);
  shutter(kit, back, -3);
  circuit(kit, back, 2.9);
  cooler(kit, back, -12.1, 2.7);
  cooler(kit, back, 6.35, 3.3);
  ladder(kit, back, 12.1);
  for (const u of [-5.7, 12.7]) pipe(kit, back, u);
  for (const u of [-8.7, 9.2]) lamp(kit, back, u, 3.55);
  // Canalina dei cavi sotto il cornicione e l'armadio elettrico.
  back.box(batches.metal, 17, 0.07, 0.14, '#4a525c', -3.5, 4.3, 0.15);
  for (const y of [4.36, 4.41]) back.box(batches.metal, 17, 0.03, 0.03, '#20242b', -3.5, y, 0.18);
  back.box(batches.metal, 0.8, 1.15, 0.22, '#9aa3ac', 6.35, 1.15, 0.17);
  back.box(batches.metal, 0.02, 1, 0.02, '#3b4652', 6.35, 1.15, 0.29);
  back.box(glow, 0.07, 0.05, 0.02, '#6fae12', 6.55, 1.55, 0.29);

  return { pools: kit.pools, rooms: new Mesh(merge(kit.rooms), interior) };
}
