// Ciò che ha volume dietro le vetrine del Garage: scaffali, la scala dell'atrio e i banchi lasciati a metà lavoro.
// Niente figure: si guardano da pochi metri e sembrerebbero manichini; restano le tracce di chi ci lavora.

import { BoxGeometry, TorusGeometry } from 'three';
import { C, type Batch } from './kit';
import { backpack } from './lawns';
import { onPhone } from './phone';

const BOARD = '#2f241c';
const METAL = '#3b4652';
const DARK = '#2b2f3a';
const LIME = '#8fdc14';
const BOOKS = ['#b9824f', '#3f5a5f', '#a5533a', '#d8cbb2', '#2f5a41'];
const WIRE = ['#c9542f', '#2f7f86', '#d9d4c8'];

/** I volumi in fila, di altezze un poco diverse. Restituisce quanto spazio prendono. */
function books(solid: Batch, x: number, y: number, z: number, seed: number): number {
  let at = 0;
  for (let i = 0; i < 4; i++) {
    const pick = (seed * 3 + i * 7) % 11;
    const width = 0.035 + (pick % 3) * 0.01;
    const height = 0.22 + (pick % 4) * 0.025;
    solid.box(width, height, 0.18, BOOKS[pick % BOOKS.length]!, x + at + width / 2, y + height / 2, z);
    at += width + 0.006;
  }
  return at;
}

/** La cassetta degli attrezzi gialla, con coperchio, cerniere e manico. */
function toolbox(solid: Batch, x: number, y: number, z: number): number {
  solid.box(0.3, 0.13, 0.18, C.amber, x + 0.15, y + 0.065, z);
  solid.box(0.31, 0.04, 0.19, '#c98a1c', x + 0.15, y + 0.15, z);
  for (const dx of [0.08, 0.22]) solid.box(0.025, 0.05, 0.012, METAL, x + dx, y + 0.13, z + 0.097);
  for (const dx of [0.09, 0.21]) solid.box(0.018, 0.05, 0.03, DARK, x + dx, y + 0.19, z);
  solid.box(0.14, 0.022, 0.03, DARK, x + 0.15, y + 0.22, z);
  return 0.31;
}

/** Una bobina di filo vista di fronte: due flange, il filo e il foro. */
function spool(solid: Batch, x: number, y: number, z: number, seed: number): number {
  const color = WIRE[seed % WIRE.length]!;
  for (const dz of [-0.055, 0.055])
    solid.add(
      new TorusGeometry(0.1, 0.018, onPhone(4, 3), onPhone(14, 8)),
      DARK,
      x + 0.12,
      y + 0.118,
      z + dz,
    );
  solid.add(new TorusGeometry(0.06, 0.03, onPhone(6, 4), onPhone(14, 8)), color, x + 0.12, y + 0.118, z);
  return 0.24;
}

/** Uno strumento da banco con il display acceso e le manopole. */
function instrument(solid: Batch, glow: Batch, x: number, y: number, z: number): number {
  solid.box(0.3, 0.19, 0.18, '#d8d3c4', x + 0.15, y + 0.095, z);
  solid.box(0.17, 0.1, 0.012, DARK, x + 0.11, y + 0.11, z + 0.092);
  glow.box(0.14, 0.015, 0.004, LIME, x + 0.11, y + 0.12, z + 0.1);
  glow.box(0.08, 0.012, 0.004, LIME, x + 0.09, y + 0.09, z + 0.1);
  for (const dy of [0.06, 0.13])
    solid.add(
      new TorusGeometry(0.016, 0.01, onPhone(4, 3), onPhone(8, 5)),
      METAL,
      x + 0.245,
      y + dy,
      z + 0.095,
    );
  return 0.31;
}

/** Tre ripiani larghi un metro con libri, cassette, bobine e strumenti. */
function shelves(solid: Batch, glow: Batch, x: number, z: number, seed: number): void {
  for (const side of [-0.5, 0.5]) solid.box(0.04, 2.45, 0.28, BOARD, x + side, 1.225, z);
  const things = [
    (at: number, y: number) => toolbox(solid, at, y, z),
    (at: number, y: number) => spool(solid, at, y, z, seed),
    (at: number, y: number) => instrument(solid, glow, at, y, z),
  ];
  for (let level = 0; level < 3; level++) {
    const y = 0.95 + level * 0.55;
    solid.box(1.04, 0.05, 0.3, BOARD, x, y, z);
    // Un oggetto e una fila di libri, a ripiani alterni a sinistra o a destra.
    const object = things[(seed + level) % things.length]!;
    const first = (seed + level) % 2 === 0;
    let at = x - 0.44;
    if (first) at += object(at, y + 0.025) + 0.08;
    at += books(solid, at, y + 0.025, z, seed + level) + 0.08;
    if (!first) at += object(at, y + 0.025) + 0.08;
    if (x + 0.46 - at > 0.22) books(solid, at + 0.02, y + 0.025, z, seed + level + 5);
  }
}

/** La sedia scostata dal banco, con o senza la giacca sullo schienale. */
function chair(solid: Batch, x: number, z: number, turn: number, jacket?: string): void {
  const put = (w: number, h: number, d: number, color: string, dx: number, y: number, dz: number) =>
    solid.add(new BoxGeometry(w, h, d).translate(dx, y, dz), color, x, 0, z, turn);
  put(0.42, 0.06, 0.42, METAL, 0, 0.5, 0);
  put(0.38, 0.42, 0.05, METAL, 0, 0.86, -0.2);
  put(0.05, 0.4, 0.05, DARK, 0, 0.27, 0);
  put(0.44, 0.04, 0.07, DARK, 0, 0.06, 0);
  put(0.07, 0.04, 0.44, DARK, 0, 0.06, 0);
  if (!jacket) return;
  put(0.44, 0.34, 0.1, jacket, 0, 0.93, -0.2);
  put(0.48, 0.07, 0.13, jacket, 0, 1.1, -0.2);
  for (const side of [-1, 1]) put(0.08, 0.42, 0.09, jacket, side * 0.25, 0.86, -0.2);
}

/** Un drone smontato sul piano: il corpo aperto, due bracci staccati, le eliche e un cacciavite. */
function droneOnTable(solid: Batch, glow: Batch, x: number, y: number, z: number): void {
  solid.box(0.24, 0.07, 0.18, '#eceff2', x, y + 0.035, z);
  solid.box(0.14, 0.012, 0.1, '#1f6b4a', x, y + 0.076, z);
  glow.box(0.02, 0.012, 0.02, LIME, x + 0.03, y + 0.086, z);
  for (const [dx, dz, turn] of [
    [-0.2, 0.08, 0.7],
    [0.21, -0.05, -0.5],
  ] as const) {
    solid.box(0.2, 0.025, 0.035, DARK, x + dx, y + 0.015, z + dz, turn);
    solid.cylinder(0.035, 0.035, 0.05, METAL, x + dx * 1.45, y + 0.025, z + dz * 1.6, 8);
  }
  for (const dx of [0.34, 0.4]) solid.box(0.22, 0.006, 0.028, C.stone, x + dx, y + 0.005, z + 0.1, dx * 4);
  solid.box(0.12, 0.022, 0.022, C.amber, x - 0.34, y + 0.012, z - 0.06, 0.4);
}

interface Space {
  x: number;
  width: number;
  front: number;
  depth: number;
}

/** Scaffali sul fondo e, ai banchi, il lavoro di chi si è appena alzato. */
export function wingInterior(
  solid: Batch,
  glow: Batch,
  { x, width, front, depth }: Space,
  side: number,
): void {
  const back = front - depth + 0.18;
  for (const [i, dx] of [-3.5, -1.25, 1.1, 3.4].entries()) shelves(solid, glow, x + dx, back, i + side + 2);
  // I banchi sono ogni 2,7 m da `-width / 2 + 1.3`; il piano è a 0,85 e il monitor sta a sinistra del centro.
  const desk = x - width / 2 + 1.3;
  const near = side < 0 ? desk + 2.7 : desk;
  droneOnTable(solid, glow, near + 0.32, 0.855, front - 1.08);
  chair(solid, near + 0.45, front - 1.75, 0.5 * side, side < 0 ? '#2f7f86' : undefined);
  const far = side < 0 ? desk : desk + 5.4;
  chair(solid, far - 0.1, front - 1.7, -0.35, side < 0 ? undefined : '#a8492f');
  backpack(solid, far + 0.62, front - 1.5, -0.4 * side, side < 0 ? '#c9542f' : '#34487a');
}

/** Nell'atrio la scala sale verso destra, davanti alla parete di fondo. */
export function hallInterior(solid: Batch, glow: Batch, { x, front, depth }: Space): void {
  const back = front - depth;
  shelves(solid, glow, x - 1.95, back + 0.18, 5);
  for (let step = 0; step < 11; step++)
    solid.box(0.24, 0.07, 0.75, C.wood, x + 0.15 + step * 0.22, 0.2 + step * 0.22, back + 0.42);
  for (let step = 0; step < 11; step += 2) {
    const [sx, sy] = [x + 0.15 + step * 0.22, 0.2 + step * 0.22];
    solid.box(0.03, 0.9, 0.03, BOARD, sx, sy + 0.45, back + 0.76);
    solid.box(0.06, sy, 0.06, BOARD, sx, sy / 2, back + 0.1);
  }
  // Corrimano inclinato come la scala.
  const rail = new BoxGeometry(3.2, 0.06, 0.06).rotateZ(Math.PI / 4);
  solid.add(rail, BOARD, x + 1.25, 2.2, back + 0.76);
  chair(solid, x - 1.2, front - 1.85, 0.4, '#34487a');
  backpack(solid, x - 0.6, front - 1.3, 0.3, '#6f8a45');
  droneOnTable(solid, glow, x + 1.3, 0.855, front - 1.1);
}
