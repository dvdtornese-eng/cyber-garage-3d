import { describe, expect, it } from 'vitest';
import texts from '../../src/content/texts/it/minigame-table-football';
import {
  FIELD,
  GOALS_TO_WIN,
  OPPONENTS,
  STEP,
  TIME_LIMIT,
  advanceMatch,
  canKick,
  createMatch,
  rodInPlay,
  slideFor,
  type Input,
  type Match,
  type Opponent,
} from '../../src/minigames/table-football/logic';

const still: Input = { move: 0, slide: null, kick: false };
/** Un giocatore semplice: vede la palla di un quarto di secondo prima, ci porta l'omino e calcia. */
const LATE = Math.round(0.25 / STEP);

function play(opponent: Opponent, seed: number, calm = false, idle = false) {
  const match = createMatch(seed, calm);
  const past: Pick<Match, 'x' | 'z' | 'vx'>[] = [];
  let steps = 0;
  for (; match.winner === null && steps < 600 / STEP; steps++) {
    past.push({ x: match.x, z: match.z, vx: match.vx });
    if (past.length > LATE + 1) past.shift();
    const seen = past[0]!;
    const slide = slideFor(
      rodInPlay(0, seen.x, seen.vx),
      seen.z + 0.012 * Math.sin(steps / 90 + seed),
      match.teams[0].slide,
    );
    const input = idle
      ? still
      : { move: 0 as const, slide, kick: canKick(0, match.teams[0].slide, seen.x, seen.z) };
    advanceMatch(match, input, opponent, STEP);
    expect(Math.abs(match.x)).toBeLessThanOrEqual(FIELD.length / 2);
    expect(Math.abs(match.z)).toBeLessThanOrEqual(FIELD.width / 2);
  }
  return { match, seconds: steps * STEP };
}

const wins = (opponent: Opponent) => {
  let mine = 0;
  for (let seed = 0; seed < 100; seed++) if (play(opponent, seed).match.winner === 0) mine++;
  return mine;
};

describe('calcio balilla', () => {
  it(
    'cento partite per avversario: da Lina si vince quasi sempre, da Tullio di rado, e in mezzo si sale',
    { timeout: 120_000 },
    () => {
      const rate = OPPONENTS.map(wins);
      expect(rate[0]).toBeGreaterThanOrEqual(80);
      expect(rate.at(-1)).toBeLessThanOrEqual(32);
      expect(rate.at(-1)).toBeGreaterThanOrEqual(15);
      for (let i = 1; i < rate.length; i++) expect(rate[i], `livello ${i + 1}`).toBeLessThan(rate[i - 1]!);
    },
  );

  it('lo stesso seme dà la stessa partita, anche con fotogrammi diversi', () => {
    const smooth = createMatch(7);
    const rough = createMatch(7);
    for (let i = 0; i < 600; i++) advanceMatch(smooth, still, OPPONENTS[0]!, 1 / 60);
    for (let i = 0; i < 100; i++) advanceMatch(rough, still, OPPONENTS[0]!, 6 / 60);
    expect([rough.x, rough.z, rough.goals]).toEqual([smooth.x, smooth.z, smooth.goals]);
  });

  it('chi non tocca niente vince di rado, e la partita finisce comunque', { timeout: 60_000 }, () => {
    for (const opponent of OPPONENTS) {
      let mine = 0;
      for (let seed = 0; seed < 20; seed++) {
        const { match, seconds } = play(opponent, seed, false, true);
        expect(match.winner).not.toBeNull();
        expect(seconds).toBeLessThan(TIME_LIMIT * 4);
        if (match.winner === 0) mine++;
      }
      expect(mine, opponent.id).toBeLessThanOrEqual(4);
    }
  });

  it('si arriva a tre, o allo scadere vince chi è avanti', () => {
    for (let seed = 0; seed < 30; seed++) {
      const { match } = play(OPPONENTS[2]!, seed);
      const [mine, theirs] = match.goals;
      expect(Math.max(mine, theirs) === GOALS_TO_WIN || (match.time >= TIME_LIMIT && mine !== theirs)).toBe(
        true,
      );
    }
  });

  it('«Senza fretta»: palla più lenta, niente limite di tempo', () => {
    const quick = createMatch(1);
    const calm = createMatch(1, true);
    for (let i = 0; i < 120; i++) {
      advanceMatch(quick, still, OPPONENTS[0]!, 1 / 120);
      advanceMatch(calm, still, OPPONENTS[0]!, 1 / 120);
    }
    expect(Math.abs(calm.x)).toBeLessThan(Math.abs(quick.x));
    const { match } = play(OPPONENTS[2]!, 5, true);
    expect(Math.max(...match.goals)).toBe(GOALS_TO_WIN);
  });

  it('ogni avversario ha nome, frase per chi vince e per chi perde', () => {
    for (const { id } of OPPONENTS)
      for (const key of [`name.${id}`, `won.${id}`, `lost.${id}`])
        expect(texts).toHaveProperty([`mg.football.${key}`]);
  });

  it('a partita finita non si muove più niente', () => {
    const { match } = play(OPPONENTS[0]!, 2);
    const after = structuredClone(match);
    advanceMatch(match, { move: 1, slide: null, kick: true }, OPPONENTS[0]!, 1);
    expect({ ...match, rest: 0 }).toEqual({ ...after, rest: 0 });
  });
});
