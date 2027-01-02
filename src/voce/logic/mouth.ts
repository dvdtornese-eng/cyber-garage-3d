// Le labbra: i tempi che il motore Babble dà con ogni battuta diventano le quattro forme della bocca del gioco.
import { MOUTH_SHAPES, type MouthShape } from '../../contracts/acting';
import type { MouthCue } from '../babble/engine';

export type Mouth = Record<MouthShape, number>;

/** Come si apre la bocca per ogni forma di Rhubarb: A chiusa (m, b, p), D aperta (a), E tonda (o), F tonda e stretta (u, w), G denti sul labbro (f, v), H (l). */
const SHAPE: Readonly<Record<MouthCue['shape'], Partial<Record<MouthShape, number>>>> = {
  A: { 'bocca-m': 1 },
  B: { 'mouth-open': 0.3 },
  C: { 'mouth-open': 0.6 },
  D: { 'mouth-open': 1 },
  E: { 'bocca-tonda': 1 },
  F: { 'bocca-tonda': 0.7 },
  G: { 'bocca-stretta': 0.6 },
  H: { 'mouth-open': 0.3, 'bocca-stretta': 0.2 },
  X: {},
};

export const silentMouth = (): Mouth => Object.fromEntries(MOUTH_SHAPES.map((shape) => [shape, 0])) as Mouth;

/** La bocca al tempo `time` (secondi dall'inizio della battuta): ogni forma dura fino alla successiva. Scrive in `out`. */
export function mouthAt(cues: readonly MouthCue[], time: number, out: Mouth): Mouth {
  for (const shape of MOUTH_SHAPES) out[shape] = 0;
  let current: MouthCue | null = null;
  for (const cue of cues) {
    if (cue.time > time) break;
    current = cue;
  }
  if (current) {
    const weights = SHAPE[current.shape];
    for (const shape of MOUTH_SHAPES) out[shape] = weights[shape] ?? 0;
  }
  return out;
}

/** La bocca si avvicina alla forma voluta: apre in fretta, chiude più piano. */
export function smoothMouth(current: Mouth, target: Mouth, seconds: number): void {
  for (const shape of MOUTH_SHAPES) {
    const tau = target[shape] > current[shape] ? 0.03 : 0.09;
    current[shape] += (target[shape] - current[shape]) * (1 - Math.exp(-seconds / tau));
  }
}
