// La sequenza di BYTE: che cosa si vede, che cosa va risposto, quando.

import { seeded } from '../shell/random';

/** I quattro segnali, nell'ordine dei lati: su, destra, giù, sinistra. */
export const SIGNALS = ['sole', 'goccia', 'foglia', 'stella'] as const;

export interface ByteLevel {
  steps: number;
  /** Secondi per ogni luce. */
  beat: number;
  /** Si ripete al contrario. */
  reversed: boolean;
  /** Una luce vale due volte. */
  double: boolean;
  /** Dopo la sequenza due segnali si scambiano di posto. */
  swap: boolean;
}

const level = (steps: number, beat: number, extra: Partial<ByteLevel> = {}): ByteLevel => ({
  steps,
  beat,
  reversed: false,
  double: false,
  swap: false,
  ...extra,
});

export const LEVELS: readonly ByteLevel[] = [
  level(3, 0.7),
  level(5, 0.6),
  level(4, 0.6, { reversed: true }),
  level(6, 0.5, { double: true }),
  level(6, 0.5, { swap: true }),
  level(7, 0.45, { reversed: true, double: true }),
];

export const CALM_BEAT = 1.2;

export interface Light {
  signal: number;
  double: boolean;
}

export interface Round {
  shown: readonly Light[];
  /** I segnali da premere, uno per uno. */
  expected: readonly number[];
  /** Le due posizioni che si scambiano. */
  swap: readonly [number, number] | null;
}

export function createRound(index: number, seed: number): Round {
  const { steps, reversed, double, swap } = LEVELS[index]!;
  const random = seeded(seed);
  const pick = (n: number) => Math.floor(random() * n);
  const signals: number[] = [];
  while (signals.length < steps) {
    let signal = pick(SIGNALS.length);
    // Mai più di due luci uguali di fila.
    if (signal === signals.at(-1) && signal === signals.at(-2)) signal = (signal + 1) % SIGNALS.length;
    signals.push(signal);
  }
  // La luce doppia non sta accanto a una uguale: si confonderebbe.
  let twice = -1;
  if (double) {
    const alone = signals.flatMap((s, i) => (s !== signals[i - 1] && s !== signals[i + 1] ? [i] : []));
    twice = alone[pick(alone.length)] ?? 0;
  }
  const shown = signals.map((signal, i) => ({ signal, double: i === twice }));
  const pressed = shown.flatMap((light) => (light.double ? [light.signal, light.signal] : [light.signal]));
  const first = pick(SIGNALS.length);
  return {
    shown,
    expected: reversed ? pressed.reverse() : pressed,
    swap: swap ? [first, (first + 1 + pick(SIGNALS.length - 1)) % SIGNALS.length] : null,
  };
}

export type Press = 'next' | 'done' | 'wrong';

export function judge(round: Round, position: number, signal: number): Press {
  if (round.expected[position] !== signal) return 'wrong';
  return position === round.expected.length - 1 ? 'done' : 'next';
}
