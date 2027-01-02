// Le macchinine della pista: carrozzeria sagomata di lato, vetri scuri, gomme vere, adesivo con il numero.

import * as THREE from 'three';
import { mergeStill } from '../shell/merge';
import { painted, type Stage } from '../shell/stage';

/** Un decimetro della pista. */
export const S = 0.1;

const profile = (points: readonly (readonly [number, number])[], round: number) => {
  const shape = new THREE.Shape();
  const n = points.length;
  points.forEach((point, i) => {
    const before = points[(i + n - 1) % n]!;
    const after = points[(i + 1) % n]!;
    const toward = (to: readonly [number, number]) => {
      const far = Math.hypot(to[0] - point[0], to[1] - point[1]);
      const k = Math.min(0.45, round / far);
      return [(point[0] + (to[0] - point[0]) * k) * S, (point[1] + (to[1] - point[1]) * k) * S] as const;
    };
    const [a, b] = [toward(before), toward(after)];
    if (i) shape.lineTo(...a);
    else shape.moveTo(...a);
    shape.quadraticCurveTo(point[0] * S, point[1] * S, ...b);
  });
  shape.closePath();
  return shape;
};
const slab = (shape: THREE.Shape, wide: number, bevel: number) =>
  new THREE.ExtrudeGeometry(shape, {
    depth: (wide - bevel * 2) * S,
    bevelSize: bevel * S,
    bevelThickness: bevel * S,
    bevelSegments: 3,
    curveSegments: 4,
  }).translate(0, 0, (-wide / 2 + bevel) * S);

const sticker = (number: string, ink: string) =>
  painted(128, 128, (c) => {
    c.fillStyle = '#f7f1e2';
    c.beginPath();
    c.arc(64, 64, 60, 0, 7);
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 7;
    c.stroke();
    c.fillStyle = '#16130f';
    c.font = '800 86px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // Il numero si legge da chi gioca quando la macchina va verso destra.
    c.fillText(number, 64, 70);
  });

export function buildCar(stage: Stage, color: string, second: string, number: string) {
  const { mesh, standard, keep } = stage;
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paint = standard(color, 0.26, 0.15);
  const stripe = standard(second, 0.35);
  const rubber = standard('#151515', 0.85);
  const rim = standard('#cfd3d4', 0.28, 0.85);
  const glass = standard('#12191d', 0.08, 0.3);
  const white = keep(
    new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffe9b0', emissiveIntensity: 1.4 }),
  );
  const red = keep(
    new THREE.MeshStandardMaterial({ color: '#ff4030', emissive: '#ff2010', emissiveIntensity: 1.1 }),
  );
  const shell = profile(
    [
      [-0.98, 0.14],
      [-1.02, 0.44],
      [-0.56, 0.52],
      [0.34, 0.5],
      [0.94, 0.36],
      [1.04, 0.14],
    ],
    0.12,
  );
  mesh(slab(shell, 0.84, 0.05), paint, [0, 0, 0], body);
  // I parafanghi larghi sopra le ruote.
  for (const x of [-0.6, 0.62])
    mesh(
      new THREE.CylinderGeometry(0.27 * S, 0.27 * S, 0.96 * S, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(
        Math.PI / 2,
      ),
      paint,
      [x * S, 0.2 * S, 0],
      body,
    ).rotation.z = 0;
  const cabin = profile(
    [
      [-0.62, 0.48],
      [-0.4, 0.78],
      [0.08, 0.8],
      [0.42, 0.48],
    ],
    0.08,
  );
  mesh(slab(cabin, 0.68, 0.06), glass, [0, 0, 0], body);
  mesh(new THREE.BoxGeometry(0.5 * S, 0.035 * S, 0.58 * S), paint, [-0.16 * S, 0.81 * S, 0], body);
  for (const z of [-0.16, 0.16]) {
    const line = mesh(
      new THREE.BoxGeometry(0.56 * S, 0.012 * S, 0.1 * S),
      stripe,
      [0.68 * S, 0.445 * S, z * S],
      body,
    );
    line.rotation.z = -0.22;
    mesh(
      new THREE.BoxGeometry(0.4 * S, 0.012 * S, 0.1 * S),
      stripe,
      [-0.78 * S, 0.51 * S, z * S],
      body,
    ).rotation.z = 0.16;
  }
  for (const z of [-0.3, 0.3]) {
    mesh(new THREE.BoxGeometry(0.05 * S, 0.1 * S, 0.17 * S), white, [1.02 * S, 0.27 * S, z * S], body);
    mesh(new THREE.BoxGeometry(0.04 * S, 0.08 * S, 0.17 * S), red, [-1.03 * S, 0.33 * S, z * S], body);
    mesh(new THREE.BoxGeometry(0.05 * S, 0.2 * S, 0.04 * S), rubber, [-0.88 * S, 0.58 * S, z * S], body);
  }
  mesh(new THREE.BoxGeometry(0.24 * S, 0.035 * S, 0.92 * S), stripe, [-0.92 * S, 0.69 * S, 0], body);
  for (const x of [-0.6, 0.62])
    for (const side of [-1, 1]) {
      mesh(
        new THREE.CylinderGeometry(0.21 * S, 0.21 * S, 0.18 * S, 20).rotateX(Math.PI / 2),
        rubber,
        [x * S, 0.21 * S, side * 0.42 * S],
        body,
      );
      mesh(
        new THREE.CylinderGeometry(0.12 * S, 0.12 * S, 0.02 * S, 12).rotateX(Math.PI / 2),
        rim,
        [x * S, 0.21 * S, side * 0.515 * S],
        body,
      );
    }
  mergeStill(body, [], keep);
  const badge = mesh(
    new THREE.CircleGeometry(0.23 * S, 28).rotateX(-Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ map: keep(sticker(number, color)), roughness: 0.4 })),
    [-0.16 * S, 0.832 * S, 0],
    body,
  );
  badge.castShadow = false;
  return { group, body };
}
