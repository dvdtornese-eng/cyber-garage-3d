// La radio di Tullio: si gira una manopola finché la nostra onda copre quella della stazione.
// Un livello chiede tre stazioni. Qui ci sono solo le regole: niente scena, niente pagina.

export type Shape = 'sine' | 'saw' | 'square';

export interface Station {
  /** Punto della scala, 0..100. */
  at: number;
  shape?: Shape;
  /** Va avanti e indietro di tanto così attorno al suo punto. */
  drift?: number;
  /** Una seconda stazione sullo schermo, di un'altra forma: non è quella del cartoncino. */
  decoy?: { at: number; shape: Shape };
  /** Il fruscio ne nasconde la riga un secondo ogni tre. */
  hidden?: boolean;
}

export interface RadioLevel {
  /** Quanto si può sbagliare, sulla scala 0..100. */
  tolerance: number;
  /** Righe più fitte: quante onde in più per ogni punto della scala. */
  density: number;
  stations: readonly Station[];
  /** Tutte entro un minuto, prima che la pila si scaldi. */
  minute?: boolean;
}

export const SCALE = 100;
const HOLD = 1.2;
const DRIFT_SPEED = 0.8;
const LIMIT = 60;

/** Sei livelli, tre stazioni l’uno. */
export const levels: readonly RadioLevel[] = [
  { tolerance: 3, density: 0.08, stations: [{ at: 72 }, { at: 24 }, { at: 61 }] },
  { tolerance: 1.8, density: 0.14, stations: [{ at: 18 }, { at: 83 }, { at: 37 }] },
  {
    tolerance: 2,
    density: 0.08,
    stations: [
      { at: 66, drift: 4 },
      { at: 29, drift: 4 },
      { at: 78, drift: 4 },
    ],
  },
  {
    tolerance: 2,
    density: 0.08,
    stations: [
      { at: 22, shape: 'saw', decoy: { at: 58, shape: 'sine' } },
      { at: 74, shape: 'square', decoy: { at: 35, shape: 'saw' } },
      { at: 41, shape: 'sine', decoy: { at: 86, shape: 'square' } },
    ],
  },
  {
    tolerance: 2,
    density: 0.08,
    stations: [
      { at: 81, hidden: true },
      { at: 33, hidden: true },
      { at: 64, hidden: true },
    ],
  },
  {
    tolerance: 1.6,
    density: 0.08,
    minute: true,
    stations: [
      { at: 20, drift: 4 },
      { at: 76, shape: 'saw', decoy: { at: 44, shape: 'square' } },
      { at: 39, hidden: true },
    ],
  },
];

export interface RadioState {
  dial: number;
  /** Quante stazioni sono già state prese. */
  found: number;
  held: number;
  elapsed: number;
  outcome: 'listening' | 'won' | 'battery';
}

export const startRadio = (): RadioState => ({
  dial: 50,
  found: 0,
  held: 0,
  elapsed: 0,
  outcome: 'listening',
});

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

/** La stazione da prendere adesso (dopo l'ultima resta l'ultima). */
export const station = (level: RadioLevel, state: RadioState): Station =>
  level.stations[Math.min(state.found, level.stations.length - 1)]!;

/** Dove trasmette in questo momento: ferma, oppure avanti e indietro a passo costante. */
export function stationAt({ at, drift = 0 }: Station, elapsed: number): number {
  if (!drift) return at;
  // Onda a denti fra -drift e +drift.
  const turn = ((elapsed * DRIFT_SPEED) / (4 * drift) + 0.25) % 1;
  return at + (Math.abs(turn - 0.5) * 4 - 1) * drift;
}

export const tolerance = (level: RadioLevel, relaxed: boolean): number => level.tolerance * (relaxed ? 2 : 1);

/** Vero mentre il fruscio copre la riga della stazione. Senza fretta non succede. */
export const hidden = (target: Station, elapsed: number, relaxed: boolean): boolean =>
  !relaxed && Boolean(target.hidden) && elapsed % 3 >= 2;

/** Gira la manopola di `units` punti di scala. */
export const turnDial = (state: RadioState, units: number): RadioState =>
  state.outcome === 'listening' ? { ...state, dial: clamp(state.dial + units, SCALE) } : state;

const off = (level: RadioLevel, state: RadioState): number =>
  Math.abs(state.dial - stationAt(station(level, state), state.elapsed));

export function tickRadio(level: RadioLevel, state: RadioState, delta: number, relaxed: boolean): RadioState {
  if (state.outcome !== 'listening') return state;
  const elapsed = state.elapsed + delta;
  if (level.minute && !relaxed && elapsed > LIMIT) return { ...state, elapsed, outcome: 'battery' };
  const tuned = off(level, { ...state, elapsed }) <= tolerance(level, relaxed);
  // Un attimo fuori non azzera tutto.
  const held = tuned ? state.held + delta : Math.max(0, state.held - delta * 2);
  if (held < HOLD) return { ...state, elapsed, held };
  const found = state.found + 1;
  return {
    ...state,
    elapsed,
    held: 0,
    found,
    outcome: found === level.stations.length ? 'won' : 'listening',
  };
}

/** 0 = lontanissimo, 1 = sintonizzato: per la barra del segnale, il fruscio e la spia. */
export function signal(level: RadioLevel, state: RadioState, relaxed: boolean): number {
  const distance = off(level, state) - tolerance(level, relaxed);
  return distance <= 0 ? 1 : clamp(1 - distance / 30, 1);
}

/** Altezza (-1..1) dell'onda nel punto `x` (0..1) per un punto della scala. */
export function wave(at: number, x: number, shape: Shape = 'sine', density = 0.08): number {
  const turns = x * (2 + at * density);
  if (shape === 'square') return Math.sin(turns * Math.PI * 2) >= 0 ? 0.75 : -0.75;
  if (shape === 'saw') return (turns % 1) * 2 - 1;
  return Math.sin(turns * Math.PI * 2);
}
