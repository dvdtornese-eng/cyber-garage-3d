import { describe, expect, it } from 'vitest';
import {
  COLUMNS,
  LEVELS,
  choose,
  createGame,
  flip,
  go,
  isOver,
  isWon,
  nextFlip,
  outputs,
  reaches,
  step,
  waiting,
  worst,
  type Game,
} from '../../src/minigames/la-strada-libera/logic';
import { seeded } from '../../src/minigames/shell/random';

const TICK = 0.05;

/**
 * Il giocatore della scheda (prova-strada-libera.py): guarda la capsula più vicina a uno scambio sbagliato,
 * ne gira uno alla volta, ci mette un giro di leva più un'occhiata, e ogni tanto sbaglia.
 */
function play(level: number, seed: number, precision: number): Game {
  const random = seeded(seed * 7919 + level);
  const game = createGame(level, seed, false);
  let free = 0;
  while (!isOver(game)) {
    step(game, TICK);
    if (game.time < free) continue;
    const queue = game.capsules
      .filter((capsule) => capsule.column < COLUMNS)
      .sort((a, b) => (1 - a.at) / (a.urgent ? 1.5 : 1) - (1 - b.at) / (b.urgent ? 1.5 : 1));
    for (const capsule of queue) {
      const { column, row, goal, at } = capsule;
      const way = choose(game, column, row, goal);
      if (way === null || way === game.switches[column]![row]) continue;
      // Se un'altra sta per passare di lì, prima lascia passare quella.
      if (queue.some((q) => q !== capsule && q.column === column && q.row === row && q.at > at)) continue;
      if (random() < precision) flip(game, column, row);
      free = game.time + 0.55 + 0.45 * (0.6 + random() * 0.8);
      break;
    }
  }
  return game;
}

describe('La strada libera', () => {
  it('i livelli sono quelli della scheda', () => {
    expect(
      LEVELS.map((l) => [l.rows, l.every, l.segment, l.broken, Number(l.urgent), l.capsules, l.allowed]),
    ).toEqual([
      [2, 4.2, 2, 0, 0, 8, 8],
      [3, 2.6, 1.9, 0, 0, 12, 3],
      [3, 2.1, 1.8, 0, 1, 16, 3],
      [4, 1.9, 1.7, 1, 0, 20, 4],
      [4, 1.7, 1.6, 1, 1, 24, 5],
      [4, 1.55, 1.5, 2, 1, 28, 5],
    ]);
  });

  it('ogni scambio manda dritto o verso il vicino', () => {
    expect(outputs(4, 0, 0)).toEqual([0, 1]);
    expect(outputs(4, 0, 3)).toEqual([3, 2]);
    expect(outputs(4, 1, 0)).toEqual([0, 3]);
    expect(outputs(4, 1, 2)).toEqual([2, 1]);
    expect(outputs(3, 0, 2)).toEqual([2, 0]);
    expect(outputs(2, 1, 0)).toEqual([0, 1]);
  });

  it('i tubi rotti sono quelli del livello, e ogni arrivo resta raggiungibile', () => {
    for (let seed = 1; seed <= 300; seed++)
      LEVELS.forEach((rules, level) => {
        const game = createGame(level, seed, false);
        expect(game.broken.flat().filter(Boolean)).toHaveLength(rules.broken);
        expect(game.broken[0]!.some(Boolean)).toBe(false);
        for (let goal = 0; goal < rules.rows; goal++)
          expect(game.broken[0]!.some((_, row) => reaches(game, 0, row, goal))).toBe(true);
      });
  });

  it('chi sta attento vince, chi si distrae meno: come nella scheda', { timeout: 120_000 }, () => {
    const games = 200;
    LEVELS.forEach((_, level) => {
      const share = (precision: number) =>
        Array.from({ length: games }, (_, n) => Number(isWon(play(level, n + 1, precision)))).reduce(
          (a, b) => a + b,
        ) / games;
      const attentive = share(0.93);
      const distracted = share(0.8);
      // Dalla scheda: attento dal 100 % al 91 %, distratto dal 100 % al 60 %.
      expect(attentive, `livello ${level + 1}, attento`).toBeGreaterThan(0.85);
      expect(distracted, `livello ${level + 1}, distratto`).toBeGreaterThan(0.5);
      expect(distracted, `livello ${level + 1}`).toBeLessThanOrEqual(attentive);
      if (level === 5) expect(distracted).toBeLessThan(0.8);
    });
  });

  it('«Più lento»: le capsule aspettano davanti a ogni scambio, e si vince tutti i livelli', () => {
    LEVELS.forEach((rules, level) => {
      for (let seed = 1; seed <= 20; seed++) {
        const game = createGame(level, seed, true);
        let waits = 0;
        for (let i = 0; i < 20_000 && !isOver(game); i++) {
          step(game, TICK);
          if (!waiting(game)) continue;
          waits++;
          const time = game.time;
          step(game, 5);
          expect(game.time).toBe(time);
          // La capsula ferma davanti decide lo scambio su cui sta.
          for (const capsule of game.capsules.filter((c) => c.held)) {
            const way = choose(game, capsule.column, capsule.row, capsule.goal);
            if (way !== null && way !== game.switches[capsule.column]![capsule.row])
              flip(game, capsule.column, capsule.row);
          }
          go(game);
        }
        expect(waits).toBeGreaterThan(rules.capsules);
        expect(isWon(game), `livello ${level + 1}, seme ${seed}`).toBe(true);
        expect(game.delivered + game.lost).toBe(rules.capsules);
      }
    });
  });

  it('la prima capsula del primo livello chiede di girare lo scambio che ha davanti', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const game = createGame(0, seed, true);
      for (let i = 0; i < 200 && !waiting(game); i++) step(game, TICK);
      const first = game.capsules[0]!;
      expect(nextFlip(game, first)).toEqual({ column: 0, row: first.row });
      flip(game, 0, first.row);
      expect(nextFlip(game, first)).toBeNull();
      // La leva è in movimento: lo stesso scambio non torna indietro per un doppio clic.
      expect(flip(game, 0, first.row)).toBe(false);
    }
  });

  it('chi non gira niente perde, e sa davanti a quale scambio', () => {
    const game = createGame(5, 7, false);
    while (!isOver(game)) step(game, TICK);
    expect(isWon(game)).toBe(false);
    expect(game.lost).toBe(game.rules.allowed + 1);
    const { column, row, lost } = worst(game);
    expect(lost).toBeGreaterThan(0);
    expect(game.broken[column]![row]).toBe(false);
    expect(flip(game, column, row)).toBe(false);
  });

  it('lo stesso seme dà la stessa partita, e il record conta le consegne di fila', () => {
    const a = play(2, 11, 0.9);
    const b = play(2, 11, 0.9);
    expect([a.delivered, a.lost, a.best]).toEqual([b.delivered, b.lost, b.best]);
    expect(a.best).toBeLessThanOrEqual(a.delivered);
    expect(a.best).toBeGreaterThan(0);
  });
});
