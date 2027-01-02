import { describe, expect, it } from 'vitest';
import {
  AHEAD,
  cell,
  check,
  clues,
  LEVELS,
  moved,
  printed,
  puzzle,
  STEP,
  type Puzzle,
} from '../../src/minigames/la-linea-del-tempo/logic';
import { seeded } from '../../src/minigames/shell/random';

const GAMES = 2000;
const each = (level: number, fn: (p: Puzzle) => void, games = 300) => {
  for (let seed = 1; seed <= games; seed++) fn(puzzle(level, seed));
};

/** Solo ciò che si vede: «a» viene di sicuro prima di «b»? */
function shows(p: Puzzle, a: number, b: number): boolean {
  const x = p.pieces[a]!;
  const y = p.pieces[b]!;
  // Il foglietto nomina la cosa che viene subito prima e subito dopo di lui.
  if (x.note && p.pieces[a + 1]?.thing === y.thing) return true;
  if (y.note && p.pieces[b - 1]?.thing === x.thing) return true;
  if (x.note || y.note) return false;
  if (x.pot !== y.pot) return y.pot;
  if (x.coffee > y.coffee) return true;
  return x.sun !== null && y.sun !== null && x.sun < y.sun;
}

/** Quanto spesso chi gioca legge male ogni indizio (i numeri della scheda). */
const MISREAD = { tazza: 0.06, ombra: 0.14, foglietto: 0.08 };

/** Controlli usati da chi gioca con limiti umani, o null se li finisce. */
function play(random: () => number, p: Puzzle): number | null {
  const n = p.pieces.length;
  const line = p.pieces.map((_, i) => i);
  const swap = (j: number) => ([line[j], line[j + 1]] = [line[j + 1]!, line[j]!]);
  for (let i = 0; i < n - 1; i++) {
    let odds = clues(p, i).reduce((all, clue) => all * MISREAD[clue], 1);
    // Si fida dell'ora scritta, o della tazza che è stata riempita.
    if (p.pieces[i]!.machine !== p.pieces[i + 1]!.machine) odds = Math.max(odds, 0.22);
    if (i < p.rif && p.rif <= i + 1) odds = Math.max(odds, 0.2);
    if (random() < odds) {
      const j = line.indexOf(i);
      const k = line.indexOf(i + 1);
      [line[j], line[k]] = [line[k]!, line[j]!];
    }
  }
  const limit = LEVELS[p.level]!.checks;
  for (let used = 1; ; used++) {
    const bad = check(p, line);
    if (!bad) return used;
    if (limit && used >= limit) return null;
    swap(line.indexOf(bad.x));
    if (random() < 0.04) swap(Math.floor(random() * (n - 1)));
  }
}

describe('La linea del tempo', () => {
  it('ha i sei livelli della scheda', () => {
    expect(LEVELS.map((l) => [l.pieces, l.notes, l.shadows, l.wrong, l.refill, l.checks])).toStrictEqual([
      [4, 0, false, 0, false, 0],
      [5, 0, true, 0, false, 3],
      [6, 2, true, 0, false, 3],
      [7, 2, true, 1, false, 3],
      [8, 2, true, 1, true, 3],
      [9, 3, true, 2, true, 2],
    ]);
  });

  it('i posti stanno su due file, dal primo in alto a sinistra all’ultimo in basso', () => {
    for (const { pieces: n } of LEVELS) {
      const places = Array.from({ length: n }, (_, k) => cell(k, n));
      expect(new Set(places.map((p) => p.row))).toEqual(new Set([0, 1]));
      expect(new Set(places.map((p) => `${p.row}.${p.col}`)).size).toBe(n);
      expect(places[0]).toMatchObject({ row: 0, col: 0 });
      expect(places[n - 1]!.row).toBe(1);
      for (const p of places) expect(p.col).toBeLessThan(Math.ceil(n / 2));
    }
  });

  it('un pezzo spostato fa scorrere gli altri, senza perderne', () => {
    expect(moved([3, 0, 2, 1], 1, 0)).toEqual([1, 3, 0, 2]);
    expect(moved([3, 0, 2, 1], 3, 9)).toEqual([0, 2, 1, 3]);
  });

  it('lo stesso seme dà la stessa partita, semi diversi partite diverse', () => {
    expect(puzzle(5, 12)).toEqual(puzzle(5, 12));
    expect(puzzle(5, 12)).not.toEqual(puzzle(5, 13));
  });

  it('ogni partita ha un ordine solo, dimostrabile con ciò che si vede', () => {
    LEVELS.forEach((rules, level) => {
      each(level, (p) => {
        expect(new Set(p.pieces.map((x) => x.thing)).size).toBe(rules.pieces);
        expect(p.pieces.filter((x) => x.note)).toHaveLength(rules.notes);
        expect(p.mess).not.toEqual(p.pieces.map((_, i) => i));
        for (let i = 0; i + 1 < rules.pieces; i++) {
          expect(clues(p, i).length).toBeGreaterThan(0);
          expect(shows(p, i, i + 1), `livello ${level + 1}, coppia ${i}`).toBe(true);
        }
        // Nessun indizio dice il contrario del vero.
        for (let a = 0; a < rules.pieces; a++) for (let b = 0; b < a; b++) expect(shows(p, a, b)).toBe(false);
      });
    });
  });

  it('gli orologi avanti ingannano davvero, e dove non ce ne sono l’ora non è stampata', () => {
    LEVELS.forEach((rules, level) => {
      each(level, (p) => {
        expect(p.stamped).toBe(rules.wrong > 0);
        const photos = p.pieces.map((_, i) => i).filter((i) => !p.pieces[i]!.note);
        expect(photos.filter((i) => p.pieces[i]!.machine)).toHaveLength(rules.wrong * 2);
        for (const i of photos)
          expect(printed(p, i) - p.start - i * STEP).toBe(p.pieces[i]!.machine ? AHEAD : 0);
        if (rules.wrong)
          expect([...photos].sort((a, b) => printed(p, a) - printed(p, b))).not.toEqual(photos);
        if (rules.refill) {
          expect(p.rif).toBeGreaterThanOrEqual(2);
          expect(p.rif).toBeLessThanOrEqual(rules.pieces - 2);
        }
        for (const x of p.pieces) expect(x.coffee).toBeGreaterThanOrEqual(0.19);
      });
    });
  });

  it('il controllo segna la prima coppia al contrario e dice quale indizio la smentisce', () => {
    const reasons = new Set<string>();
    each(5, (p) => {
      const line = p.pieces.map((_, i) => i);
      expect(check(p, line)).toBeNull();
      for (let i = 0; i + 1 < line.length; i++) {
        const wrong = [...line];
        [wrong[i], wrong[i + 1]] = [i + 1, i];
        const bad = check(p, wrong)!;
        expect([bad.x, bad.y]).toEqual([i + 1, i]);
        reasons.add(bad.why);
      }
    });
    each(3, (p) => {
      // Chi mette le foto secondo l'ora stampata.
      const byStamp = p.pieces.map((_, i) => i).sort((a, b) => printed(p, a) - printed(p, b));
      const bad = check(p, byStamp);
      if (bad) reasons.add(bad.why);
    });
    expect([...reasons].sort()).toEqual(['foglietto', 'ombra', 'ora', 'piena', 'tazza']);
  });

  it('chi gioca con limiti umani vince tutti i livelli, quasi come dice la scheda', () => {
    // Per livello: al primo controllo, al primo tentativo, entro tre (prova-linea-del-tempo.py).
    const sheet = [
      [0.84, 1, 1],
      [0.91, 1, 1],
      [0.74, 1, 1],
      [0.41, 0.95, 1],
      [0.36, 0.93, 1],
      [0.19, 0.57, 0.92],
    ];
    sheet.forEach((expected, level) => {
      const random = seeded(level + 1);
      let first = 0;
      let won = 0;
      let three = 0;
      each(
        level,
        (p) => {
          const used = play(random, p);
          first += Number(used === 1);
          won += Number(used !== null);
          three += Number(used !== null || play(random, p) !== null || play(random, p) !== null);
        },
        GAMES,
      );
      [first, won, three].forEach((count, k) =>
        expect(Math.abs(count / GAMES - expected[k]!), `livello ${level + 1}, misura ${k}`).toBeLessThan(
          0.06,
        ),
      );
    });
  });
});
