// Figure leggere (circa 400 triangoli) per chi passa nella piazza: si guardano solo da lontano, dalle finestre.

import { BoxGeometry, CapsuleGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry } from 'three';
import type { Batch } from './kit';

export interface Look {
  coat: string;
  skin: string;
  hair: string;
  bag?: string;
}

/**
 * Busto, testa e braccia, rivolti verso +Z e poi girati di `turn`. `reach` porta le braccia avanti, come di chi
 * tiene o tocca qualcosa.
 */
export function torso(
  batch: Batch,
  { coat, skin, hair, bag }: Look,
  x = 0,
  z = 0,
  turn = 0,
  reach = 0,
): void {
  const put = (geometry: Parameters<Batch['add']>[0], color: string) =>
    batch.add(geometry, color, x, 0, z, turn);
  put(new CapsuleGeometry(0.19, 0.34, 2, 8).scale(1.1, 1, 0.75).translate(0, 1.17, 0), coat);
  put(new IcosahedronGeometry(0.135, 1).scale(0.92, 1.05, 0.95).translate(0, 1.66, 0), skin);
  put(new CylinderGeometry(0.05, 0.06, 0.1, 6).translate(0, 1.5, 0), skin);
  // Occhi e naso: senza, da vicino sembra un manichino.
  for (const side of [-1, 1])
    put(new BoxGeometry(0.028, 0.018, 0.01).translate(side * 0.043, 1.672, 0.127), hair);
  put(new BoxGeometry(0.022, 0.04, 0.022).translate(0, 1.64, 0.13), skin);
  put(
    new SphereGeometry(0.148, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55)
      .rotateX(-0.35)
      .translate(0, 1.675, -0.008),
    hair,
  );
  for (const side of [-1, 1]) {
    put(
      new CylinderGeometry(0.056, 0.046, 0.31, 5).rotateZ(side * 0.1).translate(side * 0.262, 1.24, 0),
      coat,
    );
    // Avambraccio e mano si piegano al gomito.
    const fore = (geometry: CylinderGeometry | IcosahedronGeometry, color: string) =>
      put(geometry.rotateX(-reach).translate(side * 0.28, 1.1, 0), color);
    fore(new CylinderGeometry(0.046, 0.034, 0.28, 5).translate(0, -0.14, 0), coat);
    fore(new IcosahedronGeometry(0.043, 0).translate(0, -0.31, 0), skin);
  }
  if (bag) put(new CylinderGeometry(0.16, 0.18, 0.4, 7).scale(1, 1, 0.55).translate(0, 1.2, -0.2), bag);
}

export const TROUSERS = '#2b2f3a';
export const SHOES = '#d9d4c8';

/** Una gamba con la sua scarpa, dall'anca (a quota zero) in giù. */
export function leg(batch: Batch, x = 0, y = 0, z = 0): void {
  batch.cylinder(0.075, 0.055, 0.78, TROUSERS, x, y - 0.39, z, 6);
  batch.box(0.11, 0.08, 0.24, SHOES, x, y - 0.8, z + 0.04);
}
