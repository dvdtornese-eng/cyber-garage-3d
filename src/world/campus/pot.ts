// Il vaso di Nives: le forme che servono sia a chi passa in piazza sia al gioco «La goccia giusta».
// L'origine è sotto il fondo del vaso.

import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  LatheGeometry,
  Vector2,
} from 'three';

export const POT = { radius: 0.19, height: 0.25, soil: 0.205 } as const;

/** Vaso di coccio col suo bordo e il sottovaso: profilo tornito, fuori e dentro. */
export function potGeometry(sides = 28): LatheGeometry {
  const profile = [
    [0, 0.002],
    [0.17, 0.002],
    [0.18, 0.026],
    [0.165, 0.028],
    [0.132, 0.022],
    [0.16, 0.1],
    [0.184, 0.205],
    [0.2, 0.208],
    [0.205, 0.246],
    [0.196, 0.254],
    [0.177, 0.248],
    [0.17, 0.19],
  ] as const;
  return new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    sides,
  );
}

/** La terra: un disco appena mosso. */
export function soilGeometry(): BufferGeometry {
  const geometry = new CircleGeometry(0.176, 28).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let i = 1; i < position.count; i++)
    position.setY(
      i,
      Math.sin(i * 7.3) * 0.004 - (Math.hypot(position.getX(i), position.getZ(i)) > 0.17 ? 0.01 : 0),
    );
  position.setY(0, 0.012);
  geometry.computeVertexNormals();
  return geometry.translate(0, POT.soil, 0);
}

/** Le zampe e la scheda del sensore piantato nella terra. */
export function sensorProngs(x: number, z: number): BufferGeometry[] {
  return [-0.012, 0.012].map((dx) =>
    new CylinderGeometry(0.004, 0.003, 0.07, 6).translate(x + dx, POT.soil + 0.025, z),
  );
}

/** Regioni del foglio disegnato delle foglie: [u, v, largo, alto]. */
export const LEAF_SHEET = {
  blade: [0, 0, 0.625, 1],
  stalk: [0.66, 0, 0.06, 1],
  petal: [0.75, 0.5, 0.25, 0.5],
  heart: [0.75, 0, 0.25, 0.4],
} as const;

interface Leaf {
  /** Da che parte guarda, in radianti attorno al vaso (0 verso chi guarda). */
  readonly turn: number;
  readonly stalk: number;
  readonly long: number;
  readonly wide: number;
  /** Quanto parte in alto e quanto si piega lungo la strada, in radianti. */
  readonly rise: number;
  readonly bend: number;
  /** Quanto si affloscia rispetto alle altre. */
  readonly weight: number;
  readonly flower: boolean;
}

/** Quanto è cresciuta: allunga e allarga tutte le foglie insieme. */
const GROWN = 1.18;

const leaf = (
  turn: number,
  stalk: number,
  long: number,
  wide: number,
  rise: number,
  bend: number,
  weight = 1,
  flower = false,
): Leaf => ({
  turn,
  stalk: stalk * GROWN,
  long: long * GROWN,
  wide: wide * GROWN * 1.06,
  rise,
  bend,
  weight,
  flower,
});

/** Un giglio della pace: foglie lunghe ad arco, due fiori bianchi in mezzo. */
export const LEAVES: readonly Leaf[] = [
  leaf(0.35, 0.1, 0.23, 0.105, 0.85, 1.2),
  leaf(-0.5, 0.11, 0.22, 0.1, 0.95, 1.25, 1.1),
  leaf(1.35, 0.12, 0.22, 0.095, 1.05, 1.1, 0.9),
  leaf(-1.45, 0.11, 0.23, 0.1, 1, 1.2),
  leaf(2.35, 0.13, 0.24, 0.1, 1.15, 0.9, 0.85),
  leaf(-2.4, 0.13, 0.23, 0.095, 1.1, 1, 1.1),
  leaf(3.14, 0.14, 0.25, 0.105, 1.25, 0.8, 0.8),
  leaf(0.9, 0.17, 0.21, 0.085, 1.35, 0.9, 1.15),
  leaf(-0.95, 0.18, 0.22, 0.09, 1.3, 0.85),
  leaf(2.85, 0.19, 0.22, 0.085, 1.4, 0.7, 0.9),
  leaf(0.05, 0.05, 0.17, 0.085, 0.6, 1.25, 0.8),
  leaf(-2.9, 0.18, 0.2, 0.08, 1.42, 0.6, 1.2),
  leaf(-2.2, 0.22, 0.09, 0.056, 1.42, 0.25, 0.75, true),
  leaf(2.1, 0.2, 0.08, 0.05, 1.3, 0.3, 0.9, true),
];

const STALK = 4;
const BLADE = 10;
const ACROSS = [-1, -0.55, 0, 0.55, 1] as const;

/** La larghezza lungo la foglia: tonda alla base, a punta in cima. */
const outline = (t: number): number => Math.max(0, Math.sin(Math.PI * Math.min(1, t ** 0.72))) ** 0.8;

/** Le foglie di una pianta, in una geometria sola che si piega sul posto. */
export function createPlant(leaves: readonly Leaf[] = LEAVES) {
  const perLeaf = (STALK + 1) * 2 + (BLADE + 1) * ACROSS.length + 12;
  const count = perLeaf * leaves.length;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index: number[] = [];
  const geometry = new BufferGeometry();
  let at = 0;

  function put(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    position[at * 3] = x;
    position[at * 3 + 1] = y;
    position[at * 3 + 2] = z;
    const length = Math.hypot(nx, ny, nz) || 1;
    normal[at * 3] = nx / length;
    normal[at * 3 + 1] = ny / length;
    normal[at * 3 + 2] = nz / length;
    at += 1;
  }

  // Ciò che non cambia: disegno e triangoli.
  leaves.forEach((spec, n) => {
    const start = n * perLeaf;
    let v = start;
    const map = (region: readonly [number, number, number, number], a: number, b: number) => {
      uv[v * 2] = region[0] + a * region[2];
      uv[v * 2 + 1] = region[1] + b * region[3];
      v += 1;
    };
    const grid = (from: number, rows: number, columns: number) => {
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < columns - 1; c++) {
          const a = from + r * columns + c;
          index.push(a, a + 1, a + columns + 1, a, a + columns + 1, a + columns);
        }
    };
    for (let i = 0; i <= STALK; i++) for (let k = 0; k < 2; k++) map(LEAF_SHEET.stalk, k, i / STALK);
    const face = spec.flower ? LEAF_SHEET.petal : LEAF_SHEET.blade;
    for (let i = 0; i <= BLADE; i++) for (const k of ACROSS) map(face, (k + 1) / 2, i / BLADE);
    // Lo spadice: tre strisce in croce, solo nei fiori.
    for (let i = 0; i < 12; i++) map(LEAF_SHEET.heart, i % 2, Math.floor((i % 4) / 2));
    const blade = start + (STALK + 1) * 2;
    grid(start, STALK, 2);
    grid(blade, BLADE, ACROSS.length);
    const heart = blade + (BLADE + 1) * ACROSS.length;
    for (let i = 0; i < 3; i++) grid(heart + i * 4, 1, 2);
  });

  function write(spec: Leaf, droop: number): void {
    const sag = droop * spec.weight;
    const sin = Math.sin(spec.turn);
    const cos = Math.cos(spec.turn);
    const total = spec.stalk + spec.long;
    const rise = spec.rise - sag * 0.7;
    const bend = spec.bend + sag * (spec.flower ? 1.5 : 2.3);
    let x = sin * 0.022;
    let y: number = POT.soil;
    let z = cos * 0.022;
    let along = 0;
    let up = rise;
    const advance = (step: number) => {
      up = rise - bend * ((along + step / 2) / total) ** 2;
      along += step;
      x += sin * Math.cos(up) * step;
      y += Math.sin(up) * step;
      z += cos * Math.cos(up) * step;
      // Chi ricade si appoggia sul bordo del vaso, o sul banco: non li attraversa.
      const out = Math.hypot(x, z);
      if (out < POT.radius + 0.025 && y < POT.height + 0.012 && along > 0.06) y = POT.height + 0.012;
      if (y < 0.02) y = 0.02;
    };
    for (let i = 0; i <= STALK; i++) {
      if (i) advance(spec.stalk / STALK);
      const half = 0.0065 - i * 0.0006;
      for (const k of [-1, 1]) put(x + cos * half * k, y, z - sin * half * k, sin, 0.4, cos);
    }
    let tipX = x;
    let tipY = y;
    let tipZ = z;
    for (let i = 0; i <= BLADE; i++) {
      if (i) advance(spec.long / BLADE);
      const t = i / BLADE;
      const width = outline(t);
      const half = (spec.wide / 2) * width;
      // Perpendicolare alla nervatura, verso l'alto della foglia.
      const ux = -sin * Math.sin(up);
      const uy = Math.cos(up);
      const uz = -cos * Math.sin(up);
      for (const k of ACROSS) {
        const cup = (spec.flower ? 0.75 : 0.38) * half * k * k;
        const wave = Math.abs(k) === 1 ? Math.sin(t * 15 + spec.turn * 3) * 0.005 * width : 0;
        const lift = cup + wave;
        const tilt = k * (spec.flower ? 1.2 : 0.65);
        put(
          x + cos * half * k + ux * lift,
          y + uy * lift,
          z - sin * half * k + uz * lift,
          ux - cos * tilt,
          uy,
          uz + sin * tilt,
        );
      }
      if (i === 1) [tipX, tipY, tipZ] = [x, y, z];
    }
    // Lo spadice si alza dal cuore del fiore.
    const tall = spec.flower ? spec.long * 0.6 : 0;
    const ux = -sin * Math.sin(up);
    const uz = -cos * Math.sin(up);
    const bx = tipX + ux * 0.008;
    const by = tipY + Math.cos(up) * 0.008;
    const bz = tipZ + uz * 0.008;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      const dx = Math.cos(a) * (spec.flower ? 0.007 : 0);
      const dz = Math.sin(a) * (spec.flower ? 0.007 : 0);
      for (const h of [0, 1])
        for (const k of [-1, 1])
          put(
            bx + dx * k + sin * Math.cos(up) * tall * h,
            by + Math.sin(up) * tall * h,
            bz + dz * k + cos * Math.cos(up) * tall * h,
            -dz,
            0.3,
            dx,
          );
    }
  }

  function shape(droop: number): void {
    leaves.forEach((spec, n) => {
      at = n * perLeaf;
      write(spec, droop);
    });
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('normal').needsUpdate = true;
  }

  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  shape(0);
  geometry.computeBoundingSphere();
  return { geometry, shape, leaves: leaves.length, perLeaf };
}
