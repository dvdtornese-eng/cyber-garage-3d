import { describe, expect, it } from 'vitest';
import { LOOPS } from '../../src/audio/loops';
import {
  BEAT,
  INTRO,
  LEVELS,
  over,
  pass,
  songAt,
  strike,
  won,
  worst,
  type Hand,
  type Song,
  type Way,
} from '../../src/minigames/a-tempo/logic';
import { seeded } from '../../src/minigames/shell/random';

const WAYS: readonly Way[] = ['up', 'down', 'left', 'right'];

/** Una persona: quanto è precisa, di quanto anticipa o ritarda, quanto spesso scambia mano o verso. */
function play(song: Song, random: () => number, skill = 1, hurry = 1): void {
  const bell = () => (random() + random() + random() - 1.5) * 1.15;
  const spread = (0.05 + random() * 0.07) * skill;
  const shift = -0.04 + random() * 0.09;
  const wrongHand = (0.01 + random() * 0.04) * hurry * skill;
  const wrongWay = (0.015 + random() * 0.035) * hurry * skill;
  const swung: [number, number] = [-9, -9];
  const strokes = song.blocks
    .map((block) => ({
      time: block.at + shift + bell() * spread * hurry,
      hand: (random() < wrongHand ? 1 - block.hand : block.hand) as Hand,
      way: random() < wrongWay ? WAYS[Math.floor(random() * 4)]! : block.way,
    }))
    .sort((a, b) => a.time - b.time);
  for (const { time, hand, way } of strokes) {
    pass(song, time, swung);
    swung[hand] = time;
    strike(song, hand, way, time);
  }
  pass(song, 999, swung);
}

const rate = (level: number, skill = 1) => {
  let wins = 0;
  for (let i = 0; i < 300; i++) {
    const random = seeded(level * 1000 + i);
    const song = songAt(LEVELS[level]!, random);
    play(song, random, skill, LEVELS[level]!.every === 1 ? 1.6 : 1);
    wins += Number(won(song));
  }
  return wins / 300;
};

describe('A tempo', () => {
  it('i blocchi cadono sui battiti del tema del Garage, in ordine', () => {
    expect(BEAT * 4).toBeCloseTo(LOOPS['music-garage']!.bar!, 5);
    for (const rules of LEVELS) {
      const { blocks } = songAt(rules, seeded(3));
      expect(blocks[0]!.at).toBeCloseTo(INTRO * BEAT);
      blocks.forEach(({ at }, i) => {
        expect(at / BEAT).toBeCloseTo(Math.round(at / BEAT), 5);
        expect(at).toBeGreaterThanOrEqual(blocks[i - 1]?.at ?? 0);
      });
    }
  });

  it('conta il momento, la mano e il verso', () => {
    const at = INTRO * BEAT;
    const one = (way: Way | null): Song => ({
      ...songAt(LEVELS[3]!, seeded(1)),
      blocks: [{ at, hand: 1, way, state: 'coming', when: 0 }],
    });
    expect(strike(one('up'), 1, 'up', at + 0.02).result).toBe('perfect');
    expect(strike(one('up'), 1, 'up', at - 0.2).result).toBe('good');
    expect(strike(one('up'), 1, 'up', at - 0.35).result).toBe('early');
    expect(strike(one('up'), 1, 'left', at).result).toBe('way');
    expect(strike(one('up'), 0, 'up', at).result).toBe('air');
    expect(strike(one('up'), 1, 'up', at - 1).result).toBe('air');
    expect(strike(one(null), 1, null, at).result).toBe('perfect');
    const song = one('up');
    strike(song, 0, 'up', at);
    expect(pass(song, at + 1, [at, -9])).toBe('hand');
    expect(worst(song)).toBe('hand');
    expect(over(song)).toBe(true);
  });

  it('chi batte i tasti a caso senza ascoltare non vince, tranne al primo livello', () => {
    for (const [level, rules] of LEVELS.entries()) {
      const random = seeded(level);
      const song = songAt(rules, random);
      const swung: [number, number] = [-9, -9];
      for (let time = 0; time < 60; time += 0.13) {
        pass(song, time, swung);
        const hand = (random() < 0.5 ? 0 : 1) as Hand;
        swung[hand] = time;
        strike(song, hand, WAYS[Math.floor(random() * 4)]!, time);
      }
      pass(song, 999, swung);
      expect(won(song)).toBe(level === 0);
    }
  });

  it('una persona vince: sempre all’inizio, di solito alla fine; «senza fretta» è più facile', () => {
    const rates = LEVELS.map((_, level) => rate(level));
    expect(rates[0]).toBe(1);
    for (const value of rates.slice(1, 5)) expect(value).toBeGreaterThan(0.9);
    expect(rates[5]).toBeGreaterThan(0.6);
    const calm = songAt(LEVELS[5]!, seeded(2), true);
    expect(calm.blocks.length).toBeLessThan(songAt(LEVELS[5]!, seeded(2)).blocks.length);
    expect(calm.window).toBeGreaterThan(LEVELS[5]!.window);
  });
});
