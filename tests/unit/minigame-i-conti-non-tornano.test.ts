import { describe, expect, it } from 'vitest';
import {
  accuse,
  asking,
  clash,
  clashes,
  compare,
  createGame,
  isOver,
  LEVELS,
  OFFSETS,
  SPARE,
  worthComparing,
  type Game,
} from '../../src/minigames/i-conti-non-tornano/logic';

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 1);

/**
 * Chi gioca da persona: non indovina, accosta una dopo l'altra le prove della stessa persona in due posti
 * diversi; se deve dire quale è sbagliata, sceglie quella che sta in due fili.
 */
function play(game: Game): boolean {
  for (const [a, b] of worthComparing(game.proofs)) {
    compare(game, a, b);
    if (!game.level.ask) {
      if (game.solved) break;
    } else if (game.threads.length === 2) {
      const [one, two] = game.threads;
      accuse(
        game,
        one!.find((i) => two!.includes(i))!,
      );
    }
    if (isOver(game)) break;
  }
  return game.solved && game.misses <= game.limit;
}

describe('I conti non tornano', () => {
  it('ha i numeri della scheda', () => {
    expect(LEVELS.map((l) => [l.people, l.proofs, +l.walk, l.clocks, l.extra, +l.ask])).toEqual([
      [2, 5, 0, 0, 1, 0],
      [3, 6, 0, 0, 1, 0],
      [3, 7, 1, 0, 1, 0],
      [3, 8, 1, 1, 1, 0],
      [4, 9, 1, 1, 2, 1],
      [4, 10, 1, 2, 2, 1],
    ]);
  });

  it('a ogni livello la falsa si trova in un modo solo', () => {
    LEVELS.forEach((level, at) => {
      for (const seed of SEEDS) {
        const game = createGame(at, seed);
        const { proofs } = game;
        const found = clashes(proofs, level.walk);
        expect(proofs).toHaveLength(level.proofs);
        expect(proofs.filter((p) => p.fake)).toHaveLength(1);
        expect(proofs.filter((p) => p.who < 0)).toHaveLength(level.extra);
        expect(found).toHaveLength(level.ask ? 2 : 1);
        for (const pair of found) expect(pair.some((i) => proofs[i]!.fake)).toBe(true);
        const who = proofs[found[0]![0]]!.who;
        expect(proofs.filter((p) => p.who === who).length).toBeGreaterThanOrEqual(at ? 3 : 2);
        const wrong = new Set(proofs.filter((p) => p.off).map((p) => p.source));
        expect(wrong.size).toBe(level.clocks);
        // Un orologio sbagliato sta su tutte le sue carte, e leggerlo com'è porta fuori strada.
        for (const proof of proofs)
          expect(proof.off).toBe(wrong.has(proof.source) ? OFFSETS[proof.source] : 0);
        if (level.clocks) expect(clashes(proofs, level.walk, true)).not.toEqual(found);
      }
    });
  });

  it('chi confronta con ordine vince tutti i livelli entro i confronti concessi', () => {
    LEVELS.forEach((_, at) => {
      for (const seed of SEEDS) {
        const game = createGame(at, seed);
        expect(play(game), `livello ${at + 1}, seme ${seed}`).toBe(true);
        if (at) expect(game.misses).toBeLessThanOrEqual(SPARE);
      }
    });
  });

  it('lo stesso seme dà lo stesso caso', () => {
    expect(createGame(5, 42)).toEqual(createGame(5, 42));
  });

  it('dal secondo livello si perde al quinto confronto a vuoto, salvo «più lento»', () => {
    for (const [calm, over] of [
      [false, true],
      [true, false],
    ] as const) {
      const game = createGame(1, 3, calm);
      const { proofs } = game;
      const a = proofs.findIndex((p) => p.who >= 0);
      const b = proofs.findIndex((p) => p.who >= 0 && p.who !== proofs[a]!.who);
      for (let i = 0; i <= SPARE; i++) expect(compare(game, a, b)).toBe('others');
      expect(isOver(game)).toBe(over);
    }
    expect(createGame(0, 3).limit).toBe(Infinity);
  });

  it('accusare la prova vera è un confronto a vuoto', () => {
    const game = createGame(4, 11);
    const [a, b] = clashes(game.proofs, true)[0]!;
    expect(asking(game)).toBe(false);
    expect(compare(game, a, b)).toBe('clash');
    expect(asking(game)).toBe(true);
    expect(accuse(game, game.proofs[a]!.fake ? b : a)).toBe(false);
    expect(game.misses).toBe(1);
    expect(accuse(game, game.proofs[a]!.fake ? a : b)).toBe(true);
  });

  it('con la strada ci vogliono i minuti per intero', () => {
    const proof = (place: number, time: number) => ({ who: 0, place, time, source: 'note' as const, off: 0 });
    // Da Reti all'Officina: 3 minuti.
    expect(clash(proof(3, 0), proof(0, 3), true)).toBe(false);
    expect(clash(proof(3, 0), proof(0, 2), true)).toBe(true);
    expect(clash(proof(3, 0), proof(0, 2), false)).toBe(false);
  });
});
