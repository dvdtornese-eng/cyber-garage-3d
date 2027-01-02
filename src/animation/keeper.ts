// Il movimento del modello riscrive un osso solo quando il suo valore cambia: ciò che si piega a mano sopra
// (gambe, braccia, testa) va rimesso com'era prima del fotogramma dopo, altrimenti la piega si somma.

import { Quaternion, type Object3D } from 'three';

export interface Keeper {
  /** Subito dopo il movimento del modello, prima di toccare le ossa. */
  save(): void;
  /** Prima del movimento successivo. */
  restore(): void;
}

export function createKeeper(root: Object3D, names: readonly string[]): Keeper {
  const bones = names.flatMap((name) => root.getObjectByName(name) ?? []);
  const values = bones.map(() => new Quaternion());
  let saved = false;
  return {
    save() {
      for (const [i, bone] of bones.entries()) values[i]!.copy(bone.quaternion);
      saved = true;
    },
    restore() {
      if (!saved) return;
      for (const [i, bone] of bones.entries()) bone.quaternion.copy(values[i]!);
      saved = false;
    },
  };
}
