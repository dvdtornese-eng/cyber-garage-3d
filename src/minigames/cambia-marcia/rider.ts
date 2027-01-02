// Teo in sella: le gambe seguono i pedali, le mani stanno sul manubrio. Nessuna animazione registrata:
// a ogni fotogramma si riparte dalla posa ferma e si piegano le ossa.

import { Group, Mesh, Quaternion, Vector3, type Object3D } from 'three';
import { reachFor, rotateWorld } from '../../animation/ik';
import { allowForPoses } from '../../animation/pose-bounds';
import type { ModelScope } from '../../contracts';
import { CRANK, BB_Y, GRIP, PEDAL_Z, SADDLE } from './bike';

const BONES = [
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'head',
  'thigh_l',
  'calf_l',
  'foot_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
] as const;
type Bone = (typeof BONES)[number];

const ACROSS = new Vector3(0, 0, 1);

export interface Rider {
  /** `lean`: quanto si piega in avanti (radianti). `crank`: angolo dei pedali. */
  pose(crank: number, lean: number, footDown: boolean): void;
  dispose(): void;
}

export function createRider(bike: Group, models: ModelScope): Rider {
  const turn = new Quaternion();
  const a = new Vector3();
  const b = new Vector3();
  const goal = new Vector3();
  let body: Object3D | null = null;
  let bones: Record<Bone, Object3D> | null = null;
  const rest = new Map<Object3D, Quaternion>();
  let gone = false;

  void models.load('npc-teo').then(({ root }) => {
    if (gone) return;
    const found = Object.fromEntries(BONES.map((name) => [name, root.getObjectByName(name)]));
    if (Object.values(found).some((bone) => !bone)) return;
    bones = found as Record<Bone, Object3D>;
    for (const bone of Object.values(bones)) rest.set(bone, bone.quaternion.clone());
    allowForPoses(root);
    root.traverse((node) => {
      if (node instanceof Mesh) node.castShadow = node.receiveShadow = false;
    });
    // Il modello guarda +Z, la bici va verso +X.
    root.rotation.set(0, Math.PI / 2, 0);
    body = root;
    bike.add(root);
  });

  /** Gira un osso attorno a un asse della bici: positivo porta in avanti ciò che sta in alto. */
  function bend(bone: Object3D, angle: number): void {
    bike.getWorldQuaternion(turn);
    a.copy(ACROSS).applyQuaternion(turn);
    rotateWorld(bone, turn.setFromAxisAngle(a, -angle));
  }

  /** Punta il segmento `bone`→`next` verso una direzione della bici. */
  function aim(bone: Object3D, next: Object3D, x: number, y: number, z: number): void {
    bone.getWorldPosition(a);
    next.getWorldPosition(b).sub(a).normalize();
    bike.getWorldQuaternion(turn);
    goal.set(x, y, z).applyQuaternion(turn).normalize();
    rotateWorld(bone, turn.setFromUnitVectors(b, goal));
  }

  return {
    pose(crank, lean, footDown) {
      if (!body || !bones) return;
      for (const [bone, quaternion] of rest) bone.quaternion.copy(quaternion);
      // Il bacino sta sulla sella: da fermo è a 99 cm da terra.
      body.position.set(SADDLE[0] - 0.01, SADDLE[1] + 0.1 - 0.99, 0);
      body.updateWorldMatrix(true, true);
      bend(bones.spine_01, lean * 0.55);
      bend(bones.spine_02, lean * 0.45);
      bend(bones.neck_01, -lean * 0.55);
      for (const [side, suffix] of [
        [-1, 'l'],
        [1, 'r'],
      ] as const) {
        const thigh = bones[`thigh_${suffix}`];
        const calf = bones[`calf_${suffix}`];
        const foot = bones[`foot_${suffix}`];
        // Il ginocchio già un po' piegato in avanti dice da che parte si chiude la gamba.
        bend(thigh, -0.5);
        bend(calf, 0.9);
        bend(foot, -0.3);
        const angle = crank + (side > 0 ? 0 : Math.PI);
        // Il piede dal lato di chi guarda, quando ci si ferma, va a terra.
        if (footDown && side > 0) goal.set(0.02, 0.1, 0.3);
        else
          goal.set(
            Math.sin(angle) * CRANK - 0.085,
            BB_Y + Math.cos(angle) * CRANK + 0.09,
            side * (PEDAL_Z - 0.01),
          );
        reachFor(thigh, calf, foot, bike.localToWorld(goal));
        const upper = bones[`upperarm_${suffix}`];
        const lower = bones[`lowerarm_${suffix}`];
        const hand = bones[`hand_${suffix}`];
        aim(upper, lower, 0.5, -0.8, side * 0.15);
        aim(lower, hand, 0.95, -0.2, -side * 0.05);
        goal.set(GRIP[0] - 0.09, GRIP[1] + 0.03, side * GRIP[2]);
        reachFor(upper, lower, hand, bike.localToWorld(goal));
        aim(hand, hand.children[0] ?? hand, 1, -0.35, 0);
      }
    },
    dispose() {
      gone = true;
      // Il modello è in memoria condivisa: si stacca e basta.
      body?.removeFromParent();
    },
  };
}
