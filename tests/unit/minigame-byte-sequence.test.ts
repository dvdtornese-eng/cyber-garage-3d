import { describe, expect, it } from 'vitest';
import { CALM_BEAT, createRound, judge, LEVELS } from '../../src/minigames/byte-sequence/logic';

const LEVEL = LEVELS.map((level, i) => [i + 1, level] as const);

describe('La sequenza di BYTE', () => {
  it.each(LEVEL)('livello %i: si vince premendo ciò che chiede, con qualsiasi seme', (n, level) => {
    for (let seed = 0; seed < 300; seed++) {
      const round = createRound(n - 1, seed);
      const outcomes = round.expected.map((signal, i) => judge(round, i, signal));
      expect(outcomes.at(-1)).toBe('done');
      expect(outcomes.slice(0, -1).every((o) => o === 'next')).toBe(true);
      expect(round.shown).toHaveLength(level.steps);
      const signals = round.shown.map((light) => light.signal);
      expect(signals.some((s, i) => s === signals[i + 1] && s === signals[i + 2])).toBe(false);
      expect(round.expected).toHaveLength(level.steps + (level.double ? 1 : 0));
      expect(round.swap === null).toBe(!level.swap);
      if (round.swap) expect(round.swap[0]).not.toBe(round.swap[1]);
    }
  });

  it('lo stesso seme dà la stessa partita', () => {
    expect(createRound(5, 42)).toEqual(createRound(5, 42));
  });

  it('al contrario si risponde dall’ultimo, e la luce doppia vale due', () => {
    const round = createRound(5, 7);
    const pressed = round.shown.flatMap((l) => (l.double ? [l.signal, l.signal] : [l.signal]));
    expect(round.expected).toEqual(pressed.reverse());
    expect(judge(round, 0, (round.expected[0]! + 1) % 4)).toBe('wrong');
  });

  it('senza fretta le luci durano di più', () => {
    for (const level of LEVELS) expect(CALM_BEAT).toBeGreaterThan(level.beat);
  });
});

it('ogni minigioco con i dati ha il suo gioco, e viceversa, con tanti livelli quanti ne dichiara', async () => {
  const { content } = await import('../../src/content');
  const { LEVELS: cables } = await import('../../src/minigames/untangle/logic');
  const { LEVELS: landing } = await import('../../src/minigames/soft-landing/logic');
  const levels = { 'byte-sequence': LEVELS, untangle: cables, 'soft-landing': landing };
  for (const [id, list] of Object.entries(levels))
    expect(content.minigames.get(id)?.levels).toBe(list.length);
});
