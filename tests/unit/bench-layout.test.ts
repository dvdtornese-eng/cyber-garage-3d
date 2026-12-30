import { describe, expect, test } from 'vitest';
import {
  currentPath,
  halfRow,
  moveCursor,
  partnerOf,
  picksFor,
  shiftRow,
  TERMINALS,
  terminalPoint,
} from '../../src/activities/scenes/layout';

const solved = {
  led: { anode: 'c5', cathode: 'c6' },
  resistor: { a: 'b2', b: 'b5' },
  redWire: ['pin-uscita', 'a2'] as const,
  blackWire: ['a6', 'pin-massa'] as const,
};

describe('banco di lavoro', () => {
  test('ogni foro e piedino ha il suo posto', () => {
    const places = new Set(TERMINALS.map((terminal) => terminalPoint(terminal).join()));
    expect(places.size).toBe(TERMINALS.length);
  });

  test('cinque fori di mezza riga stanno insieme', () => {
    expect(halfRow('c5')).toEqual(['a5', 'b5', 'c5', 'd5', 'e5']);
    expect(halfRow('h5')).toEqual(['f5', 'g5', 'h5', 'i5', 'j5']);
  });

  test('un pezzo preso dal vassoio resta sulla breadboard', () => {
    expect(shiftRow('c5', 1)).toBe('c6');
    expect(shiftRow('c10', 1)).toBe('c9');
    expect(shiftRow('b9', 3)).toBe('b6');
  });

  test('da tastiera si raggiungono tutti i fori e i due piedini', () => {
    const reached = new Set(['c5']);
    for (const from of reached) {
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])
        reached.add(moveCursor(from, key));
    }
    expect(reached.size).toBe(TERMINALS.length);
  });

  test('la corrente segue il giro chiuso, e solo nel verso del LED', () => {
    const path = currentPath(solved)!;
    expect(path[0]).toBe('pin-uscita');
    expect(path.at(-1)).toBe('pin-massa');
    expect(path).toEqual(expect.arrayContaining(['a2', 'b2', 'b5', 'c5', 'c6', 'a6']));
    expect(currentPath({ ...solved, led: { anode: 'c6', cathode: 'c5' } })).toBeNull();
    expect(currentPath({ ...solved, blackWire: null })).toBeNull();
  });

  test('su un piedino non si posa un pezzo a due gambe', () => {
    expect(partnerOf('pin-uscita', 'led')).toBeNull();
    expect(partnerOf('pin-massa', 'resistor')).toBeNull();
    expect(picksFor('tray', 'pin-uscita', 'led', null)).toEqual([]);
    expect(picksFor('tray', 'pin-uscita', 'red', null)).toEqual(['pin-uscita']);
  });

  test('trascinare unisce i due punti anche se un capo era già scelto', () => {
    expect(picksFor('a2', 'a2', 'red', 'b1')).toEqual(['a2']);
    expect(picksFor('a2', 'b5', 'red', null)).toEqual(['a2', 'b5']);
    expect(picksFor('a2', 'b5', 'red', 'a2')).toEqual(['b5']);
    expect(picksFor('a2', 'b5', 'red', 'c9')).toEqual(['c9', 'a2', 'b5']);
    expect(picksFor('tray', 'c5', 'led', null)).toEqual(['c5', 'c6']);
  });
});
