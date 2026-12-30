import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, type Object3D } from 'three';
import {
  ARMCHAIR,
  CARTS,
  COFFEE_TABLE,
  ISLAND,
  PLANTS,
  SHELF_DEPTH,
  SHELVES,
  SOFA,
  STOOLS,
} from '../../../../content/rooms/garage-hangar';
import { Batch, seeded, type Materials } from '../../kit';

const PI = Math.PI;
const STEEL = '#3b4356';
const DARK = '#22262f';
const WOOD = '#a9774a';
const PALE = '#d5dbe4';

/** Scaffali: struttura fusa, scatole in un'unica InstancedMesh. */
function shelves(solid: Batch, glow: Batch, materials: Materials): InstancedMesh {
  const random = seeded(11);
  const tints = ['#c98d55', '#b5794a', '#4f6f8c', '#8a9bb0', '#c9604a', '#3f8a8f', '#d6ad63'];
  const boxes: [x: number, y: number, z: number, w: number, h: number, d: number][] = [];
  for (const { x, z, length } of SHELVES) {
    const half = length / 2 - 0.04;
    for (const dz of [-half, 0, half]) {
      for (const dx of [-0.31, 0.31]) solid.box([0.06, 2.3, 0.06], STEEL, [x + dx, 1.15, z + dz]);
    }
    for (const y of [0.15, 0.85, 1.55, 2.25]) {
      solid.box([SHELF_DEPTH, 0.05, length], WOOD, [x, y, z]);
      let cursor = -half + 0.08;
      while (cursor < half - 0.25) {
        const d = 0.28 + random() * 0.36;
        if (cursor + d > half - 0.04) break;
        const h = y > 2 ? 0.18 + random() * 0.22 : 0.22 + random() * 0.34;
        if (random() > 0.14)
          boxes.push([x, y + 0.025 + h / 2, z + cursor + d / 2, 0.46 + random() * 0.14, h, d]);
        cursor += d + 0.06;
      }
    }
  }
  // Copie di un cubo bianco: il colore di ciascuna è quello dell'istanza.
  const unit = new Batch().box([1, 1, 1], '#ffffff', [0, 0, 0]).mesh(materials.matte).geometry;
  const mesh = new InstancedMesh(unit, materials.matte, boxes.length);
  const matrix = new Matrix4();
  const tint = new Color();
  boxes.forEach(([x, y, z, w, h, d], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
    mesh.setColorAt(i, tint.set(tints[Math.floor(random() * tints.length)]!));
    // Etichetta sul lato verso la stanza.
    if (i % 3 === 0) {
      const face = x < 0 ? x + w / 2 + 0.004 : x - w / 2 - 0.004;
      glow.plane(
        d * 0.5,
        0.07,
        i % 6 ? '#d8cbb4' : '#6fd3e0',
        [face, y, z],
        [0, x < 0 ? PI / 2 : -PI / 2, 0],
      );
    }
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Robottino da arredo, in piedi su `y`. */
function littleRobot(
  solid: Batch,
  glow: Batch,
  x: number,
  y: number,
  z: number,
  turn: number,
  body: string,
): void {
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  solid.cyl(0.09, 0.11, 0.06, DARK, [x, y + 0.03, z]);
  solid.soft([0.2, 0.2, 0.16], body, [x, y + 0.16, z], 0.06, [0, turn, 0]);
  solid.soft([0.24, 0.18, 0.18], '#e8ecf2', [x, y + 0.36, z], 0.07, [0, turn, 0]);
  solid.box([0.19, 0.1, 0.012], DARK, [x + sin * 0.092, y + 0.36, z + cos * 0.092], [0, turn, 0]);
  for (const side of [-0.045, 0.045]) {
    glow.plane(
      0.035,
      0.035,
      '#5ee8ff',
      [x + cos * side + sin * 0.1, y + 0.36, z - sin * side + cos * 0.1],
      [0, turn, 0],
    );
  }
  solid.cyl(0.008, 0.008, 0.1, PALE, [x, y + 0.49, z], undefined, 5);
  glow.box([0.035, 0.035, 0.035], '#ffb35c', [x, y + 0.55, z]);
}

function island(solid: Batch, glow: Batch): void {
  const { x, z, w, d } = ISLAND;
  solid.soft([w, 0.09, d], '#c6935c', [x, 0.895, z], 0.03);
  solid.soft([w - 0.3, 0.6, d - 0.3], '#46566e', [x, 0.48, z], 0.04);
  solid.box([w - 0.5, 0.18, d - 0.5], DARK, [x, 0.09, z]);
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      solid.box([0.72, 0.42, 0.015], '#54657c', [x + i * 0.82, 0.48, z + side * ((d - 0.3) / 2 + 0.008)]);
      solid.box([0.2, 0.035, 0.02], PALE, [x + i * 0.82, 0.62, z + side * ((d - 0.3) / 2 + 0.022)]);
    }
    glow.plane(
      w - 0.5,
      0.03,
      '#2fb8cc',
      [x, 0.215, z + side * ((d - 0.3) / 2 + 0.002)],
      [0, side > 0 ? 0 : PI, 0],
    );
  }
  const top = 0.94;
  // Progetto aperto: fogli, tazza, cassetta attrezzi, un rover.
  solid.box([0.7, 0.006, 0.5], '#2a5d8f', [x - 0.2, top + 0.003, z + 0.1], [0, 0.15, 0]);
  solid.box([0.32, 0.008, 0.24], '#ece7da', [x + 0.25, top + 0.008, z + 0.28], [0, -0.3, 0]);
  solid.cyl(0.055, 0.05, 0.12, '#e0843c', [x + 0.62, top + 0.06, z + 0.3]);
  solid.soft([0.48, 0.2, 0.24], '#c9513c', [x - 1.05, top + 0.1, z - 0.2], 0.03);
  solid.box([0.3, 0.03, 0.035], DARK, [x - 1.05, top + 0.27, z - 0.2]);
  for (const dx of [-1.18, -0.92]) solid.box([0.035, 0.07, 0.035], DARK, [x + dx, top + 0.23, z - 0.2]);
  const rx = x + 0.95;
  solid.soft([0.42, 0.12, 0.3], '#e8ecf2', [rx, top + 0.11, z - 0.15], 0.04);
  solid.soft([0.2, 0.09, 0.18], '#3f8a8f', [rx - 0.05, top + 0.21, z - 0.15], 0.03);
  for (const dx of [-0.16, 0.16]) {
    for (const dz of [-0.18, 0.18])
      solid.cyl(0.07, 0.07, 0.06, DARK, [rx + dx, top + 0.07, z - 0.15 + dz], [PI / 2, 0, 0]);
  }
  glow.box([0.012, 0.035, 0.14], '#5ee8ff', [rx + 0.216, top + 0.12, z - 0.15]);
}

function lounge(solid: Batch): void {
  const sofa = '#3f7f8f';
  const { x, z, w, d } = SOFA;
  solid.soft([w, 0.3, d], '#2f5f6c', [x, 0.25, z], 0.08);
  solid.soft([w, 0.65, 0.24], sofa, [x, 0.68, z + d / 2 - 0.12], 0.1);
  for (const side of [-1, 1]) {
    solid.soft([0.22, 0.34, d], sofa, [x + side * (w / 2 - 0.11), 0.55, z], 0.09);
    solid.soft([1.04, 0.18, 0.62], '#4d94a3', [x + side * 0.54, 0.47, z - 0.11], 0.08);
    for (const front of [-0.35, 0.35])
      solid.box([0.07, 0.11, 0.07], DARK, [x + side * (w / 2 - 0.15), 0.055, z + front]);
  }
  solid.soft([0.42, 0.34, 0.14], '#e0a447', [x - 0.8, 0.72, z + 0.1], 0.07, [-0.2, 0.2, 0]);
  solid.soft([0.42, 0.34, 0.14], '#c9604a', [x + 0.75, 0.72, z + 0.1], 0.07, [-0.2, -0.25, 0]);

  const a = ARMCHAIR;
  solid.soft([a.w, 0.42, a.d], '#c9804a', [a.x, 0.29, a.z], 0.1);
  solid.soft([0.24, 0.6, a.d], '#d6905a', [a.x + a.w / 2 - 0.12, 0.72, a.z], 0.1);
  for (const side of [-1, 1])
    solid.soft([0.7, 0.26, 0.18], '#d6905a', [a.x - 0.1, 0.6, a.z + side * (a.d / 2 - 0.09)], 0.07);
  solid.cyl(0.3, 0.3, 0.08, DARK, [a.x, 0.04, a.z]);

  const t = COFFEE_TABLE;
  solid.cyl(t.radius, t.radius, 0.06, WOOD, [t.x, 0.43, t.z], undefined, 20);
  solid.cyl(0.06, 0.06, 0.38, STEEL, [t.x, 0.21, t.z]);
  solid.cyl(0.3, 0.32, 0.03, STEEL, [t.x, 0.015, t.z], undefined, 16);
  solid.box([0.3, 0.04, 0.22], '#3f8fd4', [t.x - 0.08, 0.48, t.z + 0.05], [0, 0.4, 0]);
  solid.box([0.26, 0.03, 0.2], '#e8b13c', [t.x - 0.08, 0.515, t.z + 0.05], [0, 0.1, 0]);
  solid.cyl(0.05, 0.045, 0.11, '#e8ecf2', [t.x + 0.22, 0.515, t.z - 0.15]);
}

function plants(solid: Batch): void {
  const random = seeded(29);
  for (const [x, z] of PLANTS) {
    solid.cyl(0.28, 0.2, 0.5, '#c4704a', [x, 0.25, z], undefined, 12);
    solid.cyl(0.25, 0.25, 0.02, '#4a3426', [x, 0.505, z], undefined, 12);
    solid.cyl(0.025, 0.035, 0.6, '#6b4a30', [x, 0.8, z], undefined, 6);
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4;
      const reach = 0.08 + random() * 0.16;
      solid.add(
        new IcosahedronGeometry(0.13 + random() * 0.09, 0),
        ['#3e8a55', '#55a065', '#2f7350'][i % 3]!,
        [x + Math.cos(angle) * reach, 0.85 + i * 0.075, z + Math.sin(angle) * reach],
        [random() * 3, random() * 3, 0],
      );
    }
  }
}

function stools(solid: Batch): void {
  for (const [x, z] of STOOLS) {
    solid.cyl(0.2, 0.2, 0.08, '#e0843c', [x, 0.62, z], undefined, 16);
    solid.cyl(0.03, 0.03, 0.56, PALE, [x, 0.3, z], undefined, 8);
    solid.cyl(0.21, 0.24, 0.04, DARK, [x, 0.02, z], undefined, 16);
    solid.cyl(0.13, 0.13, 0.02, STEEL, [x, 0.25, z], undefined, 16);
  }
}

function carts(solid: Batch, glow: Batch): void {
  for (const { x, z, w, d } of CARTS) {
    const red = x < 0;
    solid.soft([w, 0.8, d], red ? '#b8483a' : '#3f6f8f', [x, 0.52, z], 0.04);
    for (const y of [0.32, 0.56, 0.8]) solid.box([w - 0.16, 0.025, 0.02], PALE, [x, y, z + d / 2 + 0.008]);
    for (const dx of [-w / 2 + 0.12, w / 2 - 0.12]) {
      solid.cyl(0.07, 0.07, 0.08, DARK, [x + dx, 0.07, z + 0.2], [0, 0, PI / 2]);
      solid.cyl(0.07, 0.07, 0.08, DARK, [x + dx, 0.07, z - 0.2], [0, 0, PI / 2]);
    }
    solid.box([w, 0.05, d], WOOD, [x, 0.945, z]);
  }
  littleRobot(solid, glow, -5.9, 0.97, -7.55, 0.25, '#e0843c');
  littleRobot(solid, glow, 5.9, 0.97, -7.55, -0.25, '#3f8a8f');
  for (let i = 0; i < 3; i++)
    solid.cyl(0.11, 0.11, 0.09, ['#e0573c', '#e8b13c', '#3f8fd4'][i]!, [4.95 + i * 0.27, 1.015, -7.5]);
  solid.soft([0.5, 0.24, 0.3], '#54657c', [-5.15, 1.09, -7.55], 0.03);
}

export function buildFurniture(materials: Materials): Object3D[] {
  const solid = new Batch();
  const glow = new Batch();
  const boxes = shelves(solid, glow, materials);
  island(solid, glow);
  lounge(solid);
  plants(solid);
  stools(solid);
  carts(solid, glow);
  littleRobot(solid, glow, ISLAND.x - 0.55, 0.94, ISLAND.z - 0.35, 0.35, '#4fb3c4');
  return [boxes, solid.mesh(materials.matte, 'cast'), glow.mesh(materials.glow)];
}
