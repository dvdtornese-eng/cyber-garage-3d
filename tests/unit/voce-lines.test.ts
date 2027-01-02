import { describe, expect, test } from 'vitest';
import { SpeechQueue, nextVariant, type Line } from '../../src/voce/logic/lines';

describe('varianti delle battute', () => {
  test('con una sola variante è sempre la prima', () => {
    expect(nextVariant(1, -1, () => 0)).toBe(0);
    expect(nextVariant(0, -1, () => 0)).toBe(0);
  });

  test('mai la stessa variante due volte di fila, anche con un generatore fisso', () => {
    // Generatore che vuole sempre la prima: si alterna comunque.
    let last = -1;
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      last = nextVariant(2, last, () => 0);
      seen.push(last);
    }
    expect(seen).toEqual([0, 1, 0, 1, 0, 1]);
  });

  test('con molte varianti e un generatore casuale non ripete mai la precedente', () => {
    let last = -1;
    let seed = 7;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    for (let i = 0; i < 2000; i++) {
      const next = nextVariant(5, last, random);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(5);
      if (last >= 0) expect(next).not.toBe(last);
      last = next;
    }
  });
});

describe('coda delle battute', () => {
  const line = (key: string): Line => ({ key, speaker: 'byte' });

  test('una battuta alla volta, le altre aspettano in ordine', () => {
    const said: string[] = [];
    let stops = 0;
    const queue = new SpeechQueue(
      (l) => said.push(l.key),
      () => stops++,
      2,
    );
    expect(queue.push(line('a'))).toBe(true);
    expect(queue.push(line('b'))).toBe(true);
    expect(queue.push(line('c'))).toBe(true);
    expect(said).toEqual(['a']);
    expect(queue.pending).toBe(2);
    queue.done();
    queue.done();
    expect(said).toEqual(['a', 'b', 'c']);
    queue.done();
    expect(queue.busy).toBe(false);
    expect(stops).toBe(0);
  });

  test('oltre il massimo la battuta si scarta', () => {
    const queue = new SpeechQueue(
      () => {},
      () => {},
      1,
    );
    expect(queue.push(line('a'))).toBe(true);
    expect(queue.push(line('b'))).toBe(true);
    expect(queue.push(line('c'))).toBe(false);
    expect(queue.pending).toBe(1);
  });

  test('un dialogo interrompe: la coda si svuota e la sua battuta parte subito', () => {
    const said: string[] = [];
    let stops = 0;
    const queue = new SpeechQueue(
      (l) => said.push(l.key),
      () => stops++,
      3,
    );
    queue.push(line('a'));
    queue.push(line('b'));
    queue.interrupt(line('dialogo'));
    expect(said).toEqual(['a', 'dialogo']);
    expect(stops).toBe(1);
    expect(queue.pending).toBe(0);
  });

  test('clear ferma la battuta in corso e svuota la coda', () => {
    let stops = 0;
    const queue = new SpeechQueue(
      () => {},
      () => stops++,
    );
    queue.push(line('a'));
    queue.push(line('b'));
    queue.clear();
    expect(queue.busy).toBe(false);
    expect(queue.pending).toBe(0);
    expect(stops).toBe(1);
    queue.clear();
    expect(stops).toBe(1);
  });
});
