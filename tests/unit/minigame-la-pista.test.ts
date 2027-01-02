import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  best,
  drive,
  find,
  laps,
  lineUp,
  over,
  trace,
  won,
} from '../../src/minigames/la-pista/logic';
import { seeded } from '../../src/minigames/shell/random';

/** Chi gioca tiene premuto finché va più piano di quanto serve poco più avanti; sbaglia, e sbaglia diverso ogni volta. */
function play(index: number, seed: number, care: number, noise: number, late: number) {
  const luck = seeded(seed);
  const race = lineUp(LEVELS[index]!);
  const pace = best(race.me.lane);
  let [error, next] = [1, 0];
  for (let frame = 0; frame < 60 * 120 && !over(race); frame++) {
    if (frame >= next) {
      error = 1 + (luck() - 0.5) * 2 * noise;
      next = frame + 40 + luck() * 60;
    }
    const [i] = find(race.me.lane, race.me.run + race.me.speed * late);
    drive(race, race.me.speed < pace[i]! * care * error, 1 / 60);
  }
  return { won: over(race) && won(race), falls: race.falls, time: race.time };
}
const wins = (index: number, care: number, noise: number, late: number) =>
  Array.from({ length: 10 }, (_, i) => play(index, i + 1, care, noise, late)).filter((game) => game.won)
    .length;

describe('La pista elettrica', () => {
  it('ogni pista si chiude e non passa mai su se stessa, se non con il ponte', () => {
    LEVELS.forEach((level, index) => {
      const lane = trace(level, 0);
      const n = lane.spots.length;
      for (let a = 0; a < n; a += 4)
        for (let b = a + 4; b < n; b += 4) {
          const apart = lane.way[b]! - lane.way[a]!;
          if (Math.min(apart, lane.long - apart) < 6) continue;
          const [p, q] = [lane.spots[a]!, lane.spots[b]!];
          if (Math.abs(p.high - q.high) > 1.05) continue;
          expect(Math.hypot(p.x - q.x, p.z - q.z), `pista ${index + 1}`).toBeGreaterThan(3.4);
        }
    });
  });

  it('chi sta attento vince sempre, chi è distratto quasi sempre una volta su due', () => {
    LEVELS.forEach((_, index) => {
      expect(wins(index, 0.9, 0.12, 0.08), `attento, livello ${index + 1}`).toBe(10);
      expect(wins(index, 0.85, 0.4, 0.2), `distratto, livello ${index + 1}`).toBeGreaterThanOrEqual(4);
    });
  });

  it('chi tiene sempre premuto finisce solo la prima pista', () => {
    LEVELS.forEach((level, index) => {
      const game = play(index, 1, 99, 0, 0);
      expect(game.won, `livello ${index + 1}`).toBe(!level.rival);
      expect(game.falls).toBeGreaterThan(3);
    });
  });

  it('chi esce torna in pista da fermo nello stesso punto', () => {
    const race = lineUp(LEVELS[0]!);
    while (!race.falls) drive(race, true, 1 / 60);
    const where = laps(race.me);
    while (race.me.out) drive(race, true, 1 / 60);
    expect(race.me.speed).toBe(0);
    expect(laps(race.me)).toBe(where);
  });
});
