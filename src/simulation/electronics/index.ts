// Il banco come modello didattico: che cosa c'è sopra, le azioni che lo cambiano e gli obiettivi.

import type { GoalResult, Json, SimAction, SimResult, Simulation } from '../../contracts';
import {
  isHole,
  isTerminal,
  nodeOf,
  simulate,
  type Circuit,
  type CircuitResult,
  type CircuitStatus,
  type Led,
  type Resistor,
} from './circuit';

export const RESISTOR_CHOICES = [10, 330, 10000] as const;

export type ElectronicsState = {
  /** Ultima parte della scheda indicata. */
  readonly selectedPart: string | null;
  readonly breadboard: boolean;
  readonly led: Led | null;
  readonly resistor: Resistor | null;
  readonly redWire: readonly string[] | null;
  readonly blackWire: readonly string[] | null;
  readonly powered: boolean;
};

export type WireColor = 'red' | 'black';

const EMPTY: ElectronicsState = {
  selectedPart: null,
  breadboard: false,
  led: null,
  resistor: null,
  redWire: null,
  blackWire: null,
  powered: false,
};

/** Restituisce uno stato nuovo; un'azione non possibile lascia quello di prima. */
function apply(state: ElectronicsState, action: SimAction): SimResult<ElectronicsState> {
  const refuse = (feedbackKey?: string): SimResult<ElectronicsState> =>
    feedbackKey === undefined ? { state, accepted: false } : { state, accepted: false, feedbackKey };
  const accept = (change: Partial<ElectronicsState>): SimResult<ElectronicsState> => ({
    state: { ...state, ...change },
    accepted: true,
  });
  const { type } = action;

  if (type === 'select-part') {
    return typeof action.part === 'string' ? accept({ selectedPart: action.part }) : refuse();
  }
  if (type === 'place-breadboard') return accept({ breadboard: true });
  if (type === 'set-power') return accept({ powered: action.on === true });
  if (type === 'remove') {
    const slot = { led: 'led', resistor: 'resistor', red: 'redWire', black: 'blackWire' } as const;
    const key = slot[action.item as keyof typeof slot];
    return key ? accept({ [key]: null }) : refuse();
  }
  if (!state.breadboard) return refuse('electronics.hint.breadboard-first');
  if (type === 'place-led') {
    const { anode, cathode } = action;
    return isHole(anode) && isHole(cathode) && anode !== cathode
      ? accept({ led: { anode, cathode } })
      : refuse();
  }
  if (type === 'place-resistor') {
    const { a, b, ohms } = action;
    return isHole(a) && isHole(b) && a !== b && typeof ohms === 'number' && ohms > 0
      ? accept({ resistor: { a, b, ohms } })
      : refuse();
  }
  if (type === 'connect-wire') {
    const { wire, from, to } = action;
    if (!isTerminal(from) || !isTerminal(to) || from === to || (wire !== 'red' && wire !== 'black'))
      return refuse();
    return accept(wire === 'red' ? { redWire: [from, to] } : { blackWire: [from, to] });
  }
  return refuse();
}

export function toCircuit(state: ElectronicsState): Circuit {
  return {
    led: state.led,
    resistor: state.resistor,
    wires: [state.redWire, state.blackWire].filter((wire) => wire !== null),
    powered: state.powered,
  };
}

export const simulateState = (state: ElectronicsState): CircuitResult => simulate(toCircuit(state));

// Il circuito corretto. Il foro scelto dentro la mezza riga non conta.
const LED = { anode: 'c5', cathode: 'c6' };
const RESISTOR = { a: 'b2', b: 'b5', ohms: 330 };
const RED = ['pin-uscita', 'a2'];
const BLACK = ['a6', 'pin-massa'];

const sameEnds = (x: readonly string[], y: readonly string[]): boolean => {
  const [a, b] = x.map(nodeOf);
  const [c, d] = y.map(nodeOf);
  return (a === c && b === d) || (a === d && b === c);
};

/** Ogni controllo dice che cosa manca ancora, oppure null. In ordine di costruzione. */
const REQUIREMENTS: readonly [goalId: string, missing: (s: ElectronicsState) => string | null][] = [
  ['breadboard-ready', (s) => (s.breadboard ? null : 'electronics.hint.breadboard-first')],
  [
    'led-placed',
    ({ led }) => {
      if (!led) return 'electronics.hint.need-led';
      const [anode, cathode] = [nodeOf(led.anode), nodeOf(led.cathode)];
      if (anode === nodeOf(LED.anode) && cathode === nodeOf(LED.cathode)) return null;
      if (anode === nodeOf(LED.cathode) && cathode === nodeOf(LED.anode))
        return 'electronics.hint.led-reversed';
      return anode === cathode ? 'electronics.circuit.led-shorted' : 'electronics.hint.other-rows';
    },
  ],
  [
    'resistor-placed',
    ({ resistor }) => {
      if (!resistor) return 'electronics.hint.need-resistor';
      if (!sameEnds([resistor.a, resistor.b], [RESISTOR.a, RESISTOR.b])) return 'electronics.hint.other-rows';
      if (resistor.ohms === RESISTOR.ohms) return null;
      return resistor.ohms < RESISTOR.ohms
        ? 'electronics.hint.resistor-small'
        : 'electronics.hint.resistor-big';
    },
  ],
  ['red-wired', (s) => wireMissing(s, s.redWire, RED, 'electronics.hint.need-red')],
  ['black-wired', (s) => wireMissing(s, s.blackWire, BLACK, 'electronics.hint.need-black')],
  ['lit', (s) => (s.powered ? null : 'electronics.hint.switch-on')],
];

function wireMissing(
  state: ElectronicsState,
  wire: readonly string[] | null,
  wanted: string[],
  need: string,
) {
  if (!wire) return need;
  if (sameEnds(wire, wanted)) return null;
  return simulateState(state).status === 'short'
    ? 'electronics.circuit.short'
    : 'electronics.hint.other-rows';
}

const FOUND: Record<string, string> = {
  'found-processor': 'processor',
  'found-pins': 'pins',
  'found-power': 'power',
};

/** Conta che cosa fa il circuito, non dove stanno i pezzi: vale ogni montaggio giusto. */
type CircuitGoal = { status?: CircuitStatus; powered?: boolean };

function circuitGoal(
  state: ElectronicsState,
  { status = 'ok', powered = true }: CircuitGoal = {},
): GoalResult {
  const now = simulateState(state).status;
  if (now !== status) return { reached: false, feedbackKeys: [`electronics.circuit.${now}`] };
  if (state.powered === powered) return { reached: true, feedbackKeys: [] };
  return { reached: false, feedbackKeys: powered ? ['electronics.hint.switch-on'] : [] };
}

/** Gli obiettivi del circuito si sommano: ognuno chiede anche tutti quelli che lo precedono. */
function check(state: ElectronicsState, goalId: string, params?: Json): GoalResult {
  if (goalId === 'circuit') return circuitGoal(state, params as CircuitGoal | undefined);
  const part = FOUND[goalId];
  if (part !== undefined) {
    const reached = state.selectedPart === part;
    return {
      reached,
      feedbackKeys: reached || state.selectedPart === null ? [] : ['electronics.hint.other-part'],
    };
  }
  const last = REQUIREMENTS.findIndex(([id]) => id === goalId);
  for (const [, missing] of REQUIREMENTS.slice(0, last + 1)) {
    const key = missing(state);
    if (key !== null) return { reached: false, feedbackKeys: [key] };
  }
  return { reached: last >= 0, feedbackKeys: [] };
}

const simulation: Simulation<ElectronicsState> = {
  id: 'electronics',
  version: 1,
  goalIds: [...Object.keys(FOUND), ...REQUIREMENTS.map(([id]) => id), 'circuit'],
  initial: () => EMPTY,
  apply,
  check,
};

export default simulation;
