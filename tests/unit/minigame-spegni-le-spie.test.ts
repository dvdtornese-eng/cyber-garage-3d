import { describe, expect, it } from 'vitest';
import {
  count,
  createGame,
  HELP_AFTER,
  helpAt,
  LEVELS,
  nearest,
  press,
  solve,
  touched,
} from '../../src/minigames/spegni-le-spie/logic';

describe('Spegni le spie', () => {
  it('col dito vale il tasto più vicino, fino a poco più di mezzo passo', () => {
    const centres = [
      [100, 100],
      [150, 100],
      [100, 150],
    ] as const;
    expect(nearest(centres, 124, 100)).toBe(0);
    expect(nearest(centres, 127, 100)).toBe(1);
    expect(nearest(centres, 100, 178)).toBe(2);
    expect(nearest(centres, 100, 200)).toBe(-1);
  });

  it('ogni livello parte da una figura che si spegne con le mosse scritte, non meno', () => {
    LEVELS.forEach((board, level) => {
      for (let seed = 1; seed <= 60; seed++) {
        const game = createGame(level, seed);
        expect(count(solve(board, game.lit))).toBe(board.moves);
      }
    });
  });

  it('seguendo il consiglio si arriva al buio con il minimo delle mosse', () => {
    LEVELS.forEach((board, level) => {
      const game = createGame(level, 7);
      while (game.lit && game.moves <= board.moves) press(game, helpAt(game));
      expect(game).toMatchObject({ lit: 0, moves: board.moves });
      expect(helpAt(game)).toBe(-1);
    });
  });

  it('premere due volte lo stesso tasto non cambia nulla, e ai bordi non si esce', () => {
    const game = createGame(5, 3);
    const before = game.lit;
    press(game, 7);
    press(game, 7);
    expect(game.lit).toBe(before);
    // Un angolo cambia tre spie, il centro cinque.
    expect(count(touched(LEVELS[0]!, 0))).toBe(3);
    expect(count(touched(LEVELS[0]!, 4))).toBe(5);
    expect(touched(LEVELS[0]!, 2) & (1 << 3)).toBe(0);
  });

  it('l’aiuto arriva dopo otto mosse in più', () => {
    expect(HELP_AFTER).toBe(8);
  });

  it('lo stesso seme dà la stessa partita', () => {
    expect(createGame(4, 99)).toEqual(createGame(4, 99));
  });
});
