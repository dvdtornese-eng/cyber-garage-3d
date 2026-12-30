// Che cosa mostrare a ogni battuta di una dimostrazione.

import type { DemoBeat, Json, SimAction, Simulation, TextKey } from '../../contracts';

const NORMAL_MS = { say: 3200, focus: 1600, action: 1800 };

export const beatMs = (beat: DemoBeat): number => (beat.kind === 'wait' ? beat.ms : NORMAL_MS[beat.kind]);

/** Parti, fori, piedini o oggetti del banco toccati da un'azione. */
export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'select-part':
      return [String(action.part)];
    case 'place-breadboard':
      return ['breadboard'];
    case 'place-led':
      return [String(action.anode), String(action.cathode)];
    case 'place-resistor':
      return [String(action.a), String(action.b)];
    case 'connect-wire':
      return [String(action.from), String(action.to)];
    case 'set-power':
      return ['power-switch'];
    default:
      return [];
  }
}

export interface DemoView {
  state: Json;
  highlights: string[];
  textKey: TextKey | null;
}

/** La vista alla battuta `index`. È un'anteprima: uscire a metà non cambia nulla. */
export function demoView(
  simulation: Simulation,
  checkpoint: Json,
  demo: readonly DemoBeat[],
  index: number,
  targets: (action: SimAction) => string[] = actionTargets,
): DemoView {
  let state = checkpoint;
  let textKey: TextKey | null = null;
  for (const beat of demo.slice(0, index + 1)) {
    if (beat.kind === 'action') state = simulation.apply(state, beat.action).state;
    if (beat.kind === 'say') textKey = beat.textKey;
  }
  const beat = demo[index];
  if (beat?.kind === 'focus') return { state, textKey, highlights: [beat.partId] };
  // Mentre si spiega si indica il gesto che viene, o quello appena fatto.
  const shown =
    beat?.kind === 'action'
      ? beat
      : (demo.slice(index).find((b) => b.kind === 'action') ??
        demo.slice(0, index).findLast((b) => b.kind === 'action'));
  return { state, textKey, highlights: shown?.kind === 'action' ? targets(shown.action) : [] };
}
