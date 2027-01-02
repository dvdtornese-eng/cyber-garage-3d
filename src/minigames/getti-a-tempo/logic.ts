// Le regole di «Getti a tempo»: quando parte ogni getto, quando arriva all'anello e che cosa vale una pressione.
// Nessuna scena qui: così i livelli si provano da soli.

import { seeded } from '../shell/random';

export interface JetsLevel {
  jets: number;
  /** Secondi di scarto ammessi, prima e dopo. */
  window: number;
  need: number;
  bpm: number;
  /** I getti ricominciano finché non se ne sono presi abbastanza: non si perde. */
  retry?: boolean;
}

export const LEVELS: readonly JetsLevel[] = [
  // I primi due sono lenti: si fa in tempo a guardare l'anello.
  { jets: 12, window: 0.3, need: 4, bpm: 40, retry: true },
  { jets: 16, window: 0.24, need: 12, bpm: 40 },
  { jets: 16, window: 0.13, need: 12, bpm: 80 },
  { jets: 20, window: 0.12, need: 15, bpm: 80 },
  { jets: 24, window: 0.11, need: 18, bpm: 80 },
  { jets: 28, window: 0.1, need: 22, bpm: 104 },
];

/** Quanti ugelli usa il gioco: si contano in quattro. */
export const NOZZLES = 4;
/** Il quinto livello aggiunge i getti finti, il quarto l'anello alto. */
const HIGH_LEVEL = 3;
const FAKE_LEVEL = 4;
const FAKES = 4;
/** Battiti di volo verso l'anello basso e verso quello alto. */
const TRAVEL = 1;
const TRAVEL_HIGH = 1.5;
/** Battiti di attesa prima del primo getto. */
const LEAD = 2;
/** Fin dove una pressione si considera rivolta a un getto. */
const REACH = 0.3;

/** Distanze, in battiti, della prima metà dell'ultimo livello; la seconda le ripete al contrario. */
const FIGURE = [1, 1, 1, 0.5, 0.5, 1, 2, 1, 0.5, 0.5, 1, 1, 2];

export interface Jet {
  /** Secondi: quando la luce parte dalla base e quando la goccia è nell'anello. */
  leave: number;
  at: number;
  nozzle: number;
  high: boolean;
  /** Senza luce alla base: non va premuto. */
  fake: boolean;
}

export interface Chart {
  jets: readonly Jet[];
  beat: number;
  window: number;
  reach: number;
  need: number;
  total: number;
  end: number;
  retry: boolean;
}

function gaps(level: number, count: number): number[] {
  if (level === 1) return Array.from({ length: count - 1 }, (_, i) => (i % 4 === 3 ? 2 : 1));
  if (level === 2) return Array.from({ length: count - 1 }, (_, i) => (i % 2 ? 1.5 : 0.5));
  if (level === 5) return [...FIGURE, 2, ...[...FIGURE].reverse()];
  return Array.from({ length: count - 1 }, () => 1);
}

export function chart(level: number, calm: boolean, seed: number): Chart {
  const rules = LEVELS[level]!;
  const random = seeded(seed);
  // Senza fretta va a metà, ma mai più piano del primo livello.
  const beat = 60 / (calm ? Math.max(40, rules.bpm / 2) : rules.bpm);
  const window = rules.window * (calm ? 2 : 1);
  const mirrored = random() < 0.5;

  const fakeAfter = new Set<number>();
  if (level === FAKE_LEVEL)
    while (fakeAfter.size < FAKES) fakeAfter.add(3 + Math.floor(random() * (rules.jets - 6)));

  const distances = gaps(level, rules.jets);
  const jets: Jet[] = [];
  let slot = LEAD;
  const add = (count: number, high: boolean, fake: boolean) => {
    // A specchio: prima e seconda voce cambiano lato. Nella seconda metà dell'ultimo livello si torna indietro.
    let nozzle = count % NOZZLES;
    if (level === 5 && count >= rules.jets / 2) nozzle = NOZZLES - 1 - nozzle;
    if (mirrored) nozzle ^= 1;
    const leave = slot * beat;
    jets.push({ leave, at: leave + (high ? TRAVEL_HIGH : TRAVEL) * beat, nozzle, high, fake });
  };
  for (let i = 0; i < rules.jets; i++) {
    const high = level === HIGH_LEVEL && i > 2 && random() < 0.35;
    add(i, high, false);
    if (fakeAfter.has(i)) {
      slot += 1;
      add(i + 2, false, true);
    }
    slot += distances[i] ?? 0;
  }

  const order = jets.map((jet) => jet.at).sort((a, b) => a - b);
  let closest = beat;
  for (let i = 1; i < order.length; i++) closest = Math.min(closest, order[i]! - order[i - 1]!);
  return {
    jets,
    beat,
    window,
    reach: Math.max(window, Math.min(REACH * (calm ? 2 : 1), closest / 2)),
    need: rules.need,
    total: rules.jets,
    // Dopo l'ultimo getto c'è il tempo di vedere com'è andata.
    end: order[order.length - 1]! + Math.max(beat * 1.5, 1.2),
    retry: rules.retry === true,
  };
}

export type Verdict = 'hit' | 'early' | 'late' | 'missed' | 'fake' | 'let-be';

export interface JetsState {
  elapsed: number;
  /** Per ogni getto: che cosa gli è successo, e quando. */
  verdict: (Verdict | null)[];
  judgedAt: number[];
  hits: number;
  streak: number;
  best: number;
  early: number;
  late: number;
}

export const startJets = (chart: Chart): JetsState => ({
  elapsed: 0,
  verdict: chart.jets.map(() => null),
  judgedAt: chart.jets.map(() => 0),
  hits: 0,
  streak: 0,
  best: 0,
  early: 0,
  late: 0,
});

function judge(state: JetsState, index: number, verdict: Verdict): void {
  state.verdict[index] = verdict;
  state.judgedAt[index] = state.elapsed;
  if (verdict === 'let-be') return;
  if (verdict === 'hit') {
    state.hits += 1;
    state.streak += 1;
    state.best = Math.max(state.best, state.streak);
    return;
  }
  state.streak = 0;
  if (verdict === 'early') state.early += 1;
  if (verdict === 'late') state.late += 1;
}

/** Il tempo passa: i getti lasciati andare sono persi, quelli finti no. */
export function tickJets(chart: Chart, state: JetsState, delta: number): void {
  state.elapsed += delta;
  for (let i = 0; i < chart.jets.length; i++) {
    const jet = chart.jets[i]!;
    if (state.verdict[i] === null && state.elapsed > jet.at + chart.window)
      judge(state, i, jet.fake ? 'let-be' : 'missed');
  }
  // Finiti i getti senza abbastanza prese: si ricomincia il giro, le prese restano.
  if (chart.retry && state.elapsed >= chart.end && state.hits < chart.need) {
    state.elapsed = 0;
    state.verdict.fill(null);
    state.judgedAt.fill(0);
  }
}

/**
 * Una pressione va al getto più vicino nel tempo; fuori misura quel getto è perso, così premere a raffica
 * non serve. Restituisce il getto toccato, oppure -1 se non c'era niente in arrivo.
 */
export function pressJets(chart: Chart, state: JetsState): number {
  let found = -1;
  let closest = chart.reach;
  for (let i = 0; i < chart.jets.length; i++) {
    if (state.verdict[i] !== null) continue;
    const distance = Math.abs(state.elapsed - chart.jets[i]!.at);
    if (distance <= closest) {
      found = i;
      closest = distance;
    }
  }
  if (found < 0) {
    // Premuto nel vuoto: si brucia il getto che sta per arrivare, se è questione di mezzo battito.
    state.streak = 0;
    const next = chart.jets.findIndex(
      (jet, i) =>
        state.verdict[i] === null && jet.at > state.elapsed && jet.at - state.elapsed <= chart.beat / 2,
    );
    if (next >= 0) judge(state, next, chart.jets[next]!.fake ? 'fake' : 'early');
    return next;
  }
  const jet = chart.jets[found]!;
  const offset = state.elapsed - jet.at;
  judge(
    state,
    found,
    jet.fake ? 'fake' : Math.abs(offset) <= chart.window ? 'hit' : offset < 0 ? 'early' : 'late',
  );
  return found;
}
