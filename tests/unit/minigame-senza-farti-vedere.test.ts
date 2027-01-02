import { describe, expect, it } from 'vitest';
import {
  ahead,
  allTaken,
  begin,
  createNet,
  LEVELS,
  lure,
  move,
  reaches,
  seenBy,
  solve,
  won,
  type Net,
  type State,
} from '../../src/minigames/senza-farti-vedere/logic';
import { seeded } from '../../src/minigames/shell/random';

const SEEDS = 150;

/** Chi gioca come una persona: va verso la meta più vicina, guarda due mosse avanti, ogni tanto legge male. */
function player(net: Net, random: () => number, ahead2 = 2, mistakes = 0.08): boolean {
  let state = begin(net);
  const far = (to: number, key: boolean) => {
    const distance = new Map([[to, 0]]);
    const queue = [to];
    for (const x of queue)
      for (const y of net.links[x]!)
        if (!distance.has(y) && (key || y !== net.locked || to === net.locked)) {
          distance.set(y, distance.get(x)! + 1);
          queue.push(y);
        }
    return distance;
  };
  const options = (s: State) => [s.at, ...net.links[s.at]!].filter((to) => reaches(net, s, to));
  const safe = (s: State, n: number): boolean =>
    n === 0 || options(s).some((to) => seenBy(net, s, to) < 0 && safe(move(net, s, to), n - 1));
  for (let step = 0; step < 60; step++) {
    let goals = net.weak.filter((x, i) => !(state.taken & (1 << i)) && (state.key || x !== net.locked));
    if (!state.key) goals.push(net.key);
    if (allTaken(net, state)) goals = [0];
    const map = goals
      .map((goal) => far(goal, state.key))
      .reduce((a, b) => ((a.get(state.at) ?? 99) <= (b.get(state.at) ?? 99) ? a : b));
    const all = options(state);
    const good = all.filter(
      (to) => random() < mistakes || (seenBy(net, state, to) < 0 && safe(move(net, state, to), ahead2 - 1)),
    );
    const scored = (good.length ? good : all).map((to) => [(map.get(to) ?? 99) + random() / 2, to] as const);
    const to = scored.sort((a, b) => a[0] - b[0])[0]![1];
    if (seenBy(net, state, to) >= 0) return false;
    state = move(net, state, to);
    if (won(net, state)) return true;
  }
  return false;
}

describe('Senza farti vedere', () => {
  it('ogni rete di ogni livello si vince, nelle mosse della scheda', () => {
    LEVELS.forEach((level, at) => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const net = createNet(at, seed);
        expect(net.links).toHaveLength(level.nodes);
        const loops = net.links.flat().length / 2 - (level.nodes - 1);
        expect(loops).toBeGreaterThanOrEqual(Math.max(1, level.extra - 2));
        expect(loops).toBeLessThanOrEqual(level.extra);
        expect(net.weak).toHaveLength(level.weak);
        expect(net.rounds).toHaveLength(level.guards);
        expect(net.locked >= 0).toBe(level.locked);
        expect(net.least).toBeGreaterThanOrEqual(level.least);
        expect(net.least).toBeLessThanOrEqual(level.most);
        let state = begin(net);
        const path = solve(net, state)!;
        for (const to of path) {
          expect(reaches(net, state, to)).toBe(true);
          expect(seenBy(net, state, to)).toBe(-1);
          state = move(net, state, to);
        }
        expect(won(net, state)).toBe(true);
        expect(path.length).toBe(net.least);
      }
    });
  });

  it('chi guarda due mosse avanti ce la fa: al primo livello sempre, dopo quasi sempre entro tre volte', () => {
    LEVELS.forEach((_, at) => {
      let first = 0;
      let three = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const net = createNet(at, seed);
        const random = seeded(seed * 7919);
        const tries = [player(net, random), player(net, random), player(net, random)];
        first += +tries[0]!;
        three += +tries.some(Boolean);
      }
      if (at === 0) expect(first).toBe(SEEDS);
      expect(first / SEEDS).toBeGreaterThan(0.45);
      expect(three / SEEDS).toBeGreaterThan(0.75);
    });
  });

  it('si è visti nella stessa casetta o incrociandosi sulla canalina', () => {
    const net: Net = {
      cells: [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      links: [[1], [0, 2], [1]],
      weak: [2],
      locked: -1,
      key: -1,
      rounds: [[2, 1]],
      lures: 0,
      least: 0,
    };
    const state = begin(net);
    expect(ahead(net, state.guards[0]!, 0)).toBe(1);
    expect(seenBy(net, state, 1)).toBe(0);
    const at1 = { ...state, at: 1 };
    // Lui va da 2 a 1 mentre si va da 1 a 2.
    expect(seenBy(net, at1, 2)).toBe(0);
    expect(seenBy(net, at1, 0)).toBe(-1);
  });

  it('l’esca porta il guardiano più vicino in quella casetta e poi lo rimette sul giro', () => {
    let tried = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const net = createNet(3, seed);
      let state = begin(net);
      const to = net.links[0]![0]!;
      const called = lure(net, state, to);
      // Nessun guardiano ci arriva senza passare dall'ingresso: l'esca resta in tasca.
      if (!called) continue;
      const n = called!.guards.findIndex((g) => g.detour.length);
      const origin = state.guards[n]!;
      state = called!;
      let passed = false;
      while (state.guards[n]!.detour.length) {
        const guard = state.guards[n]!;
        const next = ahead(net, guard, n);
        expect(next === guard.at || net.links[guard.at]!.includes(next)).toBe(true);
        expect(next).not.toBe(0);
        passed ||= next === to;
        state = move(net, state, state.at);
      }
      expect(passed).toBe(true);
      expect(state.guards[n]).toMatchObject({ at: origin.at, i: origin.i });
      expect(lure(net, state, to)).toBeNull();
      tried++;
    }
    expect(tried).toBeGreaterThan(45);
  });

  it('lo stesso seme dà la stessa rete', () => {
    expect(createNet(5, 99)).toEqual(createNet(5, 99));
  });
});
