// Area pausa: distributori, bancone, tavolini e divano. Forme semplici in attesa degli arredi definitivi.

import { CylinderGeometry } from 'three';
import {
  CHAIRS,
  COFFEE_TABLE,
  COUNTER,
  MACHINES,
  PLANTS,
  SOFA,
  STOOLS,
  TABLES,
  TABLE_RADIUS,
} from '../../../../content/rooms/garage-break';
import { Batch, seeded, type RoomFactory } from '../../kit';
import { buildShell, HEIGHT } from '../../shell';

const PI = Math.PI;
const DARK = '#22262f';
const STEEL = '#3b4356';
const WOOD = '#b9834f';
const PALE = '#e8ecf2';
const ORANGE = '#d9772f';
const SNACKS = ['#f2b84b', '#5ec7a5', '#e97f5f', '#c79be8', '#f0d36b', '#a7d35e'];

function machines(solid: Batch, glow: Batch): void {
  const random = seeded(17);
  MACHINES.forEach(({ x, z, w, d }, i) => {
    const front = z + d / 2;
    solid.soft([w, 1.95, d], i ? DARK : ORANGE, [x, 0.975, z], 0.05);
    glow.plane(w - 0.45, 1.25, '#8d7f62', [x - 0.16, 1.2, front + 0.002]);
    // Ripiani con bottiglie e merendine.
    for (let row = 0; row < 4; row++) {
      const y = 0.66 + row * 0.3;
      solid.box([w - 0.45, 0.02, 0.05], STEEL, [x - 0.16, y, front + 0.02]);
      for (let col = 0; col < 5; col++)
        solid.box([0.09, 0.14 + random() * 0.07, 0.04], SNACKS[Math.floor(random() * 6)]!, [
          x - 0.5 + col * 0.17,
          y + 0.1,
          front + 0.025,
        ]);
    }
    solid.box([0.22, 0.45, 0.03], PALE, [x + w / 2 - 0.18, 1.2, front + 0.015]);
    glow.plane(0.16, 0.09, '#b9f26a', [x + w / 2 - 0.18, 1.33, front + 0.032]);
    solid.box([w - 0.45, 0.18, 0.04], DARK, [x - 0.16, 0.34, front + 0.01]);
  });
}

function counter(solid: Batch, glow: Batch): void {
  const { x, z, w, d } = COUNTER;
  solid.soft([w, 0.95, d], '#8a6242', [x, 0.475, z], 0.03);
  solid.soft([w + 0.12, 0.06, d + 0.12], PALE, [x, 0.98, z], 0.02);
  // Macchina del caffè, tazze e cornetti.
  solid.soft([0.46, 0.46, 0.55], STEEL, [x + 0.05, 1.24, z - 0.85], 0.06);
  glow.cyl(0.035, 0.035, 0.02, '#ff9d42', [x - 0.19, 1.34, z - 0.85], [0, 0, PI / 2]);
  for (let i = 0; i < 4; i++) solid.cyl(0.05, 0.04, 0.1, SNACKS[i]!, [x - 0.1, 1.06, z - 0.3 + i * 0.16]);
  solid.cyl(0.24, 0.24, 0.03, WOOD, [x, 1.025, z + 0.75], undefined, 20);
  for (let i = 0; i < 5; i++)
    solid.cyl(
      0.035,
      0.035,
      0.14,
      '#d8a04e',
      [x + (i % 2) * 0.1 - 0.06, 1.07, z + 0.6 + i * 0.07],
      [0, i, PI / 2],
    );
  for (const [sx, sz] of STOOLS) {
    solid.cyl(0.2, 0.2, 0.07, ORANGE, [sx, 0.7, sz], undefined, 16);
    solid.cyl(0.03, 0.03, 0.68, STEEL, [sx, 0.34, sz], undefined, 8);
    solid.cyl(0.2, 0.22, 0.03, DARK, [sx, 0.015, sz], undefined, 16);
  }
}

function tables(solid: Batch): void {
  for (const [x, z] of TABLES) {
    solid.cyl(TABLE_RADIUS, TABLE_RADIUS, 0.05, WOOD, [x, 0.74, z], undefined, 28);
    solid.cyl(0.05, 0.05, 0.72, STEEL, [x, 0.36, z], undefined, 10);
    solid.cyl(0.3, 0.33, 0.04, STEEL, [x, 0.02, z], undefined, 20);
    solid.cyl(0.05, 0.04, 0.1, PALE, [x - 0.2, 0.82, z + 0.14]);
    solid.cyl(0.05, 0.04, 0.1, ORANGE, [x + 0.22, 0.82, z - 0.12]);
    solid.box([0.24, 0.015, 0.17], '#454d5c', [x + 0.08, 0.775, z + 0.25], [0, 0.4, 0]);
  }
  CHAIRS.forEach(([x, z], i) => {
    // Lo schienale sta dalla parte opposta al tavolo.
    const out = i % 2 ? 1 : -1;
    solid.soft([0.44, 0.07, 0.44], '#2f5f6c', [x, 0.43, z], 0.03);
    solid.soft([0.07, 0.46, 0.42], '#2f5f6c', [x + out * 0.22, 0.72, z], 0.03);
    for (const dx of [-0.17, 0.17])
      for (const dz of [-0.17, 0.17]) solid.box([0.04, 0.4, 0.04], STEEL, [x + dx, 0.2, z + dz]);
  });
}

function lounge(solid: Batch): void {
  const { x, z, w, d } = SOFA;
  solid.soft([w, 0.28, d], '#a9633a', [x, 0.22, z], 0.08);
  solid.soft([w, 0.62, 0.24], '#c9804a', [x, 0.66, z + d / 2 - 0.12], 0.1);
  for (const side of [-1, 1]) {
    solid.soft([0.22, 0.34, d], '#c9804a', [x + side * (w / 2 - 0.11), 0.5, z], 0.09);
    solid.soft([1.16, 0.14, 0.64], '#d6905a', [x + side * 0.6, 0.41, z - 0.1], 0.06);
  }
  const t = COFFEE_TABLE;
  solid.cyl(t.radius, t.radius, 0.05, WOOD, [t.x, 0.36, t.z], undefined, 24);
  solid.cyl(0.2, 0.26, 0.33, DARK, [t.x, 0.17, t.z], undefined, 16);
  solid.box([0.28, 0.02, 0.2], PALE, [t.x + 0.05, 0.4, t.z], [0, -0.3, 0]);
}

function plants(solid: Batch): void {
  const random = seeded(29);
  for (const [x, z] of PLANTS) {
    solid.cyl(0.28, 0.2, 0.46, '#c4704a', [x, 0.23, z], undefined, 14);
    solid.cyl(0.25, 0.25, 0.02, '#4a3426', [x, 0.465, z], undefined, 14);
    for (let i = 0; i < 12; i++) {
      const lean = 0.35 + random() * 0.5;
      solid.add(
        new CylinderGeometry(0.02, 0.085, 0.75 + random() * 0.3, 4).scale(1, 1, 0.25).translate(0, 0.4, 0),
        ['#3e8a55', '#55a065', '#2f7350'][i % 3]!,
        [x, 0.45, z],
        [Math.cos(i * 2.4) * lean, i * 2.4, Math.sin(i * 2.4) * lean],
      );
    }
  }
}

const createBreak: RoomFactory = async ({ room, materials }) => {
  const shell = buildShell(
    room,
    {
      floor: { tint: '#a57a52', kind: 'wood' },
      base: { tint: '#8a5a43', kind: 'brick' },
      wall: '#e6dac4',
      line: '#ff9d42',
      ceiling: '#7f6f5f',
      windows: { south: [-2.6, 2.6], east: [-3, 2] },
    },
    materials,
  );
  const solid = new Batch();
  const glow = new Batch();
  const rug = new Batch();
  rug.add(new CylinderGeometry(1.9, 1.9, 0.02, 36), '#a9633a', [SOFA.x, 0.01, 4.3], [0, 0, 0], 'fabric');
  machines(solid, glow);
  counter(solid, glow);
  tables(solid);
  lounge(solid);
  plants(solid);

  // Ciò che sta in alto non fa ombra: dall'alto sparisce.
  const high = new Batch();
  for (const [x, z] of TABLES) {
    high.cyl(0.01, 0.01, 1.4, DARK, [x, HEIGHT - 0.7, z], undefined, 5);
    high.cyl(0.08, 0.36, 0.22, ORANGE, [x, HEIGHT - 1.45, z], undefined, 20);
    glow.cyl(0.3, 0.3, 0.02, '#fff0c4', [x, HEIGHT - 1.57, z], undefined, 20);
  }
  for (const x of [-2.5, 2.5])
    for (const z of [-3, 3]) glow.plane(1.5, 0.3, '#ffedc9', [x, HEIGHT - 0.01, z], [PI / 2, 0, 0]);

  return {
    objects: [
      ...shell.objects,
      rug.mesh(materials.matte, 'receive'),
      solid.mesh(materials.matte, 'cast'),
      glow.mesh(materials.glow),
      high.mesh(materials.matte),
    ],
    rim: shell.rim,
    lights: [
      { color: '#ffd9a0', intensity: 9, distance: 9, at: [-1.6, 2.6, -1.2] },
      { color: '#ffd9a0', intensity: 8, distance: 9, at: [0.8, 2.6, 3] },
      { color: '#fff0d0', intensity: 5, distance: 7, at: [0, 2.2, -4.4] },
    ],
  };
};

export default createBreak;
