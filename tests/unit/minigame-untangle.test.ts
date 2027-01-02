import { describe, expect, it } from 'vitest';
import {
  createPuzzle,
  oneMove,
  crossingsOf,
  LEVELS,
  move,
  neighbour,
  suggest,
  total,
} from '../../src/minigames/untangle/logic';

const LEVEL = LEVELS.map((level, i) => [i + 1, level] as const);

describe('Sbroglia i cavi', () => {
  it.each(LEVEL)('livello %i: si genera sempre, parte intrecciato e si vince', (n, level) => {
    for (let seed = 0; seed < 100; seed++) {
      const { sockets, cables, solution, start } = createPuzzle(n - 1, seed);
      expect(sockets).toHaveLength(level.sockets);
      expect(cables).toHaveLength(level.cables);
      expect(new Set(cables.flat()).size).toBe(level.plugs);
      expect(total(crossingsOf(sockets, start, cables))).toBeGreaterThanOrEqual(level.crossings);
      expect(total(crossingsOf(sockets, solution, cables))).toBe(0);
      // La partita registrata: ogni spinotto va al suo posto, scambiando se serve.
      let at = start;
      solution.forEach((socket, plug) => (at = move(at, plug, socket)));
      expect(at).toEqual(solution);
    }
  });

  it('al primo livello, seguendo il consiglio, si vince in poche mosse', () => {
    for (let seed = 0; seed < 300; seed++) {
      const puzzle = createPuzzle(0, seed);
      let at = puzzle.start;
      for (let moves = 0; moves < 8; moves++) {
        const tip = suggest(puzzle, at);
        if (!tip) break;
        expect(at).not.toContain(tip.socket);
        at = move(at, tip.plug, tip.socket);
      }
      expect(total(crossingsOf(puzzle.sockets, at, puzzle.cables)), `seme ${seed}`).toBe(0);
    }
  });

  it('al primo livello una mossa sola non basta mai', () => {
    for (let seed = 0; seed < 300; seed++) expect(oneMove(createPuzzle(0, seed)), `seme ${seed}`).toBe(false);
  });

  it('lo stesso seme dà la stessa partita', () => {
    expect(createPuzzle(3, 9)).toEqual(createPuzzle(3, 9));
  });

  it('una presa occupata scambia gli spinotti', () => {
    expect(move([0, 1, 2], 0, 2)).toEqual([2, 1, 0]);
    expect(move([0, 1, 2], 0, 5)).toEqual([5, 1, 2]);
  });

  it('con le frecce si arriva a ogni presa', () => {
    const { sockets } = createPuzzle(5, 3);
    const seen = new Set([0]);
    for (const from of seen)
      for (const [x, y] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        seen.add(neighbour(sockets, from, x, y));
    expect(seen.size).toBe(sockets.length);
  });
});
