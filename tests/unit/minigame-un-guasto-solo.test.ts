import { describe, expect, it } from 'vitest';
import * as logic from '../../src/minigames/un-guasto-solo/logic';

const { LEVELS } = logic;
const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 1);

/** I quadri possibili per chi vede solo che cosa va: nessuno sbircia `faults`, se non cambiando un pezzo. */
function consistent(puzzle: logic.Puzzle, state: logic.State, possible: number[][]): number[][] {
  const seen = logic.running(puzzle, state);
  return possible.filter((faults) => {
    const guess = logic.running({ ...puzzle, faults }, state);
    return guess.every((on, i) => i < logic.first(puzzle) || on === seen[i]);
  });
}

/** Un giocatore con limiti umani: accende l'interruttore che divide meglio i sospetti, poi cambia un pezzo. */
function play(level: number, seed: number) {
  const puzzle = logic.createPuzzle(level, seed);
  const state = logic.start(puzzle);
  const pieces = puzzle.inputs.length;
  let possible = consistent(puzzle, state, logic.combos(pieces, LEVELS[level]!.faults));
  let flips = 0;
  while (!logic.won(puzzle, state) && !logic.lost(puzzle, state)) {
    const switches = puzzle.off.filter((p) => logic.isOff(puzzle, state, p));
    if (possible.length > 1 && state.tries > 0 && switches.length) {
      const worst = (p: number) => {
        const up = { ...state, switched: [...state.switched, p] };
        const yes = possible.filter((faults) => logic.running({ ...puzzle, faults }, up)[p]).length;
        return Math.max(yes, possible.length - yes);
      };
      const best = switches.reduce((a, b) => (worst(b) < worst(a) ? b : a));
      if (worst(best) < possible.length) {
        expect(logic.flip(puzzle, state, best, false)).toBe(true);
        flips++;
        possible = consistent(puzzle, state, possible);
        continue;
      }
    }
    const piece = possible[0]!.find((p) => !state.replaced.includes(p))!;
    const outcome = logic.replace(puzzle, state, piece);
    possible =
      outcome === 'fixed'
        ? consistent(
            puzzle,
            state,
            possible.filter((f) => f.includes(piece)),
          )
        : consistent(
            puzzle,
            state,
            possible.filter((f) => !f.includes(piece)),
          );
  }
  return { puzzle, state, flips };
}

describe('un guasto solo: i numeri', () => {
  it('lo stesso seme dà la stessa partita', () => {
    expect(logic.createPuzzle(4, 12)).toEqual(logic.createPuzzle(4, 12));
    expect(logic.createPuzzle(4, 12)).not.toEqual(logic.createPuzzle(4, 13));
  });

  it('ogni partita ha una risposta sola, almeno due cose ferme e mai tutto spento', () => {
    LEVELS.forEach((spec, level) => {
      for (const seed of SEEDS) {
        const puzzle = logic.createPuzzle(level, seed);
        const head = logic.first(puzzle);
        const picture = (faults: number[]) => logic.works(puzzle, faults).slice(head).join();
        const same = logic
          .combos(puzzle.inputs.length, spec.faults)
          .filter((c) => picture(c) === picture(puzzle.faults));
        expect(same).toEqual([puzzle.faults]);
        const on = logic.works(puzzle, puzzle.faults).slice(head);
        expect(on.filter((v) => !v).length).toBeGreaterThanOrEqual(2);
        expect(on).toContain(true);
        expect(puzzle.off).toHaveLength(spec.off);
        expect(puzzle.inputs.slice(head).filter((from) => from.length > 1)).toHaveLength(
          spec.both + spec.either,
        );
      }
    });
  });

  it('un giocatore con prove e ricambi contati vince tutti i sei livelli', () => {
    LEVELS.forEach((spec, level) => {
      let clean = 0;
      for (const seed of SEEDS) {
        const { puzzle, state, flips } = play(level, seed);
        expect(logic.won(puzzle, state), `livello ${level + 1}, seme ${seed}`).toBe(true);
        expect(flips).toBeLessThanOrEqual(spec.tries);
        if (!state.wasted) clean++;
      }
      expect(clean / SEEDS.length, `livello ${level + 1} senza sprechi`).toBeGreaterThan(0.9);
    });
  });
});

describe('un guasto solo: le mosse', () => {
  const wrongBox = (puzzle: logic.Puzzle) =>
    Array.from({ length: puzzle.boxes }, (_, i) => i + 1).find((p) => !puzzle.faults.includes(p))!;

  it('un pezzo buono è sprecato, e al secondo sprecato si perde', () => {
    const puzzle = logic.createPuzzle(1, 5);
    const state = logic.start(puzzle);
    const box = wrongBox(puzzle);
    expect(logic.why(puzzle, state, box)).toMatchObject({ why: 'box-ran' });
    expect(logic.replace(puzzle, state, box)).toBe('wasted');
    expect(logic.replace(puzzle, state, box)).toBe('already');
    expect(state).toMatchObject({ wasted: 1, spares: 1 });
    expect(logic.lost(puzzle, state)).toBe(false);
    expect(logic.replace(puzzle, state, 0)).toBe('wasted');
    expect(logic.lost(puzzle, state)).toBe(true);
  });

  it('al primo livello i ricambi non finiscono', () => {
    const puzzle = logic.createPuzzle(0, 3);
    const state = logic.start(puzzle);
    logic.replace(puzzle, state, wrongBox(puzzle));
    logic.replace(puzzle, state, 0);
    expect(logic.lost(puzzle, state)).toBe(false);
    expect(logic.replace(puzzle, state, puzzle.faults[0]!)).toBe('fixed');
    expect(logic.won(puzzle, state)).toBe(true);
  });

  it('le prove sono contate, «Senza fretta» no', () => {
    const puzzle = logic.createPuzzle(2, 9);
    const state = logic.start(puzzle);
    for (const piece of puzzle.off.slice(0, 3)) expect(logic.flip(puzzle, state, piece, false)).toBe(true);
    expect(logic.flip(puzzle, state, puzzle.off[3]!, false)).toBe(false);
    expect(logic.flip(puzzle, state, puzzle.off[3]!, true)).toBe(true);
    expect(state.tries).toBe(0);
  });
});
