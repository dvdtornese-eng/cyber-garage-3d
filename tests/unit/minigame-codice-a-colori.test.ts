import { describe, expect, it } from 'vitest';
import {
  COLORS,
  EDGE,
  GAP,
  LEVELS,
  MANY,
  bandsOf,
  nextPart,
  nextWanted,
  same,
  spell,
  startFeed,
  worth,
  type Part,
} from '../../src/minigames/codice-a-colori/logic';
import { seeded } from '../../src/minigames/shell/random';

describe('Codice a colori', () => {
  it('le fasce dicono il numero: due cifre, poi quanti zeri', () => {
    const part = { digits: 47, zeros: 2 };
    expect(worth(part)).toBe(4700);
    expect(bandsOf(part, LEVELS[2]!)).toEqual([4, 7, 2]);
    expect(bandsOf({ digits: 47, zeros: 0 }, LEVELS[0]!)).toEqual([4, 7]);
    expect([spell(47), spell(4700), spell(470000)]).toEqual(['47', '4 700', '470 000']);
    expect(new Set(COLORS).size).toBe(10);
  });

  it('quello chiesto passa almeno ogni quattro, e gli altri sono davvero altri', () => {
    for (const level of LEVELS)
      for (let seed = 1; seed < 80; seed++) {
        const feed = startFeed(level, seeded(seed));
        const parts = Array.from({ length: 40 }, () => nextPart(feed));
        for (let i = 0; i + 4 <= parts.length; i++)
          expect(parts.slice(i, i + 4).some((part) => same(part, feed.wanted))).toBe(true);
        for (const part of parts) {
          expect(part.digits).toBeGreaterThanOrEqual(10);
          expect(part.digits).toBeLessThan(100);
          expect(part.zeros).toBeGreaterThanOrEqual(level.zeros ? 0 : 0);
          expect(part.zeros).toBeLessThanOrEqual(level.zeros);
        }
      }
  });

  it('chi legge una fascia al secondo finisce ogni livello in meno di due minuti', () => {
    for (const level of LEVELS)
      for (let seed = 1; seed < 40; seed++) {
        const feed = startFeed(level, seeded(seed));
        const belt: { x: number; part: Part | null }[] = Array.from({ length: MANY }, (_, i) => ({
          x: EDGE - i * GAP,
          part: nextPart(feed),
        }));
        let [clock, got, busy] = [0, 0, 2];
        for (; got < level.goal && clock < 120; clock += 0.1) {
          for (const slot of belt) {
            slot.x += level.speed * 0.1;
            if (slot.x <= EDGE) continue;
            slot.x -= MANY * GAP;
            slot.part = nextPart(feed);
          }
          busy -= 0.1;
          if (busy > 0) continue;
          // Guarda solo quelli ben dentro lo schermo, e legge tre fasce prima di toccare.
          const hit = belt.find(({ x, part }) => part && Math.abs(x) < 0.95 && same(part, feed.wanted));
          if (!hit) continue;
          hit.part = null;
          got += 1;
          busy = 4;
          nextWanted(
            feed,
            belt.flatMap(({ x, part }) => (part && Math.abs(x) < 0.9 ? [part] : [])),
          );
        }
        expect(got).toBe(level.goal);
      }
  });
});
