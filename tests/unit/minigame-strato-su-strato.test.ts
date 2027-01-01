import { arrived, describe, expect, it } from 'vitest';
import {
  arrived,
  createGame,
  drop,
  isOver,
  LEVELS,
  moving,
  type Game,
} from '../../src/minigames/strato-su-strato/logic';

/** Fa passare il tempo finché lo scarto è quello voluto (a meno di un centesimo), poi ferma. */
function dropAt(game: Game, wanted: number) {
  for (let i = 0; i < 100_000 && Math.abs(moving(game).offset - wanted) > 0.006; i++) game.time += 0.002;
  return drop(game);
}

describe('Strato su strato', () => {
  it('fermando sempre giusto si finisce ogni livello, tutto allineato', () => {
    LEVELS.forEach((level, at) => {
      const game = createGame(at, 11);
      while (!isOver(game)) expect(dropAt(game, 0).perfect).toBe(true);
      expect(game).toMatchObject({ placed: level.layers, best: level.layers, lost: false });
    });
  });

  it('ciò che sporge si perde, e dopo un mancato il pezzo è più stretto', () => {
    const game = createGame(0, 1);
    const { cut, perfect } = dropAt(game, 0.2);
    expect(perfect).toBe(false);
    expect(cut!.width).toBeCloseTo(0.2, 1);
    expect(game.x.width).toBeCloseTo(0.8, 1);
    expect(game.x.center).toBeCloseTo(0.1, 1);
    // Il pezzo caduto sta fuori da quello rimasto.
    expect(cut!.center - cut!.width / 2).toBeCloseTo(game.x.center + game.x.width / 2, 1);
  });

  it('fuori del tutto la stampa è persa; si conta se si ferma tardi o presto', () => {
    const game = createGame(0, 1);
    dropAt(game, -0.3);
    expect(game).toMatchObject({ late: 1, early: 0 });
    dropAt(game, 1.1);
    expect(game.lost).toBe(true);
    expect(isOver(game)).toBe(true);
    expect(game.late + game.early).toBe(2);
  });

  it('dal terzo livello il carro cambia verso ogni due strati, e tre di fila allargano', () => {
    const turning = createGame(2, 1);
    const axes: string[] = [];
    for (let i = 0; i < 6; i++) axes.push(dropAt(turning, 0).axis);
    expect(axes).toEqual(['x', 'x', 'z', 'z', 'x', 'x']);

    const growing = createGame(3, 1);
    dropAt(growing, 0.3);
    const narrow = growing.x.width;
    for (let i = 0; i < 3; i++) dropAt(growing, 0);
    expect(growing.x.width).toBeCloseTo(narrow + 0.08);
  });

  it('non si ferma finché non è arrivato sopra il pezzo', () => {
    const game = createGame(0, 1);
    expect(arrived(game)).toBe(false);
    game.time = 0.3;
    expect(arrived(game)).toBe(true);
    expect(Math.abs(moving(game).offset)).toBeLessThan(1);
  });

  it('senza fretta il carro va a metà velocità', () => {
    expect(createGame(0, 1, true).speed).toBeCloseTo(createGame(0, 1).speed / 2);
  });
});
