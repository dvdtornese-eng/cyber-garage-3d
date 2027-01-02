// I nascondigli: sulle cose vere della piazza, dalla sua pianta. `y` è il piano su cui sta l'oggetto.

import { layout } from '../../content/areas/campus';

export interface Spot {
  x: number;
  z: number;
  y: number;
  /** In una fioriera: «fra i fiori». */
  flowers?: true;
}

const { planters, benches, fountain, globe, lounge, tables, pergolaPosts, bikes, walls, garage } = layout;
const [lx, lz] = lounge.center;

/** Sul bordo di una fioriera, dal lato `side` (1 verso +Z). */
function planter(index: number, along: number, side: 1 | -1): Spot {
  const [x, z, , depth] = planters[index]!;
  return { x: x + along, z: z + (side * depth) / 2, y: 0.65, flowers: true };
}

/** Sul sedile di una panchina, dalla parte del viale. */
function bench(index: number): Spot {
  const [x, z] = benches[index]!;
  return { x: x - Math.sign(x) * 0.1, z: z - 0.6, y: 0.5 };
}

const onTable = ([x, z]: readonly [number, number]): Spot => ({ x: lx + x, z: lz + z, y: 0.78 });

/** Per terra, accanto a una rastrelliera. */
const byBikes = ([x, z]: readonly [number, number]): Spot => ({
  x: x + 1.5,
  z: z + 0.3,
  y: 0,
});

/** Lungo i muri del Garage, fuori: sul retro e sui fianchi. */
const back = (x: number): Spot => ({ x, z: garage.back - 0.5, y: 0 });
const side = (sign: 1 | -1, z: number): Spot => ({ x: sign * (garage.width / 2 + 0.5), z, y: 0 });

export const SPOTS: readonly Spot[] = [
  planter(0, -1.5, 1),
  planter(3, 1, 1),
  planter(4, -0.8, -1),
  planter(5, 1.5, -1),
  planter(6, 0.8, -1),
  bench(0),
  bench(1),
  // Sul bordo della fontana e sul gradino del globo.
  { x: fountain[0] + 0.8, z: fountain[1] + 2.56, y: 0.58 },
  { x: globe[0] - 2.4, z: globe[1] + 1, y: 0.31 },
  // La pergola: due tavolini e il piede di un montante.
  onTable(tables[0]),
  onTable(tables[2]),
  { x: lx + pergolaPosts[3][0], z: lz + pergolaPosts[3][1] + 0.35, y: 0.05 },
  byBikes(bikes[0]),
  byBikes(bikes[1]),
  back(-9),
  back(4),
  side(1, -26.5),
  side(-1, -24),
  // In cima a un muretto.
  { x: walls[2][0], z: walls[2][1] + 2, y: 0.65 },
];
