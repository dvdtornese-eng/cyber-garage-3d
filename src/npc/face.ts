// La bocca di chi parla segue la voce. Il movimento «talk» dei modelli la apre e la chiude sempre allo stesso
// modo: finché c'è una voce comandano le sue forme, scritte dopo il movimento del corpo.

import { Mesh, type Object3D } from 'three';
import { MOUTH_SHAPES, type MouthPose } from '../contracts';

/** Secondi per cui, fra una sillaba e l'altra e a voce finita, la bocca resta della voce. */
export const LIPS_HOLD = 1.2;

export interface Face {
  say(mouth: MouthPose['mouth']): void;
  /** Dopo ogni aggiornamento del movimento. */
  apply(delta: number): void;
}

/** Null se il modello non ha forme della bocca. */
export function createFace(root: Object3D): Face | null {
  const skins: { weights: number[]; at: number[] }[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !node.morphTargetInfluences) return;
    const at = MOUTH_SHAPES.map((shape) => node.morphTargetDictionary?.[shape] ?? -1);
    if (at.some((index) => index >= 0)) skins.push({ weights: node.morphTargetInfluences, at });
  });
  if (skins.length === 0) return null;
  const lips = MOUTH_SHAPES.map(() => 0);
  let left = 0;
  const write = () => {
    for (const { weights, at } of skins)
      for (let i = 0; i < at.length; i++) if (at[i]! >= 0) weights[at[i]!] = lips[i]!;
  };
  return {
    say(mouth) {
      // Una voce che non parte manda solo il «chiudi»: la bocca resta del movimento.
      if (left <= 0 && MOUTH_SHAPES.every((shape) => mouth[shape] === 0)) return;
      for (let i = 0; i < MOUTH_SHAPES.length; i++) lips[i] = mouth[MOUTH_SHAPES[i]!];
      left = LIPS_HOLD;
      write();
    },
    apply(delta) {
      if (left <= 0) return;
      left -= delta;
      if (left <= 0) lips.fill(0);
      write();
    },
  };
}
