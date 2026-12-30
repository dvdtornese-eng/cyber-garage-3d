// Il vaso che la stampante grande sta facendo: la parte finita arriva da Blender (scripts/stanze/stampa.py),
// quella che manca è una rete di luce. La formula è la stessa.

import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
} from 'three';

/** Altezza del vaso finito e quota già stampata. */
export const TALL = 1.5;
export const DONE = 0.56;

/** Raggio del vaso alla quota `t` (da 0 a 1) e nella direzione `angle`. */
export function vaseRadius(t: number, angle: number): number {
  return (0.36 + 0.13 * Math.sin(t * 5.2 + 0.2) - 0.06 * t) * (1 + 0.13 * Math.cos(6 * (angle + t * 1.1)));
}

/** Gli strati che mancano, disegnati di luce sopra quelli fatti. */
export function missingLayers(): LineSegments {
  const [layers, steps] = [11, 48];
  const points: number[] = [];
  const point = (t: number, angle: number): void => {
    const radius = vaseRadius(t, angle);
    points.push(radius * Math.cos(angle), t * TALL, -radius * Math.sin(angle));
  };
  const at = (layer: number) => DONE + ((1 - DONE) * (layer + 0.6)) / (layers - 0.4);
  for (let layer = 0; layer < layers; layer++)
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      point(at(layer), angle);
      point(at(layer), ((i + 1) / steps) * Math.PI * 2);
      if (i % 4 === 0 && layer + 1 < layers) {
        point(at(layer), angle);
        point(at(layer + 1), angle);
      }
    }
  return new LineSegments(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)),
    new LineBasicMaterial({
      color: '#38b4ff',
      transparent: true,
      opacity: 0.7,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
}
