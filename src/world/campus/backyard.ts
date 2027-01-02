// Il retro del Garage: strada di servizio, tettoia di carico, biciclette, alberi e un drone che rientra.
// Lo si vede dalle finestre a nord e girando dietro il palazzo.

import { Color, CylinderGeometry, Group, InstancedMesh, MeshBasicMaterial, TorusGeometry } from 'three';
import { layout } from '../../content/areas/campus';
import { droneParts } from './life';
import { C, type Batch } from './kit';
import { lightPlants } from './vegetation';
import { onPhone } from './phone';

const ASPHALT = '#4b4954';
const LINE = '#d8d3c4';
const STEEL = '#3b4652';
const RUBBER = '#24262a';
const WARM = '#ffd9a0';
const CYAN = '#38c6e8';
const LIME = '#8fd31c';

/** Il tetto della tettoia di carico: dove il drone si posa. */
const PAD = { x: -8.5, y: 3.52, z: -40.4 };

function road(solid: Batch): void {
  solid.box(36, 0.02, 4, ASPHALT, -1, 0.015, -35.4);
  for (const dz of [-2.08, 2.08]) solid.box(36, 0.09, 0.16, C.stone, -1, 0.045, -35.4 + dz);
  for (let x = -18; x < 16; x += 2.6) solid.box(1.4, 0.006, 0.12, LINE, x, 0.029, -35.4);
  // Piazzola di carico davanti alla tettoia.
  for (const dx of [-2.6, 2.6]) solid.box(0.1, 0.006, 2.4, C.amber, -8.5 + dx, 0.03, -38.8);
}

/** Pensilina, saracinesca a doghe, lampada, casse e un bancale. */
function loading(solid: Batch, glow: Batch): void {
  solid.box(6.4, 0.16, 2.7, STEEL, PAD.x, 3.34, -40.7);
  glow.box(6.4, 0.05, 0.03, CYAN, PAD.x, 3.34, -39.33);
  for (const dx of [-3, 3]) solid.cylinder(0.07, 0.07, 3.3, STEEL, PAD.x + dx, 1.65, -39.5, 6);
  solid.box(2.9, 2.6, 0.08, '#6d7284', PAD.x, 1.3, -41.28);
  for (let y = 0.25; y < 2.5; y += 0.28) solid.box(2.9, 0.03, 0.03, '#4a4e5e', PAD.x, y, -41.22);
  glow.box(1.1, 0.09, 0.06, WARM, PAD.x, 2.85, -41.2);
  // Casse e bancale.
  for (const [x, y, z, size, turn] of [
    [-11, 0.4, -40.3, 0.8, 0.2],
    [-10.9, 1.1, -40.35, 0.6, -0.15],
    [-10.1, 0.3, -40.6, 0.6, 0.5],
    [-6.1, 0.45, -40.2, 0.62, -0.3],
  ] as const) {
    solid.box(size, size, size, C.wood, x, y, z, turn);
    solid.box(size + 0.02, 0.06, size + 0.02, C.woodDark, x, y + size / 2 - 0.08, z, turn);
  }
  for (const dx of [-0.5, 0, 0.5]) solid.box(0.14, 0.1, 1, C.woodDark, -6.2 + dx, 0.05, -40.2);
  solid.box(1.2, 0.04, 1, C.wood, -6.2, 0.12, -40.2);
}

export function bicycle(solid: Batch, x: number, z: number, color: string): void {
  // Di taglio rispetto alla rastrelliera: ruote lungo Z.
  for (const dz of [-0.52, 0.52])
    solid.add(
      new TorusGeometry(0.31, 0.028, onPhone(4, 3), onPhone(14, 10)).rotateY(Math.PI / 2),
      RUBBER,
      x,
      0.34,
      z + dz,
    );
  const bar = (y: number, dz: number, length: number, tilt: number, c = color) =>
    solid.add(new CylinderGeometry(0.022, 0.022, length, 4).rotateX(tilt), c, x, y, z + dz);
  bar(0.62, 0.02, 0.7, Math.PI / 2);
  bar(0.48, -0.16, 0.5, -0.75);
  bar(0.48, 0.18, 0.56, 0.9);
  bar(0.5, -0.38, 0.5, 0.9);
  bar(0.62, 0.42, 0.62, -0.32);
  solid.box(0.07, 0.035, 0.22, RUBBER, x, 0.78, z - 0.32);
  solid.box(0.42, 0.035, 0.035, RUBBER, x, 0.94, z + 0.52);
}

export const BIKE_COLORS = ['#1f9bb5', '#c9542f', '#6f9a45', '#d8a33a'];

/** Una rastrelliera con `count` biciclette, una ogni 95 cm lungo X. */
export function bikes(solid: Batch, from: number, z: number, count: number): void {
  Array.from({ length: count }, (_, i) => BIKE_COLORS[i % BIKE_COLORS.length]!).forEach((color, i) => {
    const x = from + i * 0.95;
    solid.add(new TorusGeometry(0.34, 0.025, 4, 8, Math.PI), STEEL, x + 0.28, 0.42, z);
    bicycle(solid, x, z + (i % 2) * 0.16, color);
  });
}

function lamps(solid: Batch, glow: Batch): void {
  // Il lampione di mezzo sta di lato al circuito, che si deve vedere intero.
  for (const x of [-15, 3.6, 11]) {
    solid.cylinder(0.06, 0.08, 3.8, STEEL, x, 1.9, -33, 6);
    solid.box(0.12, 0.1, 0.7, STEEL, x, 3.8, -33.3);
    glow.box(0.16, 0.06, 0.3, WARM, x, 3.73, -33.55);
    // La pozza di luce sull'asfalto.
    glow.box(1.1, 0.002, 0.5, '#6e5a4a', x, 0.03, -34);
  }
}

/** Distributore rivolto a ovest, verso le finestre: cornice, due ripiani e le bottiglie controluce. */
function vending(solid: Batch, glow: Batch, x: number, z: number): void {
  const face = x - 0.31;
  solid.box(0.6, 1.95, 1.05, '#2d3550', x, 0.975, z);
  glow.box(0.02, 1.15, 0.66, '#1d5566', face, 1.18, z - 0.12);
  for (const dz of [-0.48, 0.24]) solid.box(0.06, 1.25, 0.05, C.stone, face - 0.02, 1.18, z + dz);
  for (const y of [0.57, 1.79]) solid.box(0.06, 0.05, 0.77, C.stone, face - 0.02, y, z - 0.12);
  const drinks = ['#ffb45c', '#9be36a', '#f4f0e6', '#ff6a5a', CYAN];
  [0.68, 1.2].forEach((shelf, row) => {
    solid.box(0.08, 0.035, 0.68, C.stone, face - 0.03, shelf, z - 0.12);
    drinks.forEach((_, i) => {
      const color = drinks[(i + row * 2) % drinks.length]!;
      const pz = z - 0.38 + i * 0.13;
      glow.cylinder(0.042, 0.042, 0.2, color, face - 0.03, shelf + 0.12, pz, 6);
      glow.cylinder(0.018, 0.03, 0.08, color, face - 0.03, shelf + 0.26, pz, 6);
    });
  });
  // Pulsantiera e bocchetta.
  glow.box(0.02, 0.18, 0.12, WARM, face, 1.25, z + 0.37);
  solid.box(0.03, 0.2, 0.6, RUBBER, face, 0.3, z - 0.12);
}

/**
 * Il cortile stretto fra le stanze sul retro: si vede solo dalle finestre. La pavimentazione è quella della
 * piazza (`buildGround`). Restituisce dove vanno i cespugli delle aiuole.
 */
export function buildCourt(solid: Batch, glow: Batch): [number, number, number, number][] {
  const shrubs: [number, number, number, number][] = [];
  for (const x of [1.5, 9.8]) {
    solid.box(2.6, 0.45, 0.8, '#5d4c52', x, 0.22, -27.9);
    for (const dx of [-0.82, 0, 0.82]) shrubs.push([x + dx, -27.9, dx ? 0.7 : 0.82, 0.4]);
  }
  vending(solid, glow, 4.6, -27.2);
  solid.box(0.9, 1.1, 0.8, '#2f7078', 6.9, 0.55, -28.3, 0.12);
  solid.box(0.9, 1.1, 0.8, '#34487a', 8, 0.55, -28.25, -0.08);
  solid.box(1.8, 0.07, 0.5, C.wood, 12.5, 0.46, -28);
  for (const dx of [-0.75, 0.75]) solid.box(0.07, 0.44, 0.45, STEEL, 12.5 + dx, 0.22, -28);
  return shrubs;
}

/** La pista al neon: una canaletta di metallo con il filo di luce e un nodo a ogni svolta. */
function neonTrack(solid: Batch, glow: Batch): void {
  const path = layout.secrets.neon;
  path.forEach(([x, z], i) => {
    solid.cylinder(0.2, 0.22, 0.035, STEEL, x, 0.018, z, 16);
    glow.cylinder(0.07, 0.07, 0.012, i === path.length - 1 ? LIME : CYAN, x, 0.04, z, 12);
    const next = path[i + 1];
    if (!next) return;
    const [dx, dz] = [next[0] - x, next[1] - z];
    const length = Math.hypot(dx, dz) - 0.36;
    const turn = Math.atan2(-dz, dx);
    const [mx, mz] = [x + dx / 2, z + dz / 2];
    solid.box(length, 0.022, 0.13, STEEL, mx, 0.011, mz, turn);
    glow.box(length, 0.006, 0.035, CYAN, mx, 0.025, mz, turn);
  });
}

/** Il cuore del circuito lampeggia, sopra l'ultimo nodo: a copia unica, come il drone. */
function beacon(): InstancedMesh {
  const [x] = layout.secrets.neon[layout.secrets.neon.length - 1]!;
  return new InstancedMesh(
    new TorusGeometry(0.31, 0.028, 6, 4).rotateZ(Math.PI / 4).translate(x, 2.2, -29.2),
    new MeshBasicMaterial({ color: new Color(LIME).multiplyScalar(2) }),
    1,
  );
}

/** Aggiunge il retro e restituisce il giro del drone che rientra. */
export function buildBackyard(
  world: Group,
  solid: Batch,
  glow: Batch,
  shrubs: Parameters<typeof lightPlants>[2] = [],
): (time: number) => void {
  road(solid);
  loading(solid, glow);
  bikes(solid, 1.4, -40.3, 4);
  lamps(solid, glow);
  neonTrack(solid, glow);
  lightPlants(
    world,
    [
      [-1.2, -40.6, 1.2],
      [9.5, -39.4, 1.05],
      [-16.5, -31.8, 1.15],
      [15.5, -32.2, 0.95],
    ],
    shrubs,
  );

  const drone = new Group();
  // A copia unica: le finestre tolgono i triangoli di ciò che sta fermo, non di ciò che vola.
  for (const { geometry, material } of Object.values(droneParts()))
    drone.add(new InstancedMesh(geometry, material, 1));
  const node = beacon();
  world.add(drone, node);
  /** Esce, fa un giro sul prato e torna sulla tettoia, dove resta un poco. */
  const fly = (time: number) => {
    const t = (time % 24) / 24;
    const out = t < 0.65 ? Math.sin((t / 0.65) * Math.PI) : 0;
    drone.position.set(PAD.x + out * 11, PAD.y + Math.sqrt(out) * 2.4, PAD.z + out * 6);
    drone.rotation.y = t * Math.PI * 2;
    node.visible = time % 1 < 0.6;
  };
  fly(0);
  return fly;
}
