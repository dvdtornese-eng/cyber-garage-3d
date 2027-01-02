import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  allCodes,
  combinations,
  consistent,
  createGame,
  isOver,
  pull,
  read,
  turn,
  why,
  type Row,
} from '../../src/minigames/la-combinazione/logic';
import { seeded } from '../../src/minigames/shell/random';

/**
 * Il giocatore della scheda (prova-combinazione.py): ricorda sempre le ultime due prove, le più vecchie
 * una volta su due, e ogni tanto prova a caso. Restituisce le prove usate, o null se la serratura si blocca.
 */
function play(level: number, seed: number, codes: number[][]): number | null {
  const random = seeded(seed * 7919 + level);
  const game = createGame(level, seed, false);
  const any = () => codes[Math.floor(random() * codes.length)]!;
  while (!isOver(game)) {
    const used = game.rows.filter((_, i) => i >= game.rows.length - 2 || random() < 0.5);
    let guess: readonly number[] | undefined;
    if (random() > 0.08) {
      // La prima combinazione che va d'accordo, partendo da un punto a caso e saltando a caso.
      const start = Math.floor(random() * codes.length);
      for (let i = 0; i < codes.length && !guess; i++) {
        const code = codes[(start + i * 7919) % codes.length]!;
        if (consistent(game.rules, used, [code]).length) guess = code;
      }
    }
    (guess ?? any()).forEach((sign, roll) => turn(game, roll, sign));
    pull(game);
    if (game.rows.length > 60) break;
  }
  return game.won ? game.rows.length : null;
}

describe('La combinazione', () => {
  it('le combinazioni sono quelle della scheda', () => {
    expect(LEVELS.map(combinations)).toEqual([24, 120, 360, 1296, 4096, 32768]);
    for (const rules of LEVELS) expect(allCodes(rules)).toHaveLength(combinations(rules));
  });

  it('i perni: sotto il rullo al primo livello, poi si contano e basta', () => {
    expect(read([0, 2, 3], [0, 1, 2], true)).toEqual([2, 1, 0]);
    expect(read([3, 0, 2], [0, 1, 2], true)).toEqual([0, 1, 2]);
    expect(read([3, 0, 2], [0, 1, 2], false)).toEqual([2, 1, 0]);
    // Un segno della combinazione muove un perno solo.
    expect(read([0, 0, 0], [0, 1, 2], false)).toEqual([2, 0, 0]);
    expect(read([1, 1, 2, 2], [2, 2, 1, 1], false)).toEqual([1, 1, 1, 1]);
    expect(read([5, 5, 5, 1], [1, 5, 2, 5], false)).toEqual([2, 1, 1, 0]);
  });

  it('il giocatore della scheda vince tutti i livelli', { timeout: 60_000 }, () => {
    LEVELS.forEach((rules, level) => {
      const codes = allCodes(rules);
      const games = 150;
      let first = 0;
      let three = 0;
      for (let n = 0; n < games; n++) {
        const seeds = [n * 3 + 1, n * 3 + 2, n * 3 + 3];
        const won = seeds.map((seed) => play(level, seed, codes) !== null);
        first += Number(won[0]);
        three += Number(won.some(Boolean));
      }
      // Dalla scheda: al primo tentativo dal 100 % al 62 %, entro tre dal 91 % in su.
      expect(first / games, `livello ${level + 1}, al primo`).toBeGreaterThan(level === 0 ? 0.99 : 0.5);
      expect(three / games, `livello ${level + 1}, entro tre`).toBeGreaterThan(0.87);
    });
  });

  it('lo stesso seme dà la stessa partita, mai già aperta, senza doppioni dove non si può', () => {
    expect(createGame(5, 42, false)).toEqual(createGame(5, 42, false));
    for (let seed = 1; seed <= 200; seed++)
      LEVELS.forEach((rules, level) => {
        const game = createGame(level, seed, false);
        expect(game.wheels).not.toEqual(game.secret);
        if (!rules.repeats) expect(new Set(game.secret).size).toBe(rules.rolls);
      });
  });

  it('finiti i tentativi si blocca; con «Senza fretta» il limite non c’è', () => {
    const wrong = createGame(1, 3, false);
    while (!isOver(wrong)) pull(wrong);
    expect(wrong.rows).toHaveLength(6);
    expect(pull(wrong)).toBeNull();
    const calm = createGame(1, 3, true);
    for (let i = 0; i < 40; i++) pull(calm);
    expect(isOver(calm)).toBe(false);
    calm.secret.forEach((sign, roll) => turn(calm, roll, sign));
    pull(calm);
    expect(calm.won).toBe(true);
  });

  it('chi perde legge che cosa è mancato nell’ultima prova', () => {
    const rules = LEVELS[1]!;
    const secret = [0, 1, 2];
    const row = (...guess: number[]): Row => ({ guess, pins: read(guess, secret, false) });
    // 3, 4, 5 non muovono niente: rimetterli è l'errore.
    expect(why(rules, [row(3, 4, 5), row(0, 1, 3)]).kind).toBe('excluded');
    // Nessun perno su: quei segni lì non ci vanno, e sono stati rimessi lì.
    expect(why(rules, [row(1, 0, 3), row(1, 0, 3)]).kind).toBe('moved');
    expect(why(rules, [row(0, 1, 3)])).toEqual({
      kind: 'left',
      count: consistent(rules, [row(0, 1, 3)]).length,
    });
  });
});
