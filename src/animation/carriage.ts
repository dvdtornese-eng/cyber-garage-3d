// Il portamento: come uno sta in piedi e cammina. Schiena, testa e braccia, sommati al movimento in corso come
// i gesti, così con gli stessi movimenti ognuno si riconosce anche da lontano.

import { Quaternion, Vector3, type Object3D } from 'three';

/** In radianti. */
export interface Bearing {
  /** Busto: in avanti positivo, indietro negativo. */
  lean: number;
  /** Testa: giù positivo. */
  chin: number;
  /** Testa piegata su una spalla. */
  tilt: number;
  /** Braccia staccate dai fianchi. */
  out: number;
  /** Quanto il busto dondola da un piede all'altro camminando. */
  sway: number;
}

export interface Carriage {
  /** Prima di aggiornare il movimento. */
  restore(): void;
  /** Dopo il movimento. `walking`: quanto pesa il passo (0..1); `phase`: a che punto è il giro (0..1). */
  apply(walking: number, phase: number): void;
}

/** Si crea con il corpo nella posa di partenza. Null per chi non ha schiena e braccia da persona. */
export function createCarriage(root: Object3D, bearing: Readonly<Bearing>): Carriage | null {
  const find = (name: string) => root.getObjectByName(name);
  const spine = find('spine_02');
  const head = find('head');
  const left = find('upperarm_l');
  const right = find('upperarm_r');
  if (!spine || !head || !left || !right) return null;

  const touched = [spine, head, left, right];
  const kept = touched.map((bone) => bone.quaternion.clone());
  const across = new Vector3();
  const ahead = new Vector3();
  const body = new Quaternion();
  const parent = new Quaternion();
  const turn = new Quaternion();
  let applied = false;

  /** Gira l'osso di `angle` attorno a un asse del corpo. */
  const rotate = (bone: Object3D, around: Vector3, angle: number) => {
    bone.parent!.getWorldQuaternion(parent);
    turn.setFromAxisAngle(around, angle).multiply(parent);
    bone.quaternion.premultiply(parent.invert().multiply(turn));
  };

  return {
    restore() {
      if (!applied) return;
      applied = false;
      touched.forEach((bone, i) => bone.quaternion.copy(kept[i]!));
    },
    apply(walking, phase) {
      touched.forEach((bone, i) => kept[i]!.copy(bone.quaternion));
      applied = true;
      root.updateWorldMatrix(true, false);
      root.getWorldQuaternion(body);
      across.set(1, 0, 0).applyQuaternion(body);
      ahead.set(0, 0, 1).applyQuaternion(body);
      const sway = bearing.sway * walking * Math.sin(phase * Math.PI * 2);
      // Dal busto in su: la testa si raddrizza di quanto il busto l'ha portata con sé.
      rotate(spine, across, bearing.lean);
      rotate(spine, ahead, sway);
      rotate(head, across, bearing.chin);
      rotate(head, ahead, bearing.tilt - sway);
      rotate(left, ahead, bearing.out);
      rotate(right, ahead, -bearing.out);
    },
  };
}
