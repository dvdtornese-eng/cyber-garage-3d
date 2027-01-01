import { describe, expect, it } from 'vitest';
import texts from '../../src/content/texts/it/minigames';
import cables from '../../src/content/minigames/sbroglia-cavi';
import landing from '../../src/content/minigames/atterra-punto';
import sequence from '../../src/content/minigames/sequenza-byte';
import { score, step, takeoff, type Flight, type Level } from '../../src/minigames/games/atterra-punto/logic';
import { createTangle, seeded, tangled } from '../../src/minigames/games/sbroglia-cavi/logic';
import { createSequence, judge } from '../../src/minigames/games/sequenza-byte/logic';
import { afterPlay, newProgress, nextLevel } from '../../src/minigames/progress';

describe('minigiochi: ciò che vale per tutti', () => {
  it('sei livelli l’uno, con titolo e regola scritti', () => {
    for (const game of [sequence, cables, landing]) {
      expect(game.levels).toHaveLength(6);
      expect(texts).toHaveProperty([game.titleKey]);
      expect(texts).toHaveProperty([game.ruleKey]);
    }
  });

  it('un livello si sblocca solo vincendo; il record migliora e non peggiora', () => {
    let progress = newProgress();
    progress = afterPlay(progress, 0, { won: false, score: 9 }, 'high');
    expect(progress).toEqual({ level: 0, best: null, times: 1 });
    progress = afterPlay(progress, 0, { won: true, score: 60 }, 'high');
    progress = afterPlay(progress, 0, { won: true, score: 40 }, 'high');
    expect(progress).toEqual({ level: 1, best: 60, times: 3 });
    expect(afterPlay(progress, 1, { won: true, score: 40 }, 'low').best).toBe(40);
    expect(nextLevel(progress, 6)).toBe(1);
    expect(nextLevel({ level: 6, best: null, times: 9 }, 6)).toBe(5);
  });
});

describe('La sequenza di BYTE', () => {
  it('ha la lunghezza chiesta, solo tasti che esistono e mai tre uguali di fila', () => {
    for (let seed = 0; seed < 200; seed++) {
      const result = createSequence(8, 4, seeded(seed));
      expect(result).toHaveLength(8);
      expect(result.every((pad) => pad >= 0 && pad < 4)).toBe(true);
      expect(result.some((pad, i) => pad === result[i + 1] && pad === result[i + 2])).toBe(false);
    }
  });

  it('giudica tasto per tasto', () => {
    expect(judge([2, 0], 0, 2)).toBe('next');
    expect(judge([2, 0], 1, 0)).toBe('done');
    expect(judge([2, 0], 1, 3)).toBe('wrong');
  });
});

describe('Sbroglia i cavi', () => {
  it.each(cables.levels.map((level, i) => [i + 1, level]))(
    'livello %i: parte intrecciato e si può sbrogliare',
    (_, data) => {
      const level = data as { nodes: number; cables: number; seed: number };
      const { edges, start, solution } = createTangle(level.nodes, level.cables, level.seed);
      expect(edges).toHaveLength(level.cables);
      expect(new Set(edges.flat()).size).toBe(level.nodes);
      expect(tangled(start, edges).size).toBeGreaterThanOrEqual(2);
      expect(tangled(solution, edges).size).toBe(0);
    },
  );

  it('conta anche un cavo che passa sopra un nodo non suo', () => {
    const points = [
      { x: 0.2, y: 0.5 },
      { x: 1.2, y: 0.5 },
      { x: 0.7, y: 0.52 },
    ];
    expect(tangled(points, [[0, 1]]).size).toBe(1);
  });
});

/** Un pilota con un tasto solo: resta basso e, quando la piazzola sta per arrivargli sotto, si posa. */
function autopilot(level: Level, relaxed: boolean): { result: string; flight: Flight } {
  const flight = takeoff(level);
  const dt = 1 / 60;
  let landingNow = false;
  for (let frame = 0; frame < 60 * 240; frame++) {
    // Dove saranno drone e piazzola se si comincia a scendere adesso.
    if (!landingNow && flight.y < 2.4 && Math.abs(flight.vy) < 1) {
      const probe = { ...flight };
      let outcome = 'flying';
      for (let i = 0; i < 600 && outcome === 'flying'; i++)
        outcome = step(probe, level, probe.vy < -level.safe * 0.6, dt, relaxed);
      if (outcome === 'good' && Math.abs(probe.x - probe.padX) < level.pad * 0.7) landingNow = true;
    }
    const thrust = landingNow ? flight.vy < -level.safe * 0.6 : flight.vy < (2 - flight.y) * 2;
    const outcome = step(flight, level, thrust, dt, relaxed);
    if (outcome !== 'flying') return { result: outcome, flight };
  }
  return { result: 'flying', flight };
}

describe('Atterra sul punto', () => {
  it.each(landing.levels.map((level, i) => [i + 1, level]))(
    'livello %i: si atterra con un tasto solo, anche senza fretta',
    (_, data) => {
      const level = data as unknown as Level;
      for (const relaxed of [false, true]) {
        const { result, flight } = autopilot(level, relaxed);
        expect(result).toBe('good');
        expect(score(flight, level)).toBeGreaterThanOrEqual(50);
      }
    },
  );

  it('senza spinta si cade forte', () => {
    const level = landing.levels[0] as unknown as Level;
    const flight = takeoff(level);
    let outcome = 'flying';
    for (let i = 0; i < 600 && outcome === 'flying'; i++) outcome = step(flight, level, false, 1 / 60);
    expect(outcome).toBe('hard');
  });
});
