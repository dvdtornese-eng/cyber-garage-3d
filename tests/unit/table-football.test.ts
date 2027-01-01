import { describe, expect, it } from 'vitest';
import {
  GOALS_TO_WIN,
  HALF_HEIGHT,
  HALF_WIDTH,
  LEVELS,
  ROD_REACH,
  ROD_X,
  advanceMatch,
  arrivalY,
  createMatch,
  rodFor,
  type Input,
  type Match,
} from '../../src/minigames/table-football/rules';

const FRAME = 1 / 60;
const still: Input = { move: 0, aim: null };

/**
 * Chi gioca coi tasti: guarda la palla di un quarto di secondo fa, immagina dove arriva e porta lì l'omino più
 * vicino, sbagliando al più di `slip`.
 */
const player =
  (slip: number) =>
  (match: Match, seen: Ball): Input => {
    const wobble = slip * Math.sin(match.serves * 5.1 + match.touches * 2.9);
    const gap = rodFor(arrivalY(seen, -ROD_X) + wobble) - match.mine;
    return { move: Math.abs(gap) < 0.015 ? 0 : gap > 0 ? 1 : -1, aim: null };
  };
const good = player(0.08);
const beginner = player(0.14);

type Ball = Pick<Match, 'x' | 'y' | 'vx' | 'vy'>;

function play(level: number, input: (match: Match, seen: Ball) => Input, calm = false) {
  const match = createMatch(level);
  const past: Ball[] = [];
  let frames = 0;
  for (; !match.winner && frames < 60 * 600; frames++) {
    past.push({ x: match.x, y: match.y, vx: match.vx, vy: match.vy });
    advanceMatch(match, input(match, past[Math.max(0, past.length - 16)]!), FRAME, calm);
    expect(Math.abs(match.x)).toBeLessThanOrEqual(HALF_WIDTH);
    expect(Math.abs(match.y)).toBeLessThanOrEqual(HALF_HEIGHT);
    expect(Math.abs(match.mine)).toBeLessThanOrEqual(ROD_REACH + 1e-9);
    expect(Math.abs(match.theirs)).toBeLessThanOrEqual(ROD_REACH + 1e-9);
  }
  return { match, seconds: frames * FRAME };
}

describe('calcio balilla', () => {
  it('chi non muove la stecca perde, a ogni livello dal secondo in su', () => {
    for (let level = 1; level < LEVELS.length; level++)
      expect(play(level, () => still).match.winner, `livello ${level + 1}`).toBe('theirs');
  });

  it('chi sta attento vince, e ogni partita dura circa un minuto', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const { match, seconds } = play(level, good);
      expect(match.winner, `livello ${level + 1}`).toBe('mine');
      expect(match.goals.mine).toBe(GOALS_TO_WIN);
      expect(seconds, `livello ${level + 1}`).toBeLessThan(180);
    }
  });

  it('un principiante passa il primo livello e trova duro l’ultimo', () => {
    expect(play(0, beginner).match.winner).toBe('mine');
    expect(play(LEVELS.length - 1, beginner).match.winner).toBe('theirs');
  });

  it('senza fretta la palla va più piano, la stecca no', () => {
    const quick = createMatch(2);
    const calm = createMatch(2);
    for (let i = 0; i < 90; i++) {
      advanceMatch(quick, { move: 1, aim: null }, FRAME);
      advanceMatch(calm, { move: 1, aim: null }, FRAME, true);
    }
    expect(Math.abs(calm.x)).toBeLessThan(Math.abs(quick.x));
    expect(calm.mine).toBeCloseTo(quick.mine);
  });

  it('dà lo stesso risultato con fotogrammi grandi o piccoli', () => {
    const smooth = createMatch(0);
    const rough = createMatch(0);
    for (let i = 0; i < 120; i++) advanceMatch(smooth, still, FRAME);
    for (let i = 0; i < 20; i++) advanceMatch(rough, still, 6 * FRAME);
    expect(rough.goals).toEqual(smooth.goals);
  });

  it('a partita finita non si muove più niente', () => {
    const { match } = play(1, () => still);
    const after = structuredClone(match);
    expect(advanceMatch(match, { move: 1, aim: null }, 1)).toBe('none');
    expect(match).toEqual(after);
  });
});
