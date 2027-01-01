import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  createGame,
  drop,
  fewest,
  isOver,
  preview,
  restart,
  type Game,
} from '../../src/minigames/la-moneta/logic';

/** La partita vincente più corta, provando ogni sequenza di fessure. */
function solve(game: Game): number[] {
  const search = (done: number[]): number[] | null => {
    restart(game);
    for (const slot of done) drop(game, slot);
    if (game.won) return done;
    if (done.length >= game.need) return null;
    for (let slot = 0; slot < game.slots; slot++) {
      const found = search([...done, slot]);
      if (found) return found;
    }
    return null;
  };
  const found = search([])!;
  restart(game);
  return found;
}

describe('La moneta', () => {
  it('ogni livello si vince, e non con meno monete di quelle scritte', () => {
    LEVELS.forEach((level, i) => {
      for (let seed = 1; seed <= 20; seed++) {
        const game = createGame(i, seed);
        expect(fewest(game.start, game.target, level.need)).toBe(level.need);
        const slots = solve(game);
        expect(slots).toHaveLength(level.need);
        for (const slot of slots) drop(game, slot);
        expect(game.won).toBe(true);
        expect(game.coins).toBe(level.need * 2);
      }
    });
  });

  it('lo stesso seme dà la stessa partita', () => {
    expect(createGame(5, 42)).toEqual(createGame(5, 42));
  });

  it('la levetta si gira al passaggio e ricorda chi l’ha girata', () => {
    const game = createGame(2, 7);
    const first = preview(game, 0);
    const done = drop(game, 0)!;
    expect(done.path).toEqual(first);
    expect(done.turned).toBeNull();
    expect(game.grid[0]![0]).toBe(-game.start[0]![0]!);
    expect(drop(game, 0)!.turned).toEqual({ row: 0, coin: 1 });
  });

  it('finite le monete non si gioca più, e «Da capo» rimette tutto com’era', () => {
    const game = createGame(0, 3);
    const wrong = [...Array(game.slots).keys()].find((slot) => preview(game, slot).at(-1) !== game.target)!;
    while (!isOver(game)) drop(game, wrong);
    expect(drop(game, wrong)).toBeNull();
    restart(game);
    expect(game.used).toBe(0);
    expect(game.grid).toEqual(game.start);
  });
});
