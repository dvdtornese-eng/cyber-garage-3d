import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  PEEK,
  SHOW,
  createGame,
  isCovered,
  isGiven,
  isOver,
  isWon,
  isWrong,
  left,
  mirror,
  nextCell,
  peek,
  press,
  score,
  step,
  timeLeft,
  type Game,
} from '../../src/minigames/lo-specchio/logic';

const indices = ({ level }: Game) => Array.from({ length: level.cols * level.rows }, (_, i) => i);

/** Tocca ogni casella finché è come lo specchio la vuole; torna quanti tocchi sono serviti. */
function solve(game: Game): number {
  let taps = 0;
  for (let i = nextCell(game); i >= 0 && !isOver(game); i = nextCell(game), taps++) {
    expect(press(game, i)).toBe(true);
    expect(taps).toBeLessThan(100);
  }
  return taps;
}

describe('Lo specchio', () => {
  it('sei livelli, e ognuno aggiunge una cosa', () => {
    expect(
      LEVELS.map((l) => [l.cols, l.rows, l.kind, l.colors, l.time, Number(l.memory), l.pictures.length]),
    ).toEqual([
      [6, 4, 'side', 1, 0, 0, 3],
      [8, 5, 'side', 1, 60, 0, 3],
      [8, 5, 'side', 2, 60, 0, 3],
      [8, 4, 'down', 2, 60, 0, 3],
      [8, 5, 'turn', 2, 60, 0, 3],
      [8, 5, 'side', 2, 60, 1, 3],
    ]);
  });

  it('i disegni stanno nella loro metà e usano solo i colori del livello', () => {
    for (const level of LEVELS) {
      const wide = level.kind === 'down' ? level.cols : level.cols / 2;
      const high = level.kind === 'down' ? level.rows / 2 : level.rows;
      for (const picture of level.pictures) {
        expect(picture).toHaveLength(high);
        for (const row of picture) expect(row).toMatch(new RegExp(`^[.a${level.colors > 1 ? 'b' : ''}]*$`));
        expect(picture.every((row) => row.length === wide)).toBe(true);
        // Abbastanza da fare, e fattibile in un minuto.
        const marks = picture.join('').replaceAll('.', '').length;
        expect(marks).toBeGreaterThanOrEqual(5);
        expect(marks).toBeLessThanOrEqual(14);
      }
      if (level.colors > 1) for (const picture of level.pictures) expect(picture.join('')).toContain('b');
    }
  });

  it('ogni casella da riempire è il riflesso di una disegnata', () => {
    for (const level of LEVELS) {
      const all = Array.from({ length: level.cols * level.rows }, (_, i) => i);
      const open = all.filter((i) => !isGiven(level, i));
      expect(open).toHaveLength(all.length / 2);
      expect(new Set(open.map((i) => mirror(level, i))).size).toBe(open.length);
      for (const i of open) {
        expect(isGiven(level, mirror(level, i))).toBe(true);
        expect(mirror(level, mirror(level, i))).toBe(i);
      }
    }
    // In piedi, coricato, mezzo giro.
    expect(mirror(LEVELS[0]!, 5)).toBe(0);
    expect(mirror(LEVELS[3]!, 24)).toBe(0);
    expect(mirror(LEVELS[4]!, 39)).toBe(0);
    expect(mirror(LEVELS[4]!, 4)).toBe(35);
  });

  it('all’inizio c’è solo la metà disegnata; lo stesso seme dà lo stesso disegno', () => {
    LEVELS.forEach((_, n) => {
      const game = createGame(n, 5, false);
      expect(createGame(n, 5, false).target).toEqual(game.target);
      for (const i of indices(game)) expect(game.cells[i]).toBe(isGiven(game.level, i) ? game.target[i] : 0);
      expect(isWon(game)).toBe(false);
    });
    const seen = new Set(Array.from({ length: 40 }, (_, seed) => createGame(0, seed, false).target.join('')));
    expect(seen.size).toBe(3);
  });

  it('un gesto solo: la casella passa al colore dopo e poi torna vuota', () => {
    const one = createGame(0, 1, false);
    expect(press(one, 0)).toBe(false);
    expect([press(one, 5), one.cells[5], press(one, 5), one.cells[5]]).toEqual([true, 1, true, 0]);
    const two = createGame(2, 1, false);
    const seen = [1, 2, 3].map(() => (press(two, 7), two.cells[7]));
    expect(seen).toEqual([1, 2, 0]);
  });

  it('si vince rifacendo il riflesso, in tutti i livelli e con tutti i disegni', () => {
    LEVELS.forEach((_, n) => {
      for (let seed = 1; seed <= 30; seed++) {
        const game = createGame(n, seed, false);
        solve(game);
        expect(isWon(game)).toBe(true);
        expect(isOver(game)).toBe(true);
        expect(left(game)).toBe(0);
        expect(press(game, nextCell(createGame(n, seed, false)))).toBe(false);
      }
    });
  });

  it('il primo livello non si può perdere', () => {
    const game = createGame(0, 3, false);
    step(game, 100_000);
    expect(timeLeft(game)).toBeNull();
    expect(isOver(game)).toBe(false);
    solve(game);
    expect(isWon(game)).toBe(true);
  });

  it('dal secondo c’è un minuto; «Senza fretta» lo toglie', () => {
    const game = createGame(1, 3, false);
    step(game, 59.5);
    expect(timeLeft(game)).toBe(1);
    expect(isOver(game)).toBe(false);
    step(game, 1);
    expect(timeLeft(game)).toBe(0);
    expect(isOver(game)).toBe(true);
    expect(isWon(game)).toBe(false);
    expect(press(game, nextCell(game))).toBe(false);
    const calm = createGame(1, 3, true);
    step(calm, 1000);
    expect(isOver(calm)).toBe(false);
  });

  it('a memoria il disegno si copre, si sbircia, e la prima calamita chiude', () => {
    const game = createGame(5, 2, false);
    expect(isCovered(game)).toBe(false);
    expect(peek(game)).toBe(false);
    step(game, SHOW + 0.1);
    expect(isCovered(game)).toBe(true);
    expect(peek(game)).toBe(true);
    expect(isCovered(game)).toBe(false);
    step(game, PEEK + 0.1);
    expect(isCovered(game)).toBe(true);
    const quick = createGame(5, 2, false);
    press(quick, nextCell(quick));
    expect(isCovered(quick)).toBe(true);
    const calm = createGame(5, 2, true);
    step(calm, SHOW + 0.1);
    expect(isCovered(calm)).toBe(false);
    expect(isCovered(createGame(0, 2, false))).toBe(false);
  });

  it('il conto dice quante mancano, e quali non tornano', () => {
    const game = createGame(0, 4, false);
    const want = game.target.filter((v, i) => v && !isGiven(game.level, i)).length;
    expect(left(game)).toBe(want);
    const empty = indices(game).find((i) => !isGiven(game.level, i) && !game.target[i])!;
    press(game, empty);
    expect(left(game)).toBe(want - 1);
    expect(isWrong(game, empty)).toBe(true);
    solve(game);
    expect(isWrong(game, empty)).toBe(false);
  });

  it('il record sono i secondi, mai zero', () => {
    const game = createGame(0, 1, false);
    expect(score(game)).toBe(1);
    step(game, 12.2);
    expect(score(game)).toBe(13);
  });
});
