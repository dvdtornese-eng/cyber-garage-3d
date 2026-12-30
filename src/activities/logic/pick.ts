// Due tocchi (sulla scena o dal menu) diventano un pezzo sul banco.

import type { ActivityStep, SimAction } from '../../contracts';

export type Tool = 'led' | 'resistor' | 'red' | 'black';

export interface Picking {
  tool: Tool;
  ohms: number;
  first: string | null;
}

/** Lo strumento che serve a un passo; null se il passo non posa pezzi. */
export function toolFor(step: ActivityStep): Tool | null {
  const action = step.demo.find((beat) => beat.kind === 'action');
  if (action?.kind !== 'action') return null;
  const { type, wire } = action.action;
  if (type === 'place-led') return 'led';
  if (type === 'place-resistor') return 'resistor';
  return type === 'connect-wire' ? (wire as Tool) : null;
}

export function pickTerminal(
  picking: Picking,
  terminal: string,
): { picking: Picking; action: SimAction | null } {
  const { tool, ohms, first } = picking;
  if (first === null || first === terminal) {
    return { picking: { ...picking, first: first === null ? terminal : null }, action: null };
  }
  const done = { ...picking, first: null };
  if (tool === 'led')
    return { picking: done, action: { type: 'place-led', anode: first, cathode: terminal } };
  if (tool === 'resistor') {
    return { picking: done, action: { type: 'place-resistor', a: first, b: terminal, ohms } };
  }
  return { picking: done, action: { type: 'connect-wire', wire: tool, from: first, to: terminal } };
}
