import { describe, expect, it } from 'vitest';
import {
  apart,
  closeness,
  gameAt,
  ISLAND,
  LEVELS,
  project,
  rotate,
  shortest,
  step,
  TILT,
  WALK,
  WORLD,
  worldAt,
  type Rules,
} from '../../src/minigames/il-ponte-storto/logic';
import { seeded } from '../../src/minigames/shell/random';

/** Una persona: gira verso il punto giusto a scatti, sbagliando un poco ogni volta, e a volte insegue il pezzo finto. */
function play(rules: Rules, seed: number) {
  const random = seeded(seed * 31 + 7);
  const near = () => (random() + random() + random() - 1.5) / 1.5;
  const world = worldAt(rules, seed);
  const game = gameAt(world);
  const skill = 0.25 + random() * 0.25;
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      const event = step(game, world, rules, 1 / 30);
      if (event === 'joined' || event === 'late') return event;
    }
    return 'none';
  };
  while (game.bridge < world.bridges.length) {
    const fake = world.decoys.find(({ bridge }) => bridge === game.bridge);
    let goal = fake && random() < 0.5 ? fake.view : world.bridges[game.bridge]!.view;
    let event = wait(1.5 + random() * 2.5);
    while (event === 'none') {
      const turn = shortest(game.view.turn, goal.turn);
      const tilt = goal.tilt - game.view.tilt;
      const size = Math.hypot(turn, tilt);
      // Una mano gira circa settanta gradi al secondo, poi guarda.
      rotate(game, rules, turn + near() * (skill * size + 0.03), tilt + near() * (skill * size + 0.03));
      event = wait(0.5 + size / 1.2 + 0.35);
      if (game.traps && fake && goal === fake.view) goal = world.bridges[game.bridge]!.view;
    }
    if (event === 'late') return { won: false, game };
    game.view = { ...world.bridges[game.bridge]!.view };
    game.bridge++;
    game.time += WALK;
  }
  return { won: true, game };
}

describe('Il ponte storto', () => {
  it('da ogni punto di vista giusto i due capi si toccano, e davanti non c’è niente', () => {
    for (const rules of LEVELS)
      for (let seed = 1; seed <= 25; seed++) {
        const world = worldAt(rules, seed);
        expect(world.islands).toHaveLength(rules.bridges + 1);
        expect(world.decoys).toHaveLength(rules.decoys);
        for (const island of world.islands) expect(Math.hypot(...island)).toBeLessThan(WORLD);
        world.bridges.forEach(({ view, from, to }, i) => {
          const [a, b] = [project(from, view), project(to, view)];
          expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-9);
          // Nel mondo, invece, sono lontani davvero.
          expect(Math.hypot(...from.map((v, axis) => v - to[axis]!))).toBeGreaterThan(1);
          for (const [at, island] of world.islands.entries()) {
            if (at === i || at === i + 1) continue;
            const p = project(island, view);
            expect(Math.hypot(a[0] - p[0], a[1] - p[1])).toBeGreaterThan(ISLAND);
          }
        });
        expect(apart(world.start, world.bridges[0]!.view)).toBeGreaterThan(rules.tolerance * 2);
      }
  });

  it('chi gira verso il punto giusto vince: sempre all’inizio, quasi sempre alla fine', () => {
    const rates = LEVELS.map((rules) => {
      let won = 0;
      for (let seed = 1; seed <= 100; seed++) if (play(rules, seed).won) won++;
      return won / 100;
    });
    expect(rates.slice(0, 2)).toEqual([1, 1]);
    for (const value of rates) expect(value).toBeGreaterThan(0.8);
  });

  it('il pezzo con la ringhiera diversa non si aggancia, e lo si dice una volta', () => {
    const rules = LEVELS[3]!;
    const world = worldAt(rules, 4);
    const game = gameAt(world);
    const [decoy] = world.decoys;
    game.bridge = decoy!.bridge;
    game.view = { ...decoy!.view };
    const events = Array.from({ length: 90 }, () => step(game, world, rules, 1 / 30));
    expect(events.filter((event) => event === 'fooled')).toHaveLength(1);
    expect(events).not.toContain('joined');
  });

  it('avvicinandosi il segnale cresce; nei primi livelli non si inclina', () => {
    const rules = LEVELS[0]!;
    const world = worldAt(rules, 2);
    const game = gameAt(world);
    const before = closeness(game, world);
    rotate(game, rules, shortest(game.view.turn, world.bridges[0]!.view.turn) * 0.8, 1);
    expect(closeness(game, world)).toBeGreaterThan(before);
    expect(game.view.tilt).toBe(TILT.still);
  });
});
