import { describe, expect, it } from 'vitest';
import words from '../../src/content/texts/it/minigame-quattro-famiglie';
import {
  arrange,
  BOARDS,
  CALM_EXTRA,
  createGame,
  isLost,
  isOver,
  isWon,
  LEVELS,
  pick,
  reveal,
  SIZE,
  suggest,
  type Game,
} from '../../src/minigames/quattro-famiglie/logic';

const texts = words as Record<string, string>;
const of = (family: string) => texts[`mg.famiglie.w.${family}`]!.split(' ');
const cardsOf = (game: Game, family: number) =>
  game.cards.flatMap((card, i) => (card.family === family ? [i] : []));
const group = (game: Game, ...cards: number[]) => cards.map((card) => pick(game, card)).at(-1);
/** Tre di una famiglia e uno di un'altra. */
const almost = (game: Game) => [...cardsOf(game, 0).slice(0, 3), cardsOf(game, 1)[0]!];

describe('Quattro famiglie', () => {
  it('ogni quadro ha parole diverse: ognuna sta in una sola famiglia', () => {
    BOARDS.forEach((boards, level) => {
      expect(boards.length, `livello ${level + 1}`).toBeGreaterThanOrEqual(3);
      for (const board of boards) {
        expect(board).toHaveLength(LEVELS[level]!.families);
        const all = board.flatMap((family) => {
          expect(of(family), family).toHaveLength(SIZE);
          expect(texts[`mg.famiglie.l.${family}`], family).toBeTruthy();
          return of(family).map((word) => word.toLowerCase());
        });
        expect(new Set(all).size, board.join(', ')).toBe(all.length);
        // Sul biglietto, anche al telefono, ci stanno dodici lettere.
        for (const word of all) expect(word.length, word).toBeLessThanOrEqual(12);
      }
    });
  });

  it('le famiglie nascoste nella scrittura non prendono altre parole del quadro', () => {
    const rules: Record<string, (word: string) => boolean> = {
      animali: (word) => ['rana', 'orso', 'foca', 'cane'].some((animal) => word.includes(animal)),
      rovescio: (word) => word === [...word].reverse().join(''),
    };
    let checked = 0;
    for (const board of BOARDS[5]!)
      for (const family of board) {
        const rule = rules[family];
        if (!rule) continue;
        checked++;
        for (const other of board)
          for (const word of of(other))
            expect(rule(word.toLowerCase()), `${word} in ${family}`).toBe(other === family);
      }
    expect(checked).toBe(2);
  });

  it('il seme sceglie il quadro e il posto dei biglietti, mai una riga già fatta', () => {
    LEVELS.forEach((_, level) => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 300; seed++) {
        const game = createGame(level, seed, false);
        seen.add(game.families.join());
        expect(createGame(level, seed, false).cards).toEqual(game.cards);
        for (let row = 0; row < game.families.length; row++) {
          const kin = game.cards.slice(row * SIZE, (row + 1) * SIZE).map((card) => card.family);
          expect(new Set(kin).size).toBeGreaterThan(1);
        }
      }
      expect(seen.size).toBe(BOARDS[level]!.length);
    });
  });

  it('si sceglie, si lascia, e il quarto controlla il gruppo', () => {
    const game = createGame(2, 5, false);
    expect(pick(game, 0)).toBe('on');
    expect(pick(game, 0)).toBe('off');
    expect(game.selected).toEqual([]);
    expect(group(game, ...almost(game))).toBe('close');
    const halves = [...cardsOf(game, 0).slice(0, 2), ...cardsOf(game, 1).slice(0, 2)];
    expect(group(game, ...halves)).toBe('wrong');
    expect(group(game, ...cardsOf(game, 2))).toBe('right');
    expect(game.found).toEqual([2]);
    expect([game.tries, game.mistakes]).toEqual([3, 2]);
    // Un biglietto legato non si tocca più, e la sua famiglia sta in prima riga.
    expect(pick(game, cardsOf(game, 2)[0]!)).toBe('none');
    expect(arrange(game).slice(0, SIZE)).toEqual(cardsOf(game, 2));
    expect(new Set(arrange(game)).size).toBe(game.cards.length);
  });

  it('ogni livello si vince, provando un gruppo per famiglia', () => {
    LEVELS.forEach((rules, level) => {
      for (let seed = 1; seed <= 30; seed++) {
        const game = createGame(level, seed, false);
        for (let taps = 0; !isOver(game) && taps < 40; taps++) pick(game, suggest(game)!);
        expect(isWon(game)).toBe(true);
        expect([game.tries, game.mistakes]).toEqual([rules.families, 0]);
        expect(suggest(game)).toBeNull();
      }
    });
  });

  it('chi è guidato lascia il biglietto fuori famiglia', () => {
    const game = createGame(2, 3, false);
    const [a, b] = [cardsOf(game, 0)[0]!, cardsOf(game, 1)[0]!];
    pick(game, a);
    pick(game, b);
    expect(suggest(game)).toBe(b);
  });

  it('nei primi tre livelli non si perde mai', () => {
    for (let level = 0; level < 3; level++) {
      const game = createGame(level, 1, false);
      for (let i = 0; i < 20; i++) group(game, ...almost(game));
      expect(isOver(game)).toBe(false);
      expect(game.mistakes).toBe(20);
    }
  });

  it('poi si perde al quinto sbaglio; «Più lento» ne concede altri due', () => {
    for (let level = 3; level < 6; level++)
      for (const calm of [false, true]) {
        const game = createGame(level, 2, calm);
        const allowed = 4 + (calm ? CALM_EXTRA : 0);
        for (let i = 0; i < allowed; i++) group(game, ...almost(game));
        expect(isOver(game)).toBe(false);
        group(game, ...almost(game));
        expect(isLost(game)).toBe(true);
        expect(pick(game, 0)).toBe('none');
        // A partita persa le famiglie si mostrano, ma resta persa.
        reveal(game);
        expect(game.found).toHaveLength(4);
        expect(isWon(game)).toBe(false);
      }
  });
});
