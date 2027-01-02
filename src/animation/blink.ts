// Il battito delle palpebre, uguale per il giocatore e per le persone. Chiude la forma «palpebre-chiuse» a
// intervalli sempre diversi, dopo il movimento del corpo: alcuni movimenti la riportano a zero. Quei movimenti
// hanno anche un mezzo battito sulle ossa lid_*, a orario fisso: con la forma quelle ossa restano ferme.

import { Mesh, Quaternion, type Object3D } from 'three';

export const EYES_SHUT = 'palpebre-chiuse';
/** Secondi per chiudere, restare chiuse, riaprire. */
export const BLINK = { close: 0.07, hold: 0.04, open: 0.11 };
/** Secondi a occhi aperti fra un battito e il successivo. */
export const BLINK_GAP = { min: 2.2, max: 5.8 };
const LIDS = ['lid_l', 'lid_r'];

export interface Blink {
  /** Dopo ogni aggiornamento del movimento. */
  apply(delta: number): void;
}

/** Null se il modello non ha la forma: restano i battiti dei suoi movimenti. */
export function createBlink(root: Object3D, random: () => number = Math.random): Blink | null {
  const skins: { weights: number[]; at: number }[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !node.morphTargetInfluences) return;
    const at = node.morphTargetDictionary?.[EYES_SHUT];
    if (at !== undefined) skins.push({ weights: node.morphTargetInfluences, at });
  });
  if (skins.length === 0) return null;
  const lids = LIDS.flatMap((name) => root.getObjectByName(name) ?? []);
  const rest: Quaternion[] = lids.map((lid) => lid.quaternion.clone());
  const length = BLINK.close + BLINK.hold + BLINK.open;
  const gap = () => BLINK_GAP.min + (BLINK_GAP.max - BLINK_GAP.min) * random();
  // Il primo arriva in un momento a caso: due persone vicine non battono insieme.
  let wait = BLINK_GAP.max * random();
  let time = 0;
  return {
    apply(delta) {
      let shut = 0;
      if (wait > 0) wait -= delta;
      else {
        time += delta;
        if (time >= length) {
          time = 0;
          wait = gap();
        } else if (time < BLINK.close) shut = time / BLINK.close;
        else if (time < BLINK.close + BLINK.hold) shut = 1;
        else shut = (length - time) / BLINK.open;
      }
      for (const { weights, at } of skins) weights[at] = shut;
      for (let i = 0; i < lids.length; i++) lids[i]!.quaternion.copy(rest[i]!);
    },
  };
}
