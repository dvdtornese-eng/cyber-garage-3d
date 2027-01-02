// L'inquadratura del tiro: mano, cestino e tutta la strada della pallina stanno sempre nel riquadro. Senza DOM.

import * as THREE from 'three';
import type { Level, Reach } from './logic';

export const FOV = 40;
/** Da che parte si guarda: di fianco, poco dall'alto. */
const FROM = new THREE.Vector3(0, 0.2, 1).normalize();
const TANGENT = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);

export interface Pose {
  /** Il punto guardato: avanti dal punto di lancio e in alto. */
  x: number;
  y: number;
  /** Quanto è aperto l'obiettivo, in gradi. */
  fov: number;
}

const look = new THREE.Vector3();
const spot = new THREE.Vector3();

/**
 * Punta la camera e apre l'obiettivo per un riquadro largo `ratio` volte l'altezza; `x` e `z` sono il punto di
 * lancio nella stanza. La camera resta dov'è a riposo, così niente di ciò che sta davanti va a coprire il
 * cestino: si gira e si allarga soltanto, e solo quanto serve a ciò che `flight` raggiunge.
 */
export function frameFor(
  level: Level,
  flight: Reach,
  ratio: number,
  rest: number,
  x: number,
  z: number,
  out: Pose,
): Pose {
  // Chi tira e il cestino stanno nel riquadro con poco margine: nei livelli corti si guarda da più vicino.
  const near = (level.distance + 1.4) / 2;
  const far = Math.max(near / (TANGENT * ratio), rest / TANGENT);
  spot.set(x + level.distance / 2, 0.98, z).addScaledVector(FROM, far);
  const left = Math.min(-0.7, flight.left - 0.3);
  const right = Math.max(level.distance + 0.7, flight.right + 0.3);
  // In alto resta libera la fascia delle scritte.
  const tall = (flight.top + 0.1) / 1.52;
  const half = Math.max(rest, tall);
  out.x = (left + right) / 2;
  out.y = tall > rest ? 0.84 * half : 0.98;
  const tangent = Math.max(half, (right - left) / 2 / ratio) / spot.distanceTo(look.set(x + out.x, out.y, z));
  out.fov = Math.max(FOV, 2 * THREE.MathUtils.radToDeg(Math.atan(tangent)));
  return out;
}

/** Mette la camera nella posa. Va chiamata subito dopo `frameFor`, che lascia il posto della camera. */
export function place(camera: THREE.PerspectiveCamera, pose: Pose, x: number, z: number): void {
  camera.position.copy(spot);
  camera.lookAt(look.set(x + pose.x, pose.y, z));
  camera.fov = pose.fov;
  camera.updateProjectionMatrix();
}
