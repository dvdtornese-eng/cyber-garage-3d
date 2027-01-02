// Testa e busto, separati dalle gambe: la testa guarda ciò che interessa e il busto si inclina partendo,
// frenando e girando. Si applica sopra il movimento del modello, fotogramma per fotogramma.

import { Quaternion, Vector3, type Object3D } from 'three';
import { rotateWorld } from './ik';

/** Oltre questo angolo dietro le spalle non ci si volta a guardare; quanto arriva al massimo la testa. */
const LOOK = { beyond: 2.2, yaw: 1.15, up: 0.5, down: 0.45, rate: 6 };
/** Il collo fa la sua parte, la testa il resto. */
const NECK = 0.4;

export interface Upper {
  /** Dopo il movimento del modello. `pitch` positivo: busto in avanti; `roll` positivo: piegato a destra. */
  update(delta: number, at: Vector3 | null, pitch: number, roll: number): void;
}

export function createUpper(root: Object3D): Upper | null {
  const find = (name: string) => root.getObjectByName(name);
  const [spine, neck, head] = [find('spine_01'), find('neck_01'), find('head')];
  if (!spine || !neck || !head) return null;
  const facing = new Quaternion();
  const turn = new Quaternion();
  const axis = new Vector3();
  const to = new Vector3();
  let yaw = 0;
  let nod = 0;

  /** Gira `bone` attorno a un asse espresso rispetto al corpo. */
  const around = (bone: Object3D, x: number, y: number, z: number, angle: number) => {
    if (Math.abs(angle) < 1e-4) return;
    axis.set(x, y, z).applyQuaternion(facing);
    rotateWorld(bone, turn.setFromAxisAngle(axis, angle));
  };

  return {
    update(delta, at, pitch, roll) {
      root.updateWorldMatrix(true, true);
      root.getWorldQuaternion(facing);
      around(spine, 1, 0, 0, pitch);
      around(spine, 0, 0, 1, roll);
      let wantYaw = 0;
      let wantNod = 0;
      if (at) {
        to.setFromMatrixPosition(head.matrixWorld).negate().add(at);
        to.applyQuaternion(turn.copy(facing).invert());
        const side = Math.atan2(to.x, to.z);
        if (Math.abs(side) < LOOK.beyond) {
          wantYaw = Math.min(LOOK.yaw, Math.max(-LOOK.yaw, side));
          wantNod = Math.min(LOOK.down, Math.max(-LOOK.up, Math.atan2(-to.y, Math.hypot(to.x, to.z))));
        }
      }
      const t = 1 - Math.exp(-LOOK.rate * delta);
      yaw += (wantYaw - yaw) * t;
      nod += (wantNod - nod) * t;
      around(neck, 0, 1, 0, yaw * NECK);
      around(neck, Math.cos(yaw), 0, -Math.sin(yaw), nod * NECK);
      around(head, 0, 1, 0, yaw * (1 - NECK));
      around(head, Math.cos(yaw), 0, -Math.sin(yaw), nod * (1 - NECK));
    },
  };
}
