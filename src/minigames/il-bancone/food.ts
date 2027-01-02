// Le quattro cose che si servono, ognuna in un disegno solo con i colori nei vertici.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { scatter } from '../shell/stage';
import { tinted } from '../shell/tinted';

const lathe = (points: readonly (readonly [number, number])[], sides = 28) =>
  new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    sides,
  );

export function cookie(): THREE.BufferGeometry {
  const chips = Array.from({ length: 9 }, (_, i): [THREE.BufferGeometry, string] => {
    const turn = i * 2.4;
    const far = 0.012 + Math.sqrt(i / 9) * 0.036;
    return [
      new THREE.IcosahedronGeometry(0.0085 + scatter(i) * 0.003, 0)
        .rotateX(i)
        .translate(Math.cos(turn) * far, 0.021, Math.sin(turn) * far),
      '#3a1d0e',
    ];
  });
  return tinted([
    [
      lathe([
        [0.001, 0],
        [0.05, 0.001],
        [0.06, 0.009],
        [0.054, 0.018],
        [0.03, 0.023],
        [0.001, 0.024],
      ]),
      '#c98a43',
    ],
    ...chips,
  ]);
}

export function coffee(): THREE.BufferGeometry {
  return tinted([
    [
      lathe([
        [0.001, 0],
        [0.03, 0],
        [0.062, 0.008],
        [0.065, 0.012],
        [0.03, 0.006],
        [0.001, 0.006],
      ]),
      '#f3ecdd',
    ],
    [
      lathe([
        [0.001, 0.007],
        [0.024, 0.007],
        [0.033, 0.022],
        [0.041, 0.064],
        [0.037, 0.064],
        [0.03, 0.03],
        [0.001, 0.026],
      ]),
      '#f3ecdd',
    ],
    [new THREE.TorusGeometry(0.016, 0.0048, 8, 18).translate(0.048, 0.04, 0), '#f3ecdd'],
    [new THREE.CylinderGeometry(0.0375, 0.0375, 0.002, 28).translate(0, 0.056, 0), '#3b1f10'],
    [new THREE.TorusGeometry(0.03, 0.0045, 6, 28).rotateX(Math.PI / 2).translate(0, 0.0565, 0), '#b9793c'],
  ]);
}

export function juice(): THREE.BufferGeometry {
  const slice = (radius: number, depth: number, x = 0) =>
    new THREE.CylinderGeometry(radius, radius, depth, 24)
      .rotateX(Math.PI / 2)
      .rotateY(0.5)
      .translate(0.03 + x, 0.118, 0);
  return tinted([
    [
      lathe([
        [0.001, 0.004],
        [0.026, 0.004],
        [0.033, 0.096],
        [0.001, 0.097],
      ]),
      '#ff9416',
    ],
    [
      lathe([
        [0.001, 0],
        [0.027, 0],
        [0.0275, 0.008],
        [0.001, 0.008],
      ]),
      '#e9f4f2',
    ],
    [
      lathe([
        [0.0325, 0.094],
        [0.036, 0.096],
        [0.037, 0.114],
        [0.0345, 0.114],
        [0.0325, 0.096],
      ]),
      '#e9f4f2',
    ],
    [slice(0.03, 0.008), '#ff8a12'],
    [slice(0.025, 0.0095), '#ffd36b'],
    [new THREE.CylinderGeometry(0.0038, 0.0038, 0.12, 8).rotateZ(0.24).translate(-0.022, 0.1, 0), '#e0352b'],
  ]);
}

export function toast(): THREE.BufferGeometry {
  const layer = (wide: number, high: number, y: number, tone: string): [THREE.BufferGeometry, string] => [
    new RoundedBoxGeometry(wide, high, wide * 0.94, 2, Math.min(high / 2.2, 0.008)).translate(0, y, 0),
    tone,
  ];
  return tinted([
    [
      lathe([
        [0.001, 0],
        [0.055, 0],
        [0.082, 0.008],
        [0.08, 0.011],
        [0.05, 0.005],
        [0.001, 0.005],
      ]),
      '#f3ecdd',
    ],
    layer(0.1, 0.019, 0.016, '#a8622a'),
    layer(0.094, 0.02, 0.0165, '#e2ab63'),
    layer(0.106, 0.006, 0.029, '#ffcf3a'),
    layer(0.102, 0.006, 0.0345, '#e5807c'),
    layer(0.1, 0.019, 0.047, '#a8622a'),
    layer(0.09, 0.0205, 0.0475, '#d99a50'),
    ...[-0.026, 0, 0.026].map((x): [THREE.BufferGeometry, string] => [
      new THREE.BoxGeometry(0.007, 0.002, 0.08).translate(x, 0.0585, 0),
      '#7a3d16',
    ]),
  ]);
}

export const FOOD = [cookie, coffee, juice, toast] as const;
