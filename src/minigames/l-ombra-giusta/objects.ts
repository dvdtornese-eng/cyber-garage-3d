// Gli oggetti da mettere sul sostegno, in metri attorno al loro centro. Le stesse forme si vedono sul tavolo
// e fanno l'ombra: per questo stanno qui, senza scena e senza materiali.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Look = 'steel' | 'dark' | 'white' | 'orange' | 'teal' | 'wood';
export interface Part {
  geometry: THREE.BufferGeometry;
  look: Look;
}
export type Shape = 'propeller' | 'mug' | 'gear' | 'byte' | 'seat' | 'bike';

type Point = readonly [number, number, number];
const part = (look: Look, geometry: THREE.BufferGeometry): Part => ({ look, geometry });
const box = (w: number, h: number, d: number, [x, y, z]: Point, radius = 0.008) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2)).translate(x, y, z);
const ball = (radius: number, [x, y, z]: Point) =>
  new THREE.SphereGeometry(radius, 16, 12).translate(x, y, z);
const disc = (radius: number, height: number, [x, y, z]: Point, sides = 32) =>
  new THREE.CylinderGeometry(radius, radius, height, sides).translate(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/** Un tondino da un punto all'altro. */
function rod(from: Point, to: Point, radius: number): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const along = new THREE.Vector3(...to).sub(a);
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), 10);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  a.addScaledVector(along, 0.5);
  return geometry.translate(a.x, a.y, a.z);
}

/** Un profilo piatto (in xy) con il suo spessore e lo spigolo smussato. */
function plate(outline: THREE.Shape, depth: number): THREE.BufferGeometry {
  const bevel = depth * 0.18;
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: depth - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  return geometry.translate(0, 0, -(depth - bevel * 2) / 2);
}

function propeller(): Part[] {
  const blade = new THREE.Shape();
  blade.moveTo(-0.022, 0.03);
  blade.bezierCurveTo(-0.07, 0.08, -0.06, 0.2, 0.004, 0.22);
  blade.bezierCurveTo(0.05, 0.2, 0.035, 0.1, 0.022, 0.03);
  const blades = [0, 1, 2].map((i) =>
    part(
      'orange',
      plate(blade, 0.014)
        .rotateY(0.35)
        .rotateZ((i * Math.PI * 2) / 3),
    ),
  );
  return [
    ...blades,
    part('steel', disc(0.045, 0.06, [0, 0, 0]).rotateX(Math.PI / 2)),
    part('dark', new THREE.ConeGeometry(0.034, 0.07, 24).rotateX(Math.PI / 2).translate(0, 0, 0.065)),
  ];
}

function mug(): Part[] {
  const profile = [
    [0, -0.13],
    [0.095, -0.13],
    [0.105, -0.115],
    [0.105, 0.125],
    [0.1, 0.132],
    [0.092, 0.125],
    [0.09, -0.108],
    [0, -0.11],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return [
    part('white', new THREE.LatheGeometry(profile, 40)),
    part(
      'white',
      new THREE.TorusGeometry(0.074, 0.022, 12, 32, Math.PI).rotateZ(-Math.PI / 2).translate(0.102, 0, 0),
    ),
    part('orange', new THREE.CylinderGeometry(0.1065, 0.1065, 0.035, 40, 1, true).translate(0, -0.06, 0)),
  ];
}

function gear(): Part[] {
  const teeth = 10;
  const outline = new THREE.Shape();
  for (let i = 0; i < teeth * 4; i++) {
    const angle = ((i - 0.5) / (teeth * 4)) * Math.PI * 2;
    const radius = i % 4 < 2 ? 0.21 : 0.17;
    const point = [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
    if (i) outline.lineTo(...point);
    else outline.moveTo(...point);
  }
  // Quattro asole e il foro dell'albero: dal davanti ci passa la luce.
  for (let i = 0; i < 4; i++) {
    const hole = new THREE.Path();
    const from = (i * Math.PI) / 2 + 0.25;
    hole.absarc(0, 0, 0.135, from, from + 1.05, false);
    hole.absarc(0, 0, 0.075, from + 1.05, from, true);
    outline.holes.push(hole);
  }
  const axle = new THREE.Path();
  axle.absarc(0, 0, 0.028, 0, Math.PI * 2, true);
  outline.holes.push(axle);
  return [
    part('steel', plate(outline, 0.055)),
    part('dark', new THREE.TorusGeometry(0.045, 0.014, 10, 32).translate(0, 0, 0.032)),
    part('dark', new THREE.TorusGeometry(0.045, 0.014, 10, 32).translate(0, 0, -0.032)),
  ];
}

/** BYTE in piccolo: testa con la visiera davanti (+z), antenna, zaino dietro, braccia e cingoli. */
function byte(): Part[] {
  return [
    part('white', box(0.2, 0.14, 0.15, [0, 0.085, 0], 0.045)),
    part('dark', box(0.15, 0.07, 0.03, [0, 0.085, 0.082], 0.014)),
    part('steel', rod([0.05, 0.15, -0.02], [0.05, 0.22, -0.05], 0.007)),
    part('orange', ball(0.018, [0.05, 0.225, -0.052])),
    part('dark', disc(0.028, 0.035, [0, 0, 0])),
    part('white', box(0.15, 0.13, 0.11, [0, -0.075, 0], 0.04)),
    part('orange', box(0.1, 0.09, 0.05, [0, -0.065, -0.085], 0.015)),
    ...[-1, 1].flatMap((side) => [
      part('steel', rod([side * 0.09, -0.04, 0], [side * 0.125, -0.09, 0.075], 0.014)),
      part('dark', ball(0.022, [side * 0.127, -0.093, 0.08])),
      part('dark', box(0.055, 0.06, 0.19, [side * 0.075, -0.175, 0.005], 0.028)),
    ]),
  ];
}

/** Due oggetti su un sostegno solo: la sedia e, sul sedile, la tazza. */
function seat(): Part[] {
  const legs = [-0.085, 0.085].flatMap((x) =>
    [-0.085, 0.085].map((z) => part('dark', rod([x, -0.03, z], [x * 1.25, -0.2, z * 1.25], 0.012))),
  );
  return [
    ...legs,
    part('wood', box(0.22, 0.025, 0.21, [0, -0.02, 0])),
    part('dark', rod([-0.09, -0.02, -0.09], [-0.095, 0.19, -0.12], 0.012)),
    part('dark', rod([0.09, -0.02, -0.09], [0.095, 0.19, -0.12], 0.012)),
    part('wood', box(0.23, 0.075, 0.022, [0, 0.16, -0.117])),
    ...mug().map(({ geometry, look }) =>
      part(look === 'white' ? 'teal' : look, geometry.scale(0.5, 0.5, 0.5).translate(0.015, 0.06, 0.03)),
    ),
  ];
}

function bike(): Part[] {
  const wheel = (x: number) => [
    part('dark', new THREE.TorusGeometry(0.1, 0.016, 10, 40).translate(x, -0.07, 0)),
    part(
      'steel',
      disc(0.016, 0.045, [0, 0, 0], 12)
        .rotateX(Math.PI / 2)
        .translate(x, -0.07, 0),
    ),
    ...[0, 1, 2, 3].map((i) =>
      part(
        'steel',
        box(0.19, 0.005, 0.005, [0, 0, 0], 0.002)
          .rotateZ((i * Math.PI) / 4)
          .translate(x, -0.07, 0),
      ),
    ),
  ];
  const tube = (from: Point, to: Point, radius = 0.011) => part('teal', rod(from, to, radius));
  const back: Point = [-0.14, -0.07, 0];
  const crank: Point = [-0.015, -0.08, 0];
  const saddle: Point = [-0.06, 0.08, 0];
  const head: Point = [0.095, 0.07, 0];
  return [
    ...wheel(-0.14),
    ...wheel(0.14),
    tube(back, crank),
    tube(back, saddle),
    tube(crank, saddle),
    tube(crank, head),
    tube(saddle, head),
    tube(head, [0.14, -0.07, 0]),
    tube(head, [0.085, 0.13, 0]),
    part('dark', rod([0.085, 0.13, -0.08], [0.085, 0.13, 0.08], 0.011)),
    part('dark', box(0.075, 0.022, 0.035, [-0.065, 0.11, 0], 0.01)),
    part('steel', rod(saddle, [-0.065, 0.11, 0], 0.008)),
    part(
      'steel',
      disc(0.032, 0.012, [0, 0, 0], 20)
        .rotateX(Math.PI / 2)
        .translate(...crank),
    ),
    part('dark', box(0.04, 0.012, 0.03, [-0.015, -0.12, 0.05], 0.004)),
    part('dark', box(0.04, 0.012, 0.03, [-0.015, -0.04, -0.05], 0.004)),
    part('steel', rod([-0.015, -0.04, -0.035], [-0.015, -0.12, 0.035], 0.006)),
  ];
}

const SHAPES: Record<Shape, () => Part[]> = { propeller, mug, gear, byte, seat, bike };

export const buildShape = (shape: Shape): Part[] => SHAPES[shape]();
