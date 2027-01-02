// I guanti del visore: una mano continua, ricavata da poche forme fuse fra loro, non un insieme di pezzi.

import * as THREE from 'three';

type Point = readonly [number, number, number];
/** Da un punto all'altro, con lo spessore che cambia. */
interface Limb {
  from: Point;
  to: Point;
  thick: readonly [number, number];
}

/** La destra vista dal dorso: dita in su, pollice a sinistra, palmo verso -z. Il polso è nell'origine. */
const FINGERS: readonly (readonly [Point, Point, Point, number])[] = [
  [[-0.135, 0.45, 0.005], [-0.165, 0.63, -0.02], [-0.175, 0.77, -0.075], 0.05],
  [[-0.045, 0.47, 0.01], [-0.055, 0.68, -0.02], [-0.06, 0.84, -0.085], 0.052],
  [[0.045, 0.46, 0.005], [0.06, 0.65, -0.03], [0.068, 0.79, -0.095], 0.05],
  [[0.13, 0.42, -0.005], [0.165, 0.57, -0.035], [0.18, 0.68, -0.09], 0.043],
];
const THUMB: readonly [Point, Point, Point] = [
  [-0.11, 0.15, -0.03],
  [-0.245, 0.3, -0.075],
  [-0.3, 0.44, -0.11],
];
const LIMBS: readonly Limb[] = [
  ...FINGERS.flatMap(([base, middle, tip, r]): Limb[] => [
    { from: [base[0] * 0.75, 0.2, -0.005], to: base, thick: [0.075, r * 1.12] },
    { from: base, to: middle, thick: [r * 1.06, r] },
    { from: middle, to: tip, thick: [r, r * 0.84] },
  ]),
  { from: THUMB[0], to: THUMB[1], thick: [0.088, 0.062] },
  { from: THUMB[1], to: THUMB[2], thick: [0.062, 0.05] },
  { from: [-0.07, 0.03, 0], to: [-0.085, 0.3, -0.005], thick: [0.085, 0.085] },
  { from: [0.06, 0.03, 0], to: [0.085, 0.3, -0.01], thick: [0.08, 0.085] },
  { from: [0, -0.16, 0], to: [0, 0.06, 0], thick: [0.115, 0.115] },
];
const BLEND = 0.022;
const CELL = 0.019;
const LOW: Point = [-0.4, -0.14, -0.2];
const SIZE: readonly [number, number, number] = [36, 56, 19];

/** Distanza dalla pelle del guanto: negativa dentro. */
function distance(x: number, y: number, z: number): number {
  let d = 1;
  for (const { from, to, thick } of LIMBS) {
    const ax = to[0] - from[0];
    const ay = to[1] - from[1];
    const az = to[2] - from[2];
    const px = x - from[0];
    const py = y - from[1];
    const pz = z - from[2];
    const t = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az)));
    const one =
      Math.hypot(px - ax * t, py - ay * t, (pz - az * t) * 1.12) - (thick[0] + (thick[1] - thick[0]) * t);
    const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (d - one)) / BLEND));
    d = d + (one - d) * h - BLEND * h * (1 - h);
  }
  return d;
}

/** Superficie della mano: un vertice per ogni cella attraversata, un riquadro per ogni spigolo. */
function skin(): THREE.BufferGeometry {
  const [nx, ny, nz] = SIZE;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        field[at(i, j, k)] = distance(LOW[0] + i * CELL, LOW[1] + j * CELL, LOW[2] + k * CELL);
  const points: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cells = new Int32Array(nx * ny * nz).fill(-1);
  const cloth = new THREE.Color('#d9d5cb');
  const grip = new THREE.Color('#2b3034');
  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let count = 0;
        let x = 0;
        let y = 0;
        let z = 0;
        for (let axis = 0; axis < 3; axis++)
          for (let side = 0; side < 4; side++) {
            const u = side & 1;
            const v = side >> 1;
            const a: [number, number, number] =
              axis === 0 ? [i, j + u, k + v] : axis === 1 ? [i + u, j, k + v] : [i + u, j + v, k];
            const b: [number, number, number] = [a[0], a[1], a[2]];
            b[axis]! += 1;
            const from = field[at(...a)]!;
            const to = field[at(...b)]!;
            if (from < 0 === to < 0) continue;
            const t = from / (from - to);
            count += 1;
            x += a[0] + (b[0] - a[0]) * t;
            y += a[1] + (b[1] - a[1]) * t;
            z += a[2] + (b[2] - a[2]) * t;
          }
        if (!count) continue;
        x = LOW[0] + (x / count) * CELL;
        y = LOW[1] + (y / count) * CELL;
        z = LOW[2] + (z / count) * CELL;
        cells[at(i, j, k)] = points.length / 3;
        // Il vertice si appoggia esattamente sulla pelle: senza, le dita verrebbero a gradini.
        const e = 0.006;
        for (let pass = 0; pass < 3; pass++) {
          normal
            .set(
              distance(x + e, y, z) - distance(x - e, y, z),
              distance(x, y + e, z) - distance(x, y - e, z),
              distance(x, y, z + e) - distance(x, y, z - e),
            )
            .normalize();
          const off = distance(x, y, z);
          x -= normal.x * off;
          y -= normal.y * off;
          z -= normal.z * off;
        }
        points.push(x, y, z);
        normals.push(normal.x, normal.y, normal.z);
        // Il palmo e i polpastrelli sono di gomma scura, il dorso di tessuto chiaro.
        const palm = THREE.MathUtils.smoothstep(-normal.z, 0.05, 0.3);
        color.copy(cloth).lerp(grip, palm);
        colors.push(color.r, color.g, color.b);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++)
        for (let axis = 0; axis < 3; axis++) {
          const here = field[at(i, j, k)]! < 0;
          const next = field[at(i + Number(axis === 0), j + Number(axis === 1), k + Number(axis === 2))]! < 0;
          if (here === next) continue;
          const back = (du: number, dv: number) =>
            axis === 0
              ? cells[at(i, j - du, k - dv)]!
              : axis === 1
                ? cells[at(i - dv, j, k - du)]!
                : cells[at(i - du, j - dv, k)]!;
          const quad = [back(0, 0), back(1, 0), back(1, 1), back(0, 1)];
          if (quad.some((v) => v < 0)) continue;
          const [a, b, c, d] = here ? quad : [quad[3]!, quad[2]!, quad[1]!, quad[0]!];
          indices.push(a!, b!, c!, a!, c!, d!);
        }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Il filo di luce cucito sul dorso: dal polsino a ogni dito. */
function threads(): THREE.BufferGeometry[] {
  return FINGERS.map(([base, middle, tip, r]) => {
    const lift = ([x, y, z]: Point, by: number) => new THREE.Vector3(x, y, z + by);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(base[0] * 0.45, 0.06, 0.1),
      new THREE.Vector3(base[0] * 0.78, 0.26, 0.086),
      lift(base, r * 1.02),
      lift(middle, r * 0.93),
      lift(tip, r * 0.72),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.0065, 5);
  });
}

export interface GloveParts {
  skin: THREE.BufferGeometry;
  threads: THREE.BufferGeometry[];
}

export const gloveParts = (): GloveParts => ({ skin: skin(), threads: threads() });
