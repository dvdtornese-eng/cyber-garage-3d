import { describe, expect, it } from 'vitest';
import {
  advance,
  echoes,
  free,
  LEVELS,
  makeMap,
  METRE,
  nextMove,
  obstacleAt,
  ping,
  route,
  startRun,
  STEPS,
  turn,
  type Run,
} from '../../src/minigames/l-eco/logic';
import { seeded } from '../../src/minigames/shell/random';

/**
 * Giocato con i limiti di una persona, con i numeri della scheda: a volte legge una tacca in più o in meno
 * (di più con le tende e i due ritorni), ogni tanto scorda una casella, ci mette del suo a reagire.
 */
function play(level: number, seed: number) {
  const random = seeded(seed * 2654435761 + level);
  const between = (a: number, b: number) => a + random() * (b - a);
  const reading = between(0.04, 0.14);
  const forgets = between(0.004, 0.02);
  const reacts = between(0.35, 0.6);
  const run = startRun(level, seed);
  const { size, goal } = run.map;
  const rules = run.level;
  const two = rules.posts + rules.soft > 0;
  const exit = goal[1] * size + goal[0];
  /** Che cosa si crede di ogni casella: piena o libera. */
  const known = new Map<number, boolean>();
  let time = 0;
  while (run.status === 'on' && time < 400) {
    time += 0.1;
    const walls = new Set([...known].filter(([, full]) => full).map(([cell]) => cell));
    const way = route(size, walls, run.y * size + run.x, exit);
    if (!way?.length) {
      known.clear();
      continue;
    }
    const dx = (way[0]! % size) - run.x;
    const dy = Math.floor(way[0]! / size) - run.y;
    const dir = STEPS.findIndex(([a, b]) => a === dx && b === dy);
    while (run.dir !== dir) turn(run, 1);
    let straight = 0;
    while (way[straight] === (run.y + dy * (straight + 1)) * size + run.x + dx * (straight + 1)) straight++;
    const cell = (i: number) => (run.y + dy * i) * size + run.x + dx * i;
    let unknown = false;
    for (let i = 1; i <= straight; i++) unknown ||= !known.has(cell(i));
    if (unknown && run.sounds < rules.sounds) {
      const heard = ping(run)!;
      const first = heard.echoes[0]!;
      time += reacts + 1.2 + (first.distance + 1) * METRE + (rules.ticks ? 0.6 : 0) + (two ? 0.5 : 0);
      let read = first.distance;
      const wrong =
        reading * (rules.ticks ? 1.6 : 0.6) +
        (two ? 0.7 * reading : 0) +
        (first.kind === 'curtain' ? 0.18 : 0);
      if (random() < wrong) read = Math.max(0, read + (random() < 0.5 ? -1 : 1));
      const inside = (i: number) => {
        const x = run.x + dx * i;
        const y = run.y + dy * i;
        return x >= 0 && y >= 0 && x < size && y < size;
      };
      for (let i = 1; i <= read; i++) if (inside(i)) known.set(cell(i), false);
      if (inside(read + 1) && cell(read + 1) !== exit) known.set(cell(read + 1), true);
      continue;
    }
    time += 0.45;
    const bumped = advance(run);
    if (bumped) {
      known.set(way[0]!, true);
      time += 1.2;
    } else known.set(run.y * size + run.x, false);
    for (const at of [...known.keys()]) if (random() < forgets) known.delete(at);
  }
  return { won: run.status === 'won', sounds: run.sounds, time };
}

describe('L’eco: le regole', () => {
  it('un metro sono 0,29 secondi: il suono rallentato 50 volte, andata e ritorno', () => {
    expect(METRE).toBeCloseTo((2 / 340) * 50, 10);
    expect(METRE.toFixed(2)).toBe('0.29');
  });

  it('ha i sei livelli della scheda', () => {
    expect(LEVELS.map((l) => [l.size, l.obstacles, l.soft, l.ticks, l.sounds, l.bumps])).toEqual([
      [5, 0, 0, false, Infinity, Infinity],
      [5, 4, 0, false, Infinity, 3],
      [6, 7, 0, true, Infinity, 3],
      [6, 8, 0, true, Infinity, 2],
      [7, 11, 3, true, Infinity, 2],
      [7, 11, 3, true, 14, 1],
    ]);
    expect(LEVELS.map((l) => l.posts > 0)).toEqual([false, false, false, true, true, true]);
  });

  it('con lo stesso seme la stanza è la stessa, e una via c’è sempre', () => {
    LEVELS.forEach((rules, level) => {
      for (let seed = 0; seed < 200; seed++) {
        const map = makeMap(level, seed);
        expect(makeMap(level, seed)).toEqual(map);
        expect(map.obstacles).toHaveLength(rules.obstacles);
        expect(map.obstacles.filter((item) => item.kind === 'curtain')).toHaveLength(rules.soft);
        expect(map.obstacles.filter((item) => item.kind === 'post')).toHaveLength(rules.posts);
        const size = map.size;
        const blocked = new Set(map.obstacles.map((item) => item.y * size + item.x));
        const [from, to] = [map.start, map.goal].map(([x, y]) => y * size + x);
        expect(blocked.has(from!) || blocked.has(to!)).toBe(false);
        expect(route(size, blocked, from!, to!)).not.toBeNull();
      }
    });
    expect(makeMap(3, 1)).not.toEqual(makeMap(3, 2));
  });

  it('il primo ritorno dice di quante caselle si può avanzare', () => {
    for (let seed = 0; seed < 200; seed++) {
      const map = makeMap(5, seed);
      for (let dir = 0; dir < 4; dir++) {
        const [x, y] = map.start;
        const back = echoes(map, x, y, dir);
        const clear = free(map, x, y, dir);
        expect(back[0]!.distance).toBe(clear);
        const [dx, dy] = STEPS[dir]!;
        expect(obstacleAt(map, x + dx * (clear + 1), y + dy * (clear + 1))?.kind ?? 'wall').toBe(
          back[0]!.kind,
        );
        // Paletti e tende rimandano poco, e dietro si sente una cosa più grande, più tardi.
        const small = back[0]!.kind === 'post' || back[0]!.kind === 'curtain';
        expect(back).toHaveLength(small ? 2 : 1);
        if (!small) continue;
        expect(back[1]!.distance).toBeGreaterThan(back[0]!.distance);
        expect(back[1]!.strength).toBeGreaterThan(back[0]!.strength);
      }
    }
  });

  it('si urta senza danni, si perde solo oltre gli urti concessi', () => {
    const run = startRun(1, 7);
    // Verso il muro di sinistra: tre urti concessi, al quarto si perde.
    for (let i = 1; i <= 3; i++) {
      expect(advance(run)).toMatchObject({ kind: 'wall', misread: null });
      expect(run.status).toBe('on');
    }
    advance(run);
    expect(run.status).toBe('lost');
    expect([run.x, run.y]).toEqual([0, 4]);
  });

  it('dopo un urto sa dire quanto si era letto di troppo', () => {
    const run = startRun(1, 7);
    expect(ping(run)!.echoes[0]!.distance).toBe(0);
    expect(advance(run)!.misread).toEqual({ said: 1, was: 0 });
  });

  it('i suoni contati finiscono', () => {
    const run = startRun(5, 1);
    for (let i = 0; i < 14; i++) expect(ping(run)).not.toBeNull();
    expect(ping(run)).toBeNull();
    expect(run.sounds).toBe(14);
  });

  it('il cerchio della prova porta alla spia: gira, suona, avanza', () => {
    for (let seed = 0; seed < 50; seed++) {
      const run: Run = startRun(0, seed);
      const moves: string[] = [];
      for (let i = 0; i < 60 && run.status === 'on'; i++) {
        const move = nextMove(run);
        moves.push(move);
        if (move === 'left') turn(run, -1);
        else if (move === 'right') turn(run, 1);
        else if (move === 'ping') ping(run);
        else expect(advance(run)).toBeNull();
      }
      expect(run.status).toBe('won');
      expect(moves.slice(0, 3)).toEqual(['right', 'ping', 'ahead']);
    }
  });

  it('un giocatore con limiti umani vince tutti e sei i livelli, quasi sempre entro tre', () => {
    const GAMES = 400;
    const least = [1, 1, 0.97, 0.95, 0.94, 0.82];
    LEVELS.forEach((rules, level) => {
      let first = 0;
      let within = 0;
      let time = 0;
      for (let game = 0; game < GAMES; game++) {
        const results = [0, 1, 2].map((k) => play(level, level * 100000 + game * 10 + k));
        if (results[0]!.won) first++;
        if (results.some((result) => result.won)) within++;
        time += results[0]!.time;
        expect(results[0]!.sounds).toBeLessThanOrEqual(rules.sounds);
      }
      const label = `livello ${level + 1}: primo ${first / GAMES}, entro tre ${within / GAMES}, ${Math.round(time / GAMES)} s`;
      console.log(label);
      expect(first / GAMES, label).toBeGreaterThanOrEqual(least[level]!);
      expect(within / GAMES, label).toBeGreaterThanOrEqual(0.97);
      // Circa un minuto.
      expect(time / GAMES, label).toBeLessThan(90);
    });
  });
});
