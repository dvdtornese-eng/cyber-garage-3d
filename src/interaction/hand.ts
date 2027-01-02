// Dove mette la mano chi usa una postazione: verso il suo oggetto. Di solito il nodo della scena è solo un segnaposto
// al centro della cosa (la sua forma è fusa nella stanza); se ha forme proprie si tocca il punto più vicino al petto.

import { Box3, Vector3, type Object3D } from 'three';
import type { Vec3 } from '../contracts';

/** Altezza del petto e quanto arriva il braccio, in metri. */
const CHEST = 1.1;
const ARM = 0.7;
const LOW = 0.75;
/** Poco sopra il piano di un banco. */
const TOP = 1;
const HIGH = 1.35;

export function handTarget(player: Vec3, station: Vec3, node?: Object3D): Vec3 | undefined {
  const chest = new Vector3(player[0], player[1] + CHEST, player[2]);
  const point = new Vector3(station[0], player[1] + TOP, station[2]);
  if (node) {
    const box = new Box3().setFromObject(node);
    if (box.isEmpty()) {
      node.getWorldPosition(point);
      point.y = player[1] + TOP;
    } else box.clampPoint(chest, point);
  }
  const dx = point.x - chest.x;
  const dz = point.z - chest.z;
  const away = Math.hypot(dx, dz);
  // Ci si sta sopra: non c'è una direzione, basta il movimento del modello.
  if (away < 0.15) return undefined;
  const reach = Math.min(away, ARM) / away;
  const height = Math.min(player[1] + HIGH, Math.max(player[1] + LOW, point.y));
  return [chest.x + dx * reach, height, chest.z + dz * reach];
}
