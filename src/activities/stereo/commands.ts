// La parte pura del banco «Visore»: dai gesti sulla scena e sui tasti alle azioni della simulazione.

import type { SimAction } from '../../contracts';
import type { StereoEye } from '../../simulation/stereo';

export const VIEWS = ['left', 'right', 'both'] as const;
export const SEPS = [0, 63, 200] as const;

/** Ciò che si tocca: un occhio, una forma, una distanza fra le telecamere. */
export type Command = { eye: (typeof VIEWS)[number] } | { shape: string } | { sep: number };

export function toAction(command: Command): SimAction {
  if ('eye' in command) return { type: 'eye', value: command.eye };
  if ('shape' in command) return { type: 'pick', id: command.shape };
  return { type: 'separation', value: command.sep };
}

/** I tasti da accendere mentre la dimostrazione compie un'azione. */
export function actionTargets(action: SimAction): string[] {
  if (action.type === 'eye') return [`eye-${action.value}`];
  if (action.type === 'pick') return [`item-${action.id}`];
  return [`sep-${action.value}`];
}

export const otherEye = (eye: StereoEye): StereoEye => (eye === 'left' ? 'right' : 'left');

/** Il cursore va da 0 a 200 millimetri in proporzione. */
const SLIDER = { from: -0.8, length: 1.6 };

export const sliderX = (sep: number): number => SLIDER.from + (sep / SEPS[2]) * SLIDER.length;

/** Lasciato il cursore, va alla tacca più vicina. */
export const nearestSep = (x: number): number =>
  SEPS.reduce((best, sep) => (Math.abs(sliderX(sep) - x) < Math.abs(sliderX(best) - x) ? sep : best));

/** Dove sta una telecamera: a zero le due si toccano, senza compenetrarsi. */
export const cameraX = (sep: number, eye: StereoEye): number =>
  (eye === 'left' ? -1 : 1) * (0.17 + (sep / SEPS[2]) * 0.9);
