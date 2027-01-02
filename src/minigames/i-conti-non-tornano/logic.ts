// Prove vere e una falsa: si smentiscono due prove della stessa persona che non possono stare insieme.
// Numeri e generatore sono quelli del programma di prova della scheda (prova-conti.py).

import { seeded } from '../shell/random';

/** Officina, Elettronica, Stampa 3D, Reti, Area pausa, Piazza: minuti a piedi fra due posti. */
export const WALK: readonly (readonly number[])[] = [
  [0, 2, 3, 3, 2, 2],
  [2, 0, 2, 4, 3, 3],
  [3, 2, 0, 2, 4, 4],
  [3, 4, 2, 0, 3, 5],
  [2, 3, 4, 3, 0, 2],
  [2, 3, 4, 5, 2, 0],
];
export const PEOPLE = ['amal', 'teo', 'nives', 'lina', 'ada', 'rocco', 'tullio', 'miro'] as const;
export type Source = 'badge' | 'photo' | 'receipt' | 'print' | 'note' | 'net';
/** Di quanto sbagliano gli orologi che possono sbagliare: stampante avanti, lettore della porta indietro. */
export const OFFSETS: Partial<Record<Source, number>> = { print: 10, badge: -5 };
/** Il distributore sta solo in Officina, Area pausa e Piazza. */
const VENDING = [0, 4, 5];
/** Confronti a vuoto concessi dal secondo livello. */
export const SPARE = 4;
export const STORIES = 4;

export interface Level {
  people: number;
  proofs: number;
  /** Contano i minuti di strada. */
  walk: boolean;
  /** Orologi sbagliati. */
  clocks: number;
  /** Prove che non c'entrano: senza nome. */
  extra: number;
  /** Dopo la coppia si chiede quale delle due è sbagliata. */
  ask: boolean;
}

const level = (people: number, proofs: number, walk: number, clocks: number, extra: number, ask = 0) => ({
  people,
  proofs,
  walk: !!walk,
  clocks,
  extra,
  ask: !!ask,
});
export const LEVELS: readonly Level[] = [
  level(2, 5, 0, 0, 1),
  level(3, 6, 0, 0, 1),
  level(3, 7, 1, 0, 1),
  level(3, 8, 1, 1, 1),
  level(4, 9, 1, 1, 2, 1),
  level(4, 10, 1, 2, 2, 1),
];

export interface Proof {
  /** Indice in `Game.people`; -1: nessun nome. */
  who: number;
  place: number;
  /** Minuto vero, contato dalle 18. */
  time: number;
  source: Source;
  /** Di quanto sbaglia l'orologio che l'ha scritta. */
  off: number;
  fake?: true;
}

export type Pair = readonly [number, number];

/** Due prove che non possono essere vere insieme. Senza strada conta solo la stessa ora. */
export function clash(a: Proof, b: Proof, walk: boolean, shown = false): boolean {
  if (a.who < 0 || a.who !== b.who || a.place === b.place) return false;
  const gap = Math.abs(a.time - b.time + (shown ? a.off - b.off : 0));
  return gap < (walk ? WALK[a.place]![b.place]! : 1);
}

export function clashes(proofs: readonly Proof[], walk: boolean, shown = false): Pair[] {
  const found: Pair[] = [];
  for (let a = 0; a < proofs.length; a++)
    for (let b = a + 1; b < proofs.length; b++)
      if (clash(proofs[a]!, proofs[b]!, walk, shown)) found.push([a, b]);
  return found;
}

/** Le coppie che vale la pena guardare: stessa persona, due posti diversi. */
export const worthComparing = (proofs: readonly Proof[]): Pair[] =>
  proofs.flatMap((a, i) =>
    proofs.flatMap((b, j): Pair[] =>
      j > i && a.who >= 0 && a.who === b.who && a.place !== b.place ? [[i, j]] : [],
    ),
  );

type Random = () => number;
const below = (random: Random, n: number) => Math.floor(random() * n);
const between = (random: Random, from: number, to: number) => from + below(random, to - from + 1);
function shuffled<T>(random: Random, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = below(random, i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** Un caso qualsiasi: i giri veri delle persone, qualche momento preso da lì, e uno spostato altrove. */
function attempt(random: Random, { people, proofs, extra }: Level): Proof[] {
  const rounds = Array.from({ length: people }, () => {
    const round = [{ time: 0, place: below(random, 6) }];
    for (let i = 0, time = 0; i < 4; i++) {
      const from = round[round.length - 1]!.place;
      const to = (from + 1 + below(random, 5)) % 6;
      time += between(random, 4, 9) + WALK[from]![to]!;
      round.push({ time, place: to });
    }
    return round;
  });
  const truth = (who: number): Proof => {
    const round = rounds[who]!;
    const i = below(random, 5);
    const { time, place } = round[i]!;
    const leaves = i < 4 ? round[i + 1]!.time - WALK[place]![round[i + 1]!.place]! : time + 6;
    return { who, place, time: between(random, time, Math.max(time, leaves - 1)), source: 'note', off: 0 };
  };
  const list = Array.from({ length: proofs - 1 - extra }, (_, i) => truth(i % people));
  const moved = truth(below(random, people));
  list.push({ ...moved, place: (moved.place + 1 + below(random, 5)) % 6, fake: true });
  for (let i = 0; i < extra; i++)
    list.push({ who: -1, place: below(random, 6), time: between(random, 0, 40), source: 'note', off: 0 });
  return shuffled(random, list);
}

/** La falsa si deve poter trovare, ed è una sola. */
function sound(list: Proof[], at: number, { walk, ask }: Level): boolean {
  const found = clashes(list, walk);
  if (found.length !== (ask ? 2 : 1)) return false;
  if (ask) {
    const shared = found[0]!.filter((i) => found[1]!.includes(i));
    if (shared.length !== 1 || !list[shared[0]!]!.fake) return false;
  } else if (!found[0]!.some((i) => list[i]!.fake)) return false;
  const who = list[found[0]![0]]!.who;
  if (list.filter((p) => p.who === who).length < (at === 0 ? 2 : 3)) return false;
  if (walk && found.every(([a, b]) => list[a]!.time === list[b]!.time)) return false;
  // Dove la strada non conta, nessuna coppia deve essere impossibile a piedi: «ci sta» sarebbe una bugia.
  if (!walk && clashes(list, true).length !== found.length) return false;
  // Chi guarda ogni coppia di una persona non finisce i confronti.
  return worthComparing(list).length <= SPARE + 1;
}

/** Dà a ogni prova la sua carta; gli orologi sbagliati devono cambiare la risposta. */
function paper(random: Random, list: Proof[], { walk, clocks }: Level): boolean {
  const wrong = shuffled(random, Object.keys(OFFSETS) as Source[]).slice(0, clocks);
  const order = shuffled(
    random,
    list.map((_, i) => i),
  );
  // Carte diverse: ogni prova prende quella che finora è comparsa meno.
  const used: Partial<Record<Source, number>> = {};
  list.forEach((proof) => {
    const right = shuffled(
      random,
      (['badge', 'photo', 'receipt', 'print', 'note', 'net'] as const).filter(
        (source) => !wrong.includes(source) && (source !== 'receipt' || VENDING.includes(proof.place)),
      ),
    ).sort((a, b) => (used[a] ?? 0) - (used[b] ?? 0));
    proof.source = right[0]!;
    used[proof.source] = (used[proof.source] ?? 0) + 1;
    proof.off = 0;
  });
  wrong.forEach((source, i) => {
    const proof = list[order[i]!]!;
    proof.source = source;
    proof.off = OFFSETS[source]!;
  });
  const cards = new Set(list.map((p) => `${p.who} ${p.place} ${p.time + p.off}`));
  if (cards.size !== list.length) return false;
  return !clocks || String(clashes(list, walk, true)) !== String(clashes(list, walk));
}

export interface Game {
  level: Level;
  /** I nomi delle persone del caso, come id. */
  people: string[];
  proofs: Proof[];
  story: number;
  /** Confronti a vuoto concessi. */
  limit: number;
  misses: number;
  /** I fili tirati: coppie trovate che si smentiscono. */
  threads: Pair[];
  solved: boolean;
}

export function createGame(at: number, seed: number, calm = false): Game {
  const level = LEVELS[at]!;
  const random = seeded(seed);
  const people = shuffled<string>(random, [...PEOPLE]).slice(0, level.people);
  for (let tries = 0; tries < 200_000; tries++) {
    const proofs = attempt(random, level);
    if (!sound(proofs, at, level) || !paper(random, proofs, level)) continue;
    return {
      level,
      people,
      proofs,
      story: Math.abs(seed) % STORIES,
      limit: at === 0 || calm ? Infinity : SPARE,
      misses: 0,
      threads: [],
      solved: false,
    };
  }
  throw new Error(`Nessun caso per il livello ${at + 1} col seme ${seed}`);
}

export const isLost = (game: Game) => game.misses > game.limit;
export const isOver = (game: Game) => game.solved || isLost(game);
/** Si è tirato un filo e resta da dire quale prova è sbagliata. */
export const asking = (game: Game) => game.level.ask && game.threads.length > 0;
export const tied = (game: Game, at: number) => game.threads.some((pair) => pair.includes(at));

export type Answer = 'nameless' | 'others' | 'place' | 'fits' | 'clash';

/** Accosta due prove. Se si smentiscono resta il filo, se no è un confronto a vuoto. */
export function compare(game: Game, a: number, b: number): Answer {
  const one = game.proofs[a]!;
  const two = game.proofs[b]!;
  if (clash(one, two, game.level.walk)) {
    const known = game.threads.some((pair) => pair.includes(a) && pair.includes(b));
    if (!known) game.threads.push([a, b]);
    if (!game.level.ask) game.solved = true;
    return 'clash';
  }
  game.misses++;
  if (one.who < 0 || two.who < 0) return 'nameless';
  if (one.who !== two.who) return 'others';
  return one.place === two.place ? 'place' : 'fits';
}

/** «È questa quella sbagliata.» */
export function accuse(game: Game, at: number): boolean {
  if (game.proofs[at]!.fake) game.solved = true;
  else game.misses++;
  return game.solved;
}

/** L'ora come sta scritta: «18:05». */
export function clock(minutes: number): string {
  const all = 18 * 60 + minutes;
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`;
}
