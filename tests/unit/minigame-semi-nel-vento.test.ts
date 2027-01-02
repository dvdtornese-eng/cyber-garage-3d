import { describe, expect, it } from 'vitest';
import {
  AIR,
  CATCH,
  createGame,
  EDGE,
  fallTime,
  HALF,
  LEVELS,
  type Game,
  type Item,
} from '../../src/minigames/semi-nel-vento/logic';
import { seeded } from '../../src/minigames/shell/random';

const STEP = 1 / 30;
const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 3);

/** Chi gioca: che cosa fa del cesto, istante per istante. */
type Player = (game: Game, seed: number) => () => number;

/**
 * Una persona: vede con un quarto di secondo di ritardo, indovina dove arriverà da come si sta muovendo,
 * sbaglia un poco la mira, e se dove vuole andare sta per scendere una foglia aspetta di fianco.
 */
const person =
  (late = 0.25, slip = 0.08): Player =>
  (game, seed) => {
    const random = seeded(seed + 5);
    const errors = new Map<Item, number>();
    const guess = (item: Item) => {
      const now = game.time - late;
      const vx = (game.x(item, now) - game.x(item, now - 0.2)) / 0.2;
      let error = errors.get(item);
      if (error === undefined) errors.set(item, (error = (random() * 2 - 1) * slip));
      return game.x(item, now) + vx * (item.land - now) + error;
    };
    return () => {
      const seen = game.items.filter(
        (item) => (item.state === 'air' || item.state === 'wait') && game.time - late >= item.born,
      );
      const seeds = seen.filter((item) => item.kind !== 'leaf').sort((a, b) => a.land - b.land);
      let want = seeds.length ? guess(seeds[0]!) : game.basket;
      const until = seeds[0]?.land ?? Infinity;
      for (const leaf of seen.filter((item) => item.kind === 'leaf' && item.land <= until + 0.1)) {
        const at = guess(leaf);
        if (Math.abs(at - want) >= CATCH + 0.12) continue;
        const beside = at + (game.basket < at ? -1 : 1) * (CATCH + 0.15);
        want = Math.abs(beside) > HALF ? at - Math.sign(beside) * (CATCH + 0.15) : beside;
      }
      return want;
    };
  };

const still: Player = () => () => 0;

/** Corre sotto a tutto ciò che scende, foglie comprese. */
const greedy: Player = (game) => () => {
  const first = game.items.filter((item) => item.state === 'air').sort((a, b) => a.land - b.land)[0];
  return first ? game.x(first, first.land) : game.basket;
};

function play(level: number, seed: number, player: Player, calm = false, limit = 90): Game {
  const game = createGame(level, calm, seed);
  const move = player(game, seed);
  for (let t = 0; t < limit && !game.over; t += STEP) game.step(STEP, move());
  return game;
}
const wins = (level: number, player: Player, calm = false) =>
  SEEDS.filter((seed) => play(level, seed, player, calm).over === 'won').length / SEEDS.length;

describe('Semi nel vento: i livelli', () => {
  it('ogni livello aggiunge una cosa sola a quello prima', () => {
    const news = ['leaves', 'wind', 'turns', 'winged', 'pairs'] as const;
    LEVELS.forEach((rules, level) => expect(news.filter((key) => rules[key])).toEqual(news.slice(0, level)));
  });

  it('una persona li vince tutti, anche senza fretta', () => {
    LEVELS.forEach((_, level) => {
      expect(wins(level, person()), `livello ${level + 1}`).toBeGreaterThan(0.95);
      expect(wins(level, person(), true), `livello ${level + 1} calmo`).toBeGreaterThan(0.95);
    });
  });

  it('vince anche chi è più lento e meno preciso, quasi sempre', () => {
    LEVELS.forEach((_, level) =>
      expect(wins(level, person(0.4, 0.14)), `livello ${level + 1}`).toBeGreaterThan(0.8),
    );
  });

  it('il primo non si perde: i semi continuano a cadere finché bastano', () => {
    for (const seed of SEEDS.slice(0, 40)) expect(play(0, seed, still, false, 600).over).not.toBe('lost');
  });

  it('dal secondo, fermi si perde e prendere tutto anche', () => {
    for (let level = 1; level < LEVELS.length; level++) {
      expect(wins(level, still), `fermi, livello ${level + 1}`).toBeLessThan(0.03);
      expect(wins(level, greedy), `tutto, livello ${level + 1}`).toBeLessThan(0.12);
    }
  });

  it('una partita dura meno di mezzo minuto', () => {
    LEVELS.forEach((_, level) => {
      for (const seed of SEEDS.slice(0, 20)) expect(play(level, seed, person()).time).toBeLessThan(30);
    });
  });
});

describe('Semi nel vento: le regole', () => {
  it('stesso seme, stessa partita', () => {
    const a = createGame(5, false, 42).items;
    expect(createGame(5, false, 42).items).toEqual(a);
    expect(createGame(5, false, 43).items).not.toEqual(a);
  });

  it('tutto arriva dentro il tratto del cesto e resta in vista mentre cade', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const seed of SEEDS) {
        const game = createGame(level, false, seed);
        for (const item of game.items) {
          expect(Math.abs(game.x(item, item.land))).toBeLessThanOrEqual(HALF + 1e-6);
          expect(Math.abs(item.x0)).toBeLessThanOrEqual(EDGE + 1e-6);
          expect(item.born).toBeGreaterThanOrEqual(0);
          for (let t = item.born; t < item.land; t += 0.2)
            expect(Math.abs(game.x(item, t))).toBeLessThan(EDGE + 0.55);
        }
      }
  });

  it('di fianco a un seme la foglia lascia il posto per prendere solo il seme', () => {
    for (const seed of SEEDS) {
      const game = createGame(5, false, seed);
      const leaves = game.items.filter((item) => item.kind === 'leaf');
      for (const item of game.items.filter((one) => one.kind !== 'leaf'))
        for (const leaf of leaves.filter((one) => one.land === item.land))
          expect(Math.abs(game.x(leaf, leaf.land) - game.x(item, item.land))).toBeGreaterThan(CATCH);
    }
  });

  it('un seme conta uno, una foglia nel cesto ne butta fuori uno', () => {
    const game = createGame(1, false, 11);
    let before = 0;
    let leaves = 0;
    while (!game.over) {
      const first = game.items.find((item) => item.state === 'air');
      for (const { item, in: hit } of game.step(STEP, first ? game.x(first, first.land) : 0)) {
        if (!hit) continue;
        if (item.kind === 'leaf') leaves++;
        expect(game.count).toBe(item.kind === 'leaf' ? Math.max(0, before - 1) : before + 1);
        before = game.count;
      }
    }
    expect(leaves).toBeGreaterThan(0);
    expect(game.dirty).toBe(leaves);
  });

  it('i semi con le ali scendono piano e il vento li porta di più', () => {
    expect(fallTime('winged')).toBeGreaterThan(fallTime('seed'));
    expect(AIR.winged.drag).toBeGreaterThan(AIR.seed.drag);
  });

  it('il vento c’è dal terzo livello e dal quarto cambia verso', () => {
    const ways = (level: number) => {
      const game = createGame(level, false, 5);
      return new Set(Array.from({ length: 40 }, (_, t) => Math.sign(game.wind(t))));
    };
    expect([...ways(1)]).toEqual([0]);
    expect(ways(2).size).toBe(1);
    expect(ways(3)).toContain(1);
    expect(ways(3)).toContain(-1);
  });
});
