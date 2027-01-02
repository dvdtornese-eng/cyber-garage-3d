import { describe, expect, it } from 'vitest';
import {
  HOLD,
  LEVELS,
  PIECES,
  blockers,
  createGame,
  isFree,
  isOut,
  missing,
  next,
  power,
  put,
  remove,
  replace,
  type Game,
  type Piece,
} from '../../src/minigames/dentro-il-robottino/logic';
import { seeded } from '../../src/minigames/shell/random';

/** Una mossa del giocatore che conosce la strada. */
function step(game: Game): void {
  const move = next(game);
  const result =
    move.kind === 'power'
      ? power(game)
      : move.kind === 'spare'
        ? replace(game, move.slot)
        : move.kind === 'remove'
          ? remove(game, move.piece)
          : put(game, move.piece);
  expect(['ok', 'won']).toContain(result);
}

/**
 * Il giocatore della scheda (prova-robottino.py): una volta su sei prova un pezzo ancora fermo, e rimontando
 * sbaglia una volta su dieci con la fila ricordata, una su cinque senza.
 */
function play(level: number, seed: number) {
  const random = seeded(seed * 31 + level);
  const game = createGame(level, seed);
  let removed = 0;
  const slip = level < 4 ? 0.1 : 0.2;
  for (let turns = 0; !game.won && turns < 200; turns++) {
    if (!game.fixed && random() < 1 / 6) {
      const held = PIECES.find((p) => !isOut(game, p) && blockers(game, p).length);
      if (held) expect(remove(game, held)).toBe('held');
    }
    if (game.fixed && random() < slip) {
      const early = game.out.find((p) => missing(game, p).off.length || missing(game, p).first.length);
      if (early) expect(put(game, early)).toBe('blocked');
    }
    if (!game.fixed && next(game).kind === 'remove') removed++;
    step(game);
  }
  return { game, removed };
}

describe('Dentro il robottino', () => {
  it('la tabella della scheda: chi tiene fermo chi', () => {
    expect(PIECES).toHaveLength(12);
    expect(HOLD.telaio).toEqual(['scheda', 'batteria', 'vite-3', 'vite-4']);
    expect(HOLD.scheda).toEqual(['coperchio', 'connettore']);
    expect(HOLD.ruota).toEqual(['ingranaggio']);
    expect(LEVELS.map((l) => l.spares)).toEqual([1, 2, 2, 3, 3, 3]);
  });

  it('i pezzi da togliere e i pochi sbagli sono quelli della scheda', () => {
    const counts = [[4], [5], [7], [8], [10, 11], [5, 11, 12]];
    LEVELS.forEach((_, level) => {
      const seen = new Set<number>();
      let wasted = 0;
      const games = 400;
      for (let seed = 1; seed <= games; seed++) {
        const { game, removed } = play(level, seed);
        expect(game.won, `livello ${level + 1}, seme ${seed}`).toBe(true);
        expect(game.out).toEqual([]);
        seen.add(removed);
        wasted += game.wasted;
      }
      expect([...seen].sort((a, b) => a - b)).toEqual(counts[level]);
      // Dalla prova dei numeri: in media da meno di uno a poco più di quattro gesti a vuoto.
      expect(wasted / games).toBeLessThan(5);
    });
  });

  it('non c’è mai un vicolo cieco: da ogni situazione raggiungibile si arriva in fondo', () => {
    LEVELS.forEach((rules, level) => {
      for (const broken of rules.broken) {
        let seed = 1;
        while (createGame(level, seed).broken !== broken) seed++;
        const start = createGame(level, seed);
        const seen = new Set<string>();
        const queue = [start];
        const copy = (g: Game): Game => ({ ...g, out: [...g.out] });
        while (queue.length) {
          const game = queue.pop()!;
          const id = `${[...game.out].sort().join()}|${game.fixed}`;
          if (seen.has(id)) continue;
          seen.add(id);
          // Il giocatore che conosce la strada ci arriva in un numero finito di mosse.
          const run = copy(game);
          for (let i = 0; !run.won && i < 60; i++) step(run);
          expect(run.won, id).toBe(true);
          for (const piece of PIECES) {
            const other = copy(game);
            const moved = isFree(other, piece)
              ? remove(other, piece) === 'ok'
              : isOut(other, piece) && put(other, piece) === 'ok';
            if (moved) queue.push(other);
          }
          const swapped = copy(game);
          if (replace(swapped, swapped.spares.indexOf(0)) === 'ok') queue.push(swapped);
        }
        expect(seen.size).toBeGreaterThan(20);
      }
    });
  });

  it('il pezzo rotto non si rimette, il ricambio sbagliato non entra', () => {
    const game = createGame(1, 5);
    while (!isOut(game, 'scheda')) step(game);
    expect(put(game, 'scheda')).toBe('broken');
    expect(replace(game, game.spares.indexOf(1))).toBe('wrong');
    expect(game.wasted).toBe(1);
    expect(replace(game, game.spares.indexOf(0))).toBe('ok');
    expect(isOut(game, 'scheda')).toBe(false);
  });

  it('una vite dimenticata: il robottino parte storto, e si rimedia', () => {
    const game = createGame(2, 7);
    while (!game.fixed) step(game);
    // Si rimonta tutto senza le viti del telaio.
    const order: Piece[] = ['telaio', 'batteria', 'scheda', 'connettore', 'coperchio', 'vite-1', 'vite-2'];
    for (const piece of order) expect(put(game, piece), piece).toBe('ok');
    expect(power(game)).toBe('leftover');
    expect(game.out).toEqual(['vite-3', 'vite-4']);
    expect(game.wasted).toBe(1);
    // La vite è coperta: la strada fa togliere ciò che serve e poi si vince.
    expect(put(game, 'vite-3')).toBe('blocked');
    for (let i = 0; !game.won && i < 40; i++) step(game);
    expect(game.won).toBe(true);
  });

  it('lo stesso seme dà la stessa partita', () => {
    expect(createGame(5, 42)).toEqual(createGame(5, 42));
    const broken = new Set(Array.from({ length: 60 }, (_, i) => createGame(5, i + 1).broken));
    expect(broken.size).toBe(3);
  });
});
