// La vita lasciata sui prati e accanto alle panchine: teli, zaini, portatili, libri e biciclette.

import { CapsuleGeometry } from 'three';
import { layout } from '../../content/areas/campus';
import { bikes } from './backyard';
import { C, type Batch } from './kit';
import { onPhone } from './phone';

const DARK = '#2b2f3a';

/** Uno zaino appoggiato a terra: corpo tondo, tasca, maniglia. */
export function backpack(solid: Batch, x: number, z: number, turn: number, color: string, y = 0): void {
  const at = (dx: number, dz: number): [number, number] => [
    x + dx * Math.cos(turn) + dz * Math.sin(turn),
    z - dx * Math.sin(turn) + dz * Math.cos(turn),
  ];
  solid.add(
    new CapsuleGeometry(0.17, 0.14, onPhone(3, 2), onPhone(10, 7)).scale(1, 1, 0.66),
    color,
    x,
    y + 0.24,
    z,
    turn,
  );
  const [px, pz] = at(0, 0.11);
  solid.add(new CapsuleGeometry(0.1, 0.05, 2, 8).scale(1.15, 1, 0.45), DARK, px, y + 0.18, pz, turn);
  solid.box(0.11, 0.025, 0.035, DARK, x, y + 0.49, z, turn);
}

/** Portatile aperto, qualche libro e la borraccia. */
function study(solid: Batch, glow: Batch, x: number, z: number): void {
  solid.box(0.36, 0.02, 0.26, '#9aa3ad', x, 0.04, z);
  solid.box(0.36, 0.25, 0.015, '#3b4652', x, 0.16, z - 0.14);
  glow.box(0.32, 0.2, 0.004, '#2a6f86', x, 0.165, z - 0.131);
  for (const [i, color] of ['#a8492f', '#2f7f86', '#d8a33a'].entries())
    solid.box(0.3 - i * 0.03, 0.045, 0.22 - i * 0.02, color, x + 0.48, 0.055 + i * 0.046, z + 0.05, i * 0.25);
  solid.cylinder(0.045, 0.045, 0.24, '#d9d4c8', x - 0.4, 0.14, z - 0.1, 8);
  solid.cylinder(0.025, 0.04, 0.06, DARK, x - 0.4, 0.29, z - 0.1, 8);
}

/** Un telo a righe sul prato. */
function blanket(solid: Batch, x: number, z: number, color: string): void {
  solid.box(2.2, 0.025, 1.6, color, x, 0.012, z);
  for (const dx of [-0.72, 0, 0.72]) solid.box(0.14, 0.006, 1.6, '#e8dcc2', x + dx, 0.027, z);
}

export function buildLawns(solid: Batch, glow: Batch): void {
  blanket(solid, 24.5, -13, '#a8492f');
  study(solid, glow, 24.2, -12.9);
  backpack(solid, 25.25, -13.45, 0.6, '#34487a', 0.02);
  blanket(solid, -23.6, -3.5, '#2f7078');
  study(solid, glow, -23.8, -3.3);
  backpack(solid, -22.8, -4, 2.4, '#c9542f', 0.02);
  // Accanto alle panchine del viale.
  backpack(solid, 6.25, 8.55, 1.3, '#6f8a45');
  backpack(solid, -6.3, 4.45, -1.9, '#d8a33a');
  for (const [x, z] of layout.bikes) {
    bikes(solid, x - 0.95, z, 3);
    // Il casco lasciato sul manubrio.
    solid.add(
      new CapsuleGeometry(0.1, 0.06, 2, 8).rotateX(Math.PI / 2).scale(1, 0.7, 1),
      C.amber,
      x,
      0.99,
      z + 0.52,
    );
  }
}
