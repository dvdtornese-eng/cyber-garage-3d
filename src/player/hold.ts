// Una cosa tenuta in mano (`player:hold`): l'avambraccio destro sale davanti al petto, fermo o in corsa, e l'oggetto
// segue la mano restando dritto, con la sua faccia +z dalla parte in cui guarda il giocatore. L'oggetto è di chi
// lo ha consegnato: qui non si modifica e non si libera.

import { Vector3, type Object3D } from 'three';
import { reachFor } from '../animation/ik';

/** Dove sta la mano che tiene, nel sistema del modello: a destra del petto, davanti. */
const GRIP = { x: -0.22, y: 1.12, z: 0.3 };
const RAISE = 0.25;

export interface Hold {
  set(item: Object3D | null): void;
  /** Dopo il movimento. `share` 0: da seduti la mano torna giù e l'oggetto sparisce. */
  after(delta: number, share: number): void;
}

/** `frame` è il gruppo che gira con il giocatore, `root` il modello. */
export function createHold(frame: Object3D, root: Object3D): Hold {
  const upper = root.getObjectByName('upperarm_r');
  const lower = root.getObjectByName('lowerarm_r');
  const hand = root.getObjectByName('hand_r');
  const point = new Vector3();
  let held: Object3D | null = null;
  let weight = 0;

  return {
    set(item) {
      if (item === held) return;
      held?.removeFromParent();
      held = item;
      if (item) frame.add(item);
    },
    after(delta, share) {
      const wanted = held ? share : 0;
      weight += Math.max(-delta / RAISE, Math.min(delta / RAISE, wanted - weight));
      if (held) held.visible = share > 0.5;
      if (!upper || !lower || !hand || weight <= 0) return;
      root.updateWorldMatrix(true, true);
      root.localToWorld(point.set(GRIP.x, GRIP.y, GRIP.z));
      const at = held?.position ?? scratch;
      at.setFromMatrixPosition(hand.matrixWorld).lerp(point, weight);
      reachFor(upper, lower, hand, at);
      if (!held) return;
      hand.updateWorldMatrix(true, false);
      frame.worldToLocal(held.position.setFromMatrixPosition(hand.matrixWorld));
    },
  };
}
const scratch = new Vector3();
