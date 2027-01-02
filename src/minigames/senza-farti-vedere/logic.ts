// Le regole di «Senza farti vedere»: una mossa a testa su una rete di casette. Senza scena né DOM.
// I numeri sono quelli della scheda; le reti nascono su una griglia, così le canaline non si incrociano mai
// e le frecce bastano a muoversi.

import { seeded } from '../shell/random';

export const COLS = 5;
export const ROWS = 3;

export interface Level {
  nodes: number;
  /** Canaline oltre quelle che servono a collegare tutto: al più tante (sulla griglia non sempre ci stanno). */
  extra: number;
  weak: number;
  guards: number;
  /** Passi del giro di un guardiano, prima di ripetersi. */
  round: number;
  locked: boolean;
  lures: number;
  /** Fra quante mosse deve stare la strada più corta. */
  least: number;
  most: number;
}

const level = (
  nodes: number,
  extra: number,
  weak: number,
  guards: number,
  round: number,
  locked: number,
  lures: number,
  least: number,
  most: number,
): Level => ({ nodes, extra, weak, guards, round, locked: locked > 0, lures, least, most });

export const LEVELS: readonly Level[] = [
  level(7, 2, 1, 0, 0, 0, 0, 4, 7),
  level(8, 3, 1, 1, 4, 0, 0, 5, 10),
  level(9, 4, 2, 1, 5, 0, 0, 7, 13),
  level(10, 5, 2, 2, 5, 0, 1, 8, 16),
  level(11, 5, 2, 2, 6, 1, 1, 10, 19),
  level(12, 6, 3, 2, 6, 1, 1, 12, 24),
];

/** La casetta 0 è l'ingresso: i guardiani non ci vanno mai. */
export interface Net {
  cells: readonly (readonly [col: number, row: number])[];
  links: readonly (readonly number[])[];
  weak: readonly number[];
  /** La porta chiusa e il posto della chiave; -1 se non ci sono. */
  locked: number;
  key: number;
  rounds: readonly (readonly number[])[];
  lures: number;
  /** Mosse della strada più corta, senza usare l'esca. */
  least: number;
}

export interface Guard {
  at: number;
  /** Il punto del suo giro. */
  i: number;
  /** I passi che deve fare per l'esca, prima di riprendere il giro. */
  detour: readonly number[];
}

export interface State {
  at: number;
  guards: readonly Guard[];
  /** Un bit per ogni luce presa. */
  taken: number;
  key: boolean;
  lures: number;
}

export const begin = (net: Net): State => ({
  at: 0,
  guards: net.rounds.map((round) => ({ at: round[0]!, i: 0, detour: [] })),
  taken: 0,
  key: net.key < 0,
  lures: net.lures,
});

/** Dove sarà il guardiano `n` fra una mossa: è ciò che si vede acceso sulla canalina. */
export const ahead = (net: Net, guard: Guard, n: number): number =>
  guard.detour[0] ?? net.rounds[n]![(guard.i + 1) % net.rounds[n]!.length]!;

/** Si può andare lì (o restare): è vicina, e se è chiusa si ha la chiave. */
export const reaches = (net: Net, state: State, to: number): boolean =>
  (to === state.at || net.links[state.at]!.includes(to)) && (to !== net.locked || state.key);

/** Il guardiano che ti vede facendo quella mossa: stessa casetta, o incrociati sulla canalina. -1: nessuno. */
export const seenBy = (net: Net, state: State, to: number): number =>
  state.guards.findIndex((guard, n) => {
    const next = ahead(net, guard, n);
    return next === to || (guard.at === to && next === state.at);
  });

/** Una mossa per uno: si chiama solo se `reaches` e nessuno vede. */
export function move(net: Net, state: State, to: number): State {
  const guards = state.guards.map((guard, n) => {
    const at = ahead(net, guard, n);
    return guard.detour.length
      ? { at, i: guard.i, detour: guard.detour.slice(1) }
      : { at, i: (guard.i + 1) % net.rounds[n]!.length, detour: guard.detour };
  });
  const found = net.weak.indexOf(to);
  return {
    at: to,
    guards,
    taken: found < 0 ? state.taken : state.taken | (1 << found),
    key: state.key || to === net.key,
    lures: state.lures,
  };
}

export const allTaken = (net: Net, state: State): boolean => state.taken === (1 << net.weak.length) - 1;
export const won = (net: Net, state: State): boolean => state.at === 0 && allTaken(net, state);

/** La strada più corta di un guardiano, senza la partenza e senza passare dall'ingresso; `null` se non c'è. */
function walk(net: Net, from: number, to: number): number[] | null {
  const before = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (const node of queue)
    for (const next of net.links[node]!)
      if (next && !before.has(next)) {
        before.set(next, node);
        queue.push(next);
      }
  if (!before.has(to)) return null;
  const path: number[] = [];
  for (let node = to; node !== from; node = before.get(node)!) path.unshift(node);
  return path;
}

/**
 * L'esca suona in una casetta vicina a chi gioca: il guardiano più vicino ci va, annusa, torna dov'era e
 * riprende il giro. Non è una mossa: il suo passo acceso cambia subito. `null`: lì non si può.
 */
export function lure(net: Net, state: State, at: number): State | null {
  if (!state.lures || at === 0 || !net.links[state.at]!.includes(at)) return null;
  const ways = state.guards.map((guard) => walk(net, guard.at, at));
  let nearest = -1;
  ways.forEach((way, n) => {
    if (way && (nearest < 0 || way.length < ways[nearest]!.length)) nearest = n;
  });
  if (nearest < 0) return null;
  const guards = state.guards.map((guard, n) =>
    n === nearest ? { ...guard, detour: [...ways[n]!, at, ...walk(net, at, guard.at)!] } : guard,
  );
  return { ...state, guards, lures: state.lures - 1 };
}

const stamp = (s: State) =>
  `${s.at},${s.taken},${+s.key},${s.guards.map((g) => `${g.at}.${g.i}.${g.detour.length}`).join()}`;

/** Le mosse (casetta dopo casetta) che portano a uscire con tutto, senza usare l'esca; `null` se non c'è. */
export function solve(net: Net, from: State): number[] | null {
  if (won(net, from)) return [];
  const seen = new Set([stamp(from)]);
  const queue: { state: State; path: number[] }[] = [{ state: from, path: [] }];
  for (const { state, path } of queue) {
    for (const to of [state.at, ...net.links[state.at]!]) {
      if (!reaches(net, state, to) || seenBy(net, state, to) >= 0) continue;
      const next = move(net, state, to);
      const id = stamp(next);
      if (seen.has(id)) continue;
      seen.add(id);
      if (won(net, next)) return [...path, to];
      queue.push({ state: next, path: [...path, to] });
    }
  }
  return null;
}

function attempt(l: Level, random: () => number): Omit<Net, 'least'> | null {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const shuffle = <T>(list: T[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  };
  const cells: (readonly [number, number])[] = [[0, Math.floor(random() * ROWS)]];
  const links: number[][] = [[]];
  const around = ([col, row]: readonly [number, number]) =>
    (
      [
        [col - 1, row],
        [col + 1, row],
        [col, row - 1],
        [col, row + 1],
      ] as const
    ).filter(
      ([c, r]) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !cells.some(([x, y]) => x === c && y === r),
    );
  const tie = (a: number, b: number) => {
    links[a]!.push(b);
    links[b]!.push(a);
  };
  // Ogni casetta nuova si attacca a una delle ultime tre; se sono circondate, a una qualunque.
  for (let i = 1; i < l.nodes; i++) {
    const open = cells.map((_, n) => n).filter((n) => around(cells[n]!).length);
    const recent = open.filter((n) => n >= i - 3);
    const from = pick(recent.length ? recent : open);
    cells.push(pick(around(cells[from]!)));
    links.push([]);
    tie(from, i);
  }
  const pairs: [number, number][] = [];
  cells.forEach(([c, r], a) =>
    cells.forEach(([x, y], b) => {
      if (a < b && Math.abs(c - x) + Math.abs(r - y) === 1 && !links[a]!.includes(b)) pairs.push([a, b]);
    }),
  );
  if (pairs.length < Math.max(1, l.extra - 2)) return null;
  for (const [a, b] of shuffle(pairs).slice(0, l.extra)) tie(a, b);

  const free = shuffle(cells.map((_, n) => n).slice(1));
  const weak = free.slice(0, l.weak);
  const rounds: number[][] = [];
  for (let guard = 0; guard < l.guards; guard++) {
    let found: number[] | undefined;
    for (let tries = 0; tries < 200 && !found; tries++) {
      const round = [2 + Math.floor(random() * (l.nodes - 2))];
      while (round.length < l.round) {
        const on = links[round[round.length - 1]!]!.filter((x) => x !== 0);
        if (!on.length) break;
        round.push(pick(on));
      }
      const [first, last] = [round[0]!, round[round.length - 1]!];
      const closed = first === last || links[last]!.includes(first);
      if (round.length === l.round && closed && !rounds.some((r) => r[0] === first)) found = round;
    }
    if (!found) return null;
    rounds.push(found);
  }
  return {
    cells,
    links,
    weak,
    locked: l.locked ? weak[weak.length - 1]! : -1,
    key: l.locked ? free[l.weak + 1]! : -1,
    rounds,
    lures: l.lures,
  };
}

/** Stesso seme, stessa rete. Si scartano quelle senza uscita o fuori misura. */
export function createNet(at: number, seed: number): Net {
  const l = LEVELS[at]!;
  const random = seeded(seed);
  for (;;) {
    const net = attempt(l, random);
    if (!net) continue;
    const full = { ...net, least: 0 };
    const path = solve(full, begin(full));
    if (path && path.length >= l.least && path.length <= l.most) return { ...full, least: path.length };
  }
}
