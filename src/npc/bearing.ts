// Chi è come: portamento, passo e vizio di ciascuno. Vale per il modello, quindi la stessa persona si muove
// allo stesso modo in piazza e nel Garage.

import type { Bearing } from '../animation/carriage';
import type { GestureName } from '../animation/gesture';

export interface Manner extends Bearing {
  /** Passo, in metri al secondo. */
  speed: number;
  /** Il vizio: quello che, da fermo, fa solo lui. */
  habit: GestureName;
}

export const MANNERS: Readonly<Record<string, Manner>> = {
  // Dritta e svelta, si sistema gli occhiali.
  'npc-ada': { speed: 1.25, lean: -0.04, chin: -0.02, tilt: 0, out: 0, sway: 0, habit: 'glasses' },
  // A mento alto, ci pensa su.
  'npc-amal': { speed: 1.3, lean: -0.05, chin: -0.08, tilt: 0.08, out: 0.05, sway: 0.02, habit: 'ponder' },
  // Raccolta, testa bassa.
  'npc-lina': { speed: 1.05, lean: 0.08, chin: 0.1, tilt: -0.07, out: -0.03, sway: 0, habit: 'scarf' },
  // Rilassato, molleggia.
  'npc-miro': { speed: 1.35, lean: -0.07, chin: -0.02, tilt: -0.08, out: 0.12, sway: 0.05, habit: 'adjust' },
  // Con calma, un po' china, dondola.
  'npc-nives': { speed: 0.95, lean: 0.11, chin: -0.06, tilt: 0.1, out: 0.1, sway: 0.06, habit: 'wipe' },
  // Largo di spalle, petto in fuori.
  'npc-rocco': { speed: 1.05, lean: -0.08, chin: 0.04, tilt: 0, out: 0.22, sway: 0.05, habit: 'hips' },
  // Attento: un po’ chino, si rimette a posto.
  'npc-elio': { speed: 1.15, lean: 0.05, chin: 0.05, tilt: 0.09, out: 0.02, sway: 0.01, habit: 'straighten' },
  // Curvo in avanti, sempre a misurare.
  'npc-teo': { speed: 1.28, lean: 0.14, chin: -0.1, tilt: 0, out: 0.06, sway: 0.04, habit: 'measure' },
  // Gli anni: schiena curva, passo corto e largo.
  'npc-tullio': { speed: 0.9, lean: 0.18, chin: -0.14, tilt: 0, out: 0.12, sway: 0.08, habit: 'moustache' },
  // Di guardia: diritta, tiene il conto sulle dita.
  'npc-vera': { speed: 1.2, lean: -0.03, chin: 0.03, tilt: -0.03, out: 0.08, sway: 0.02, habit: 'count' },
};
