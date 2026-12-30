// Accovacciarsi e saltare sui modelli che non hanno quei movimenti: si piegano le gambe, il busto e le braccia
// sopra l'animazione in corso. I giri sono riferiti al corpo, quindi valgono per qualsiasi scheletro.

import { Quaternion, Vector3, type Object3D } from 'three';

export interface Bend {
  /**
   * Piega delle gambe in radianti; `planted` da 0 a 1 dice quanto il bacino scende per lasciare i piedi a terra
   * (0 per aria); busto in avanti; braccia avanti.
   */
  apply(legs: number, planted: number, lean: number, arms: number): void;
  /** Rimette le ossa com'erano: va chiamata prima di aggiornare l'animazione. */
  restore(): void;
}

const NAMES = {
  hips: /^(hips|pelvis)$/i,
  spine: /^(spine|spine_?01)$/i,
  thigh: /^(upperleg|thigh)[._]?[lr]$/i,
  shin: /^(lowerleg|calf)[._]?[lr]$/i,
  foot: /^foot[._]?[lr]$/i,
  arm: /^upperarm[._]?[lr]$/i,
};

export function createBend(root: Object3D): Bend {
  const bones = { hips: [], spine: [], thigh: [], shin: [], foot: [], arm: [] } as Record<
    keyof typeof NAMES,
    Object3D[]
  >;
  root.traverse((node) => {
    for (const [kind, name] of Object.entries(NAMES))
      if (name.test(node.name)) bones[kind as keyof typeof NAMES].push(node);
  });

  const touched = [...bones.hips, ...bones.spine, ...bones.thigh, ...bones.shin, ...bones.foot, ...bones.arm];
  const kept = touched.map((bone) => ({ turn: bone.quaternion.clone(), place: bone.position.clone() }));
  let bent = false;

  const axis = new Vector3();
  const down = new Vector3();
  const spot = new Vector3();
  /** Quota media delle caviglie nel mondo. */
  const ankles = () => {
    let sum = 0;
    for (const foot of bones.foot) {
      foot.updateWorldMatrix(true, false);
      sum += spot.setFromMatrixPosition(foot.matrixWorld).y;
    }
    return sum / Math.max(1, bones.foot.length);
  };
  const scale = new Vector3();
  const body = new Quaternion();
  const parent = new Quaternion();
  const turn = new Quaternion();
  /** Gira l'osso di `angle` attorno all'asse destra-sinistra del corpo. */
  const rotate = (list: Object3D[], angle: number) => {
    if (angle === 0) return;
    for (const bone of list) {
      bone.parent!.getWorldQuaternion(parent);
      turn.setFromAxisAngle(axis, angle).multiply(parent);
      bone.quaternion.premultiply(parent.invert().multiply(turn));
    }
  };

  return {
    apply(legs, planted, lean, arms) {
      if (legs === 0 && lean === 0 && arms === 0) return;
      touched.forEach((bone, i) => {
        kept[i]!.turn.copy(bone.quaternion);
        kept[i]!.place.copy(bone.position);
      });
      bent = true;
      root.updateWorldMatrix(true, false);
      axis.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(body));
      const before = ankles();
      // Coscia in avanti, stinco indietro, piede di nuovo in piano.
      rotate(bones.thigh, -legs);
      rotate(bones.shin, 2 * legs);
      rotate(bones.foot, -legs);
      rotate(bones.spine, lean);
      rotate(bones.arm, -arms);
      // Il bacino scende di quanto le caviglie sono salite.
      const rise = (ankles() - before) * planted;
      for (const hips of bones.hips) {
        hips.parent!.getWorldScale(scale);
        hips.parent!.getWorldQuaternion(parent).invert();
        down.set(0, -rise, 0).applyQuaternion(parent).divide(scale);
        hips.position.add(down);
      }
    },
    restore() {
      if (!bent) return;
      bent = false;
      touched.forEach((bone, i) => {
        bone.quaternion.copy(kept[i]!.turn);
        bone.position.copy(kept[i]!.place);
      });
    },
  };
}
