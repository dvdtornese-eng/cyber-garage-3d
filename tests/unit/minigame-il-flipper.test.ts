import { describe, expect, it } from 'vitest';
import {
  BALL,
  LEVELS,
  LONG,
  PIVOTS,
  WIDE,
  done,
  lit,
  lost,
  run,
  setUp,
  type Ball,
  type Hit,
} from '../../src/minigames/il-flipper/logic';
import { seeded } from '../../src/minigames/shell/random';

/** Chi gioca vede la pallina con un ritardo e ogni tanto sbaglia il momento. */
function play(index: number, seed: number, late: number, miss: number) {
  const luck = seeded(seed);
  const table = setUp(LEVELS[index]!, seeded(seed + 999));
  const news: Hit[] = [];
  const hold = [0, 0];
  const skip = [0, 0];
  const past: Ball[][] = [];
  let outside = 0;
  for (let frame = 0; frame < 60 * 200; frame++) {
    past.push(table.balls.map((ball) => ({ ...ball })));
    const seen = past[Math.max(0, past.length - 1 - Math.round(late * 60))]!;
    PIVOTS.forEach((pivot, side) => {
      hold[side]! -= 1 / 60;
      skip[side]! -= 1 / 60;
      if (hold[side]! > 0 || skip[side]! > 0) return;
      const ready = seen.some(({ x, y, vx, vy }) => {
        const k = late * 0.7;
        const along = (x + vx * k - pivot.x) * (side ? -1 : 1);
        const high = y + vy * k - 4 * k * k;
        return along > 0.7 && along < 2.5 && high < pivot.y + 0.75 - along * 0.3 && high > 0.2 && vy < 2;
      });
      if (!ready) return;
      if (luck() < miss) skip[side] = 0.35;
      else hold[side] = 0.16;
    });
    run(table, [hold[0]! > 0, hold[1]! > 0], 1 / 60, news);
    for (const { x, y } of table.balls) if (x < BALL / 2 || x > WIDE - BALL / 2 || y > LONG) outside++;
    if (done(table) || lost(table)) break;
  }
  return { won: done(table), outside, seconds: table.time };
}
const many = (index: number, late: number, miss: number, games = 12) =>
  Array.from({ length: games }, (_, i) => play(index, i * 7 + 1, late, miss));

describe('Il flipper', () => {
  it('al primo livello l’elastico salva sempre la pallina, anche senza toccare niente', () => {
    const table = setUp(LEVELS[0]!, seeded(3));
    for (let frame = 0; frame < 60 * 40; frame++) run(table, [false, false], 1 / 60, []);
    expect(lost(table)).toBe(false);
    expect(table.balls).toHaveLength(1);
  });

  it('senza toccare le palette, dal secondo livello le palline finiscono', () => {
    for (let index = 1; index < LEVELS.length; index++) {
      const games = many(index, 0, 1);
      expect(games.filter(({ won }) => won).length, `livello ${index + 1}`).toBeLessThan(6);
    }
  });

  it('chi è attento vince quasi sempre, e la pallina non esce mai dalle sponde', () => {
    LEVELS.forEach((_, index) => {
      const games = many(index, 0.06, 0.08);
      expect(games.filter(({ won }) => won).length, `livello ${index + 1}`).toBeGreaterThanOrEqual(10);
      expect(games.every(({ outside }) => !outside)).toBe(true);
    });
  });

  it('chi è distratto vince comunque una partita su tre', () => {
    LEVELS.forEach((_, index) => {
      const games = many(index, 0.18, 0.45);
      expect(games.filter(({ won }) => won).length, `livello ${index + 1}`).toBeGreaterThanOrEqual(4);
    });
  });

  it('il carrellino si accende solo al terzo colpo', () => {
    const table = setUp(LEVELS[3]!, seeded(1));
    const cart = LEVELS[3]!.bulbs.findIndex(({ need }) => need === 3);
    table.hits[cart] = 2;
    expect(lit(table)).toBe(0);
    table.hits[cart] = 3;
    expect(lit(table)).toBe(1);
  });
});
