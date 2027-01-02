import { describe, expect, it } from 'vitest';
import {
  choices,
  go,
  LEVELS,
  nextMove,
  puzzle,
  restart,
  solvableFrom,
  startLine,
  undo,
} from '../../src/minigames/una-linea-sola/logic';

describe('Una linea sola', () => {
  it('seguendo il suggerimento della prova si fanno tutte le strade', () => {
    LEVELS.forEach((_, level) => {
      for (let seed = 1; seed <= 10; seed++) {
        const map = puzzle(level, seed);
        const state = startLine(map);
        while (!state.used.every(Boolean)) expect(go(map, state, nextMove(map, state))).not.toBeNull();
        expect(state.stuck).toBe(0);
      }
    });
  });

  it('ogni percorso ha gli incroci e le strade del livello, due incroci dispari e una soluzione', () => {
    LEVELS.forEach((rules, level) => {
      for (let seed = 1; seed <= 40; seed++) {
        const map = puzzle(level, seed);
        expect(map.junctions).toHaveLength(rules.junctions);
        expect(map.roads).toHaveLength(rules.roads);
        expect(map.roads.filter((r) => r.oneWay)).toHaveLength(rules.oneWays);
        const degree = map.junctions.map((_, i) => map.roads.filter((r) => r.a === i || r.b === i).length);
        const odd = degree.flatMap((d, i) => (d % 2 ? [i] : []));
        expect(odd.sort()).toEqual([...map.odd].sort());
        for (const end of map.odd) expect(solvableFrom(map, end)).toBe(true);
      }
    });
  });

  it('lo stesso seme dà lo stesso percorso', () => {
    expect(puzzle(3, 9)).toEqual(puzzle(3, 9));
  });

  it('una strada non si rifà, e si può tornare indietro', () => {
    const map = puzzle(0, 5);
    const state = startLine(map);
    expect(go(map, state, map.odd[0])).toBe('start');
    const next = choices(map, state)[0]!;
    expect(go(map, state, next)).toBe('road');
    expect(state.used.filter(Boolean)).toHaveLength(1);
    expect(choices(map, state)).not.toContain(map.odd[0]);
    expect(undo(map, state)).toBe(true);
    expect(state.used.filter(Boolean)).toHaveLength(0);
    expect(state.clean).toBe(false);
    restart(state);
    expect(state.path).toHaveLength(0);
  });
});
