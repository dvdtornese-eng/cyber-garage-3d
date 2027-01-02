import { describe, expect, it } from 'vitest';
import { dialogueKey } from '../../src/dialogue/keys';

describe('tasti del dialogo', () => {
  it('le frecce girano', () => {
    expect(dialogueKey(0, 3, 'ArrowDown')).toEqual({ kind: 'move', index: 1 });
    expect(dialogueKey(2, 3, 'ArrowDown')).toEqual({ kind: 'move', index: 0 });
    expect(dialogueKey(0, 3, 'ArrowUp')).toEqual({ kind: 'move', index: 2 });
  });

  it('Home ed End vanno alle estremità', () => {
    expect(dialogueKey(2, 4, 'Home')).toEqual({ kind: 'move', index: 0 });
    expect(dialogueKey(1, 4, 'End')).toEqual({ kind: 'move', index: 3 });
  });

  it('i numeri scelgono solo le risposte che ci sono', () => {
    expect(dialogueKey(0, 3, '3')).toEqual({ kind: 'choose', index: 2 });
    expect(dialogueKey(0, 3, '4')).toBeNull();
    expect(dialogueKey(0, 9, '9')).toEqual({ kind: 'choose', index: 8 });
    expect(dialogueKey(0, 9, '0')).toBeNull();
  });

  it('Invio e Spazio scelgono la risposta col fuoco', () => {
    expect(dialogueKey(1, 3, 'Enter')).toEqual({ kind: 'choose', index: 1 });
    expect(dialogueKey(2, 3, ' ')).toEqual({ kind: 'choose', index: 2 });
  });

  it('ignora gli altri tasti e le liste vuote', () => {
    expect(dialogueKey(0, 3, 'a')).toBeNull();
    expect(dialogueKey(0, 0, 'ArrowDown')).toBeNull();
    expect(dialogueKey(0, 0, 'Enter')).toBeNull();
  });
});
