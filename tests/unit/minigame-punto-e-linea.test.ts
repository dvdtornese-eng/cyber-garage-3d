import { describe, expect, it } from 'vitest';
import {
  beats,
  CALM_UNIT,
  CLOSE_AFTER,
  closes,
  judge,
  LEVELS,
  letterOf,
  markOf,
  MORSE,
  press,
  startRun,
  state,
  submit,
} from '../../src/minigames/punto-e-linea/logic';
import { seeded } from '../../src/minigames/shell/random';

/**
 * Una partita giocata da chi ha i limiti di una persona, con i numeri della scheda: il suo punto è più o meno
 * lungo, la mano trema, a volte dimentica un segno, fra due segni può esitare troppo.
 */
function play(level: number, seed: number, person: number) {
  const who = seeded(person * 7919 + level);
  const random = seeded(seed * 2654435761 + level);
  const between = (r: () => number, a: number, b: number) => a + r() * (b - a);
  const dotLong = between(who, 0.1, 0.17);
  const shake = between(who, 0.14, 0.26);
  const forget = between(who, 0.005, 0.02);
  /** Un fattore attorno a 1, largo quanto trema la mano. */
  const trembling = () =>
    Math.exp(shake * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()));
  const rules = LEVELS[level]!;
  const run = startRun(level, seed, false);
  while (state(run) === 'on') {
    const signs = MORSE[letterOf(run)]!;
    let slipped = false;
    let split = false;
    [...signs].forEach((sign, i) => {
      // La pausa dentro la lettera: se si allunga troppo la lettera si chiude da sola.
      const pause = between(random, 0.6, 1.4) * (rules.heard ? 0.28 : 0.42) * trembling();
      if (i && !split && closes(run, pause)) split = true;
      if (!split) press(run, (sign === '.' ? dotLong : run.unit * 3.1) * trembling());
      if (random() < forget * (signs.length - 1) * (rules.heard ? 1 : 1.5)) slipped = true;
    });
    if (slipped) run.signs = run.signs.slice(0, -1) + (run.signs.endsWith('.') ? '-' : '.');
    submit(run);
  }
  return state(run) === 'won';
}

describe('Punto e linea', () => {
  it('usa il codice Morse internazionale', () => {
    expect(MORSE).toEqual({
      A: '.-',
      E: '.',
      I: '..',
      L: '.-..',
      M: '--',
      N: '-.',
      O: '---',
      R: '.-.',
      S: '...',
      T: '-',
      U: '..-',
      V: '...-',
    });
    for (const level of LEVELS)
      for (const letter of level.words.join('')) expect(MORSE[letter], letter).toBeTruthy();
  });

  it('ha i numeri della scheda', () => {
    expect(LEVELS.map((l) => [l.count, l.heard, l.unit, l.allowed])).toEqual([
      [4, true, 0.22, Infinity],
      [5, true, 0.22, 4],
      [4, true, 0.2, 4],
      [3, false, 0.2, 3],
      [3, false, 0.2, 3],
      [3, false, 0.15, 3],
    ]);
    expect(CALM_UNIT).toBe(0.3);
    expect(CLOSE_AFTER).toBe(4.5);
  });

  it('sotto due unità è un punto, da due in su una linea', () => {
    expect(markOf(0.39, 0.2)).toBe('.');
    expect(markOf(0.4, 0.2)).toBe('-');
  });

  it('lo stesso seme dà le stesse parole, senza doppioni', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const { items } = startRun(level, 12, false);
      expect(startRun(level, 12, false).items).toEqual(items);
      expect(new Set(items).size).toBe(LEVELS[level]!.count);
    }
  });

  it('chiude la lettera dopo la pausa, ma con «Più lento» solo a comando', () => {
    const run = startRun(0, 1, false);
    expect(closes(run, 9)).toBe(false);
    press(run, 0.1);
    expect(closes(run, 4.4 * 0.22)).toBe(false);
    expect(closes(run, 4.6 * 0.22)).toBe(true);
    const calm = startRun(0, 1, true);
    press(calm, 0.1);
    expect(closes(calm, 60)).toBe(false);
  });

  it('dice che cosa non torna', () => {
    expect(judge('...', '..-')).toEqual({ fault: 'early', at: 2 });
    expect(judge('--', '.-')).toEqual({ fault: 'long', at: 0 });
    expect(judge('.', '.-')).toEqual({ fault: 'split', at: 1 });
    expect(judge('..', '.')).toEqual({ fault: 'extra', at: 1 });
    expect(judge('.-', '.-')).toBeNull();
  });

  it('rifà solo la lettera sbagliata, e si perde oltre gli errori concessi', () => {
    const run = startRun(2, 3, false);
    const first = letterOf(run);
    for (let i = 0; i < 4; i++) {
      run.signs = '......';
      submit(run);
      expect(letterOf(run)).toBe(first);
      expect(state(run)).toBe('on');
    }
    run.signs = '......';
    submit(run);
    expect(state(run)).toBe('lost');
  });

  it('la lampada batte coi tempi veri: punto 1, linea 3, fra i segni 1, fra le lettere 3', () => {
    const units = beats('AN', 1).map(({ from, to }) => [from, to]);
    expect(units).toEqual([
      [0, 1],
      [2, 5],
      [8, 11],
      [12, 13],
    ]);
  });

  it('un giocatore con limiti umani vince tutti e sei i livelli, come nei numeri provati', () => {
    // La scheda: vinto al primo tentativo il 100 % fino al 3, poi 99, 90 e 72 %; al 6 entro tre il 97 %.
    const least = [1, 0.97, 0.97, 0.93, 0.8, 0.6];
    for (let level = 0; level < LEVELS.length; level++) {
      let first = 0;
      let within = 0;
      for (let person = 0; person < 400; person++) {
        const games = [0, 1, 2].map((k) => play(level, person * 10 + k, person));
        first += Number(games[0]);
        within += Number(games.some(Boolean));
      }
      expect(first / 400, `livello ${level + 1}`).toBeGreaterThanOrEqual(least[level]!);
      expect(within / 400, `livello ${level + 1}`).toBeGreaterThanOrEqual(0.92);
    }
  });
});
