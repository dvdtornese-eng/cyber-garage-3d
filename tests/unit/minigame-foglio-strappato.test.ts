import { describe, expect, it } from 'vitest';
import {
  attach,
  complete,
  deal,
  flip,
  GIVEN,
  LEVELS,
  lost,
  move,
  outline,
  turn,
  type Piece,
  type Sheet,
} from '../../src/minigames/il-foglio-strappato/logic';
import { seeded } from '../../src/minigames/shell/random';

/** Porta il pezzo (col suo blocco) di fianco a `to`, dalla parte di `slot`, come farebbe un dito. */
function bring(sheet: Sheet, piece: Piece, to: Piece, slot: readonly [number, number]): void {
  move(sheet, piece.group, to.x + slot[0] * sheet.w - piece.x, to.y + slot[1] * sheet.h - piece.y);
}

/** Mette in un angolo tutto ciò che non si sta accostando, così il posto è libero. */
function clear(sheet: Sheet, keep: Piece): void {
  for (const group of new Set(sheet.pieces.map((p) => p.group)))
    if (group !== keep.group) move(sheet, group, -99, 99);
}

/**
 * Gioca con i limiti di una persona, come in `prova-foglio-strappato.py`: riconosce il pezzo giusto 9 volte
 * su 10 e a volte un bordo sbagliato gli sembra buono. Un accostamento già sbagliato non lo riprova.
 */
function play(level: number, seed: number, short = false): { sheet: Sheet; won: boolean } {
  const sheet = deal(level, seed, short);
  const { rules } = sheet;
  const random = seeded(seed * 7 + level);
  let fooled = 0.13;
  if (rules.stain) fooled *= 0.75;
  if (rules.twoSides) fooled *= 0.8;
  const turns = rules.turned ? [0, 1] : [0];
  const faces = rules.twoSides ? [0, 1] : [0];
  const versions = turns.length * faces.length;

  for (let next = 1; next < rules.cols * rules.rows; next++) {
    const target = sheet.pieces.find((p) => !p.foreign && p.id === next)!;
    // Si continua dal vicino già attaccato: a sinistra, oppure sopra.
    const from = sheet.pieces.find(
      (p) => !p.foreign && p.id < next && Math.abs(p.col - target.col) + Math.abs(p.row - target.row) === 1,
    )!;
    const slot = [target.col - from.col, target.row - from.row] as const;
    let options = sheet.pieces
      .filter((p) => p.group !== from.group)
      .flatMap((p) => turns.flatMap((rot) => faces.map((face) => ({ p, rot, face }))));
    for (;;) {
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [options[i], options[j]] = [options[j]!, options[i]!];
      }
      const right = (o: (typeof options)[number]) => o.p === target && !o.rot && !o.face;
      const choice = options.find((o) => random() < (right(o) ? 0.9 : fooled / versions));
      if (!choice) continue;
      const { p, rot, face } = choice;
      // Il blocco si tiene dritto; il pezzo scelto si gira e si volta come si è deciso di provarlo.
      if (p.rot !== rot) turn(sheet, p.group);
      if (p.face !== face) flip(sheet, p.group);
      // Il blocco va in mezzo al piano, dritto come nel foglio; il resto in un angolo.
      if (from.rot) turn(sheet, from.group);
      if (from.face) flip(sheet, from.group);
      clear(sheet, from);
      move(
        sheet,
        from.group,
        (from.col + 0.5 - rules.cols / 2) * sheet.w - from.x,
        (from.row + 0.5 - rules.rows / 2) * sheet.h - from.y,
      );
      bring(sheet, p, from, slot);
      const attempt = attach(sheet, p.group);
      if (right(choice)) {
        expect(attempt.result).toBe('joined');
        break;
      }
      expect(attempt.result).toBe('wrong');
      options = options.filter((o) => o !== choice);
      if (lost(sheet, false)) return { sheet, won: false };
    }
  }
  return { sheet, won: complete(sheet) };
}

describe('Il foglio strappato', () => {
  it('ha i livelli della scheda', () => {
    expect(LEVELS.map((l) => l.cols * l.rows)).toEqual([4, 5, 6, 7, 8, 12]);
    expect(LEVELS.map((l) => l.foreign)).toEqual([0, 0, 0, 0, 2, 2]);
    expect(LEVELS.map((l) => l.allowed)).toEqual([0, 3, 3, 3, 4, 5]);
    expect(LEVELS.map((l) => [+l.turned, +l.stain, +l.twoSides])).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ]);
  });

  it('lo stesso seme dà la stessa partita, sul piano; dal terzo livello col margine a destra', () => {
    expect(deal(5, 42)).toEqual(deal(5, 42));
    LEVELS.forEach((rules, level) => {
      for (let seed = 1; seed <= 60; seed++) {
        // Anche nella forma per gli schermi bassi.
        const sheet = deal(level, seed, seed % 2 === 0);
        expect(sheet.pieces).toHaveLength(rules.cols * rules.rows + rules.foreign);
        if (level >= GIVEN) expect(sheet.pieces[0]!.x).toBeGreaterThan(0);
        expect(sheet.pieces.some((p) => p.rot)).toBe(rules.turned);
        expect(sheet.pieces.some((p) => p.face)).toBe(rules.twoSides);
        for (const p of sheet.pieces) {
          expect(Math.abs(p.x) + sheet.w / 2).toBeLessThanOrEqual(sheet.table.x + 1e-9);
          expect(Math.abs(p.y) + sheet.h / 2).toBeLessThanOrEqual(sheet.table.y + 1e-9);
        }
      }
    });
  });

  it('ai primi due livelli la prima striscia è al suo posto e le altre stanno fuori dal contorno', () => {
    for (const level of [0, 1])
      for (let seed = 1; seed <= 60; seed++) {
        const sheet = deal(level, seed, seed % 2 === 0);
        const half = (sheet.rules.cols * sheet.w) / 2;
        const [first, ...others] = sheet.pieces;
        expect([first!.x, first!.y, first!.rot, first!.face]).toEqual([sheet.w / 2 - half, 0, 0, 0]);
        for (const p of others) expect(Math.abs(p.x) - sheet.w / 2).toBeGreaterThanOrEqual(half);
        // Un dito che lascia una striscia dov'era non la accosta a un'altra di fianco.
        for (const p of others) expect(attach(sheet, p.group).result).toBe('none');
      }
  });

  it('due pezzi vicini hanno lo stesso identico strappo', () => {
    const sheet = deal(5, 3);
    const at = (col: number, row: number) => sheet.pieces.find((p) => p.col === col && p.row === row)!;
    const line = (col: number, row: number, dc: number, dr: number) =>
      outline(sheet, at(col, row))
        .find((e) => e.dc === dc && e.dr === dr)!
        .points.map(([x, y]) => [
          Math.round((x + col * sheet.w) * 1e6),
          Math.round((y + row * sheet.h) * 1e6),
        ]);
    expect(line(1, 0, 1, 0)).toEqual(line(2, 0, -1, 0).reverse());
    expect(line(1, 0, 0, 1)).toEqual(line(1, 1, 0, -1).reverse());
    expect(line(1, 0, 1, 0).length).toBeGreaterThan(10);
  });

  it('dice perché non combacia, e gli sbagli si contano', () => {
    const sheet = deal(4, 8);
    const [a, b] = [sheet.pieces[0]!, sheet.pieces[1]!];
    const foreign = sheet.pieces.find((p) => p.foreign)!;
    const attempt = (piece: Piece) => {
      clear(sheet, a);
      move(sheet, a.group, -a.x, -a.y);
      bring(sheet, piece, a, [1, 0]);
      return attach(sheet, piece.group);
    };
    if (a.rot) turn(sheet, a.group);
    if (a.face) flip(sheet, a.group);
    if (b.face) flip(sheet, b.group);
    if (!b.rot) turn(sheet, b.group);
    expect(attempt(b)).toMatchObject({ result: 'wrong', why: 'turned' });
    expect(attempt(foreign)).toMatchObject({ result: 'wrong', why: 'foreign' });
    turn(sheet, b.group);
    expect(attempt(b)).toMatchObject({ result: 'joined' });
    expect(sheet.mistakes).toBe(2);
    expect(lost(sheet, false)).toBe(false);
    sheet.mistakes = 5;
    expect(lost(sheet, false)).toBe(true);
    // Senza fretta non si perde.
    expect(lost(sheet, true)).toBe(false);
  });

  it('un giocatore con limiti umani vince tutti i livelli, con le percentuali della scheda', () => {
    const games = 400;
    // Al primo tentativo, dalla scheda; si lascia il margine del caso.
    const first = [1, 0.99, 0.98, 0.96, 0.89, 0.62];
    LEVELS.forEach((_, level) => {
      let one = 0;
      let three = 0;
      for (let i = 0; i < games; i++) {
        const win = (attempt: number) => play(level, i * 3 + attempt + 1).won;
        const now = win(0);
        one += +now;
        three += +(now || win(1) || win(2));
      }
      expect(one / games, `livello ${level + 1}`).toBeGreaterThan(first[level]! - 0.08);
      expect(three / games, `livello ${level + 1}`).toBeGreaterThanOrEqual(0.93);
      // Anche sul telefono ogni livello si vince.
      expect([1, 2, 3, 4].some((seed) => play(level, seed, true).won)).toBe(true);
    });
  });
});
