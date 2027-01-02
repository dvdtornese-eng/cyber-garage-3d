import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { OPEN_ALL_CONTENT, unlockedContent, withoutRequires } from '../../src/content/unlock';

/** Vero se nel contenuto resta una regola `requires`, a ogni livello (anche nelle Map). */
function carriesRules(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (value instanceof Map) return [...value.values()].some((item) => carriesRules(item, seen));
  if (Array.isArray(value)) return value.some((item) => carriesRules(item, seen));
  return Object.entries(value).some(([key, item]) => key === 'requires' || carriesRules(item, seen));
}

describe('sblocco dei contenuti', () => {
  it('toglie le regole a ogni livello e lascia il resto com’è', () => {
    const fn = () => 1;
    const map = new Map([['a', 1]]);
    const input = {
      id: 'x',
      requires: [{ kind: 'favour-offered' }],
      when: [{ kind: 'flag' }],
      nested: [{ requires: [{ kind: 'room' }], keep: fn, map }],
    };
    const out = withoutRequires(input);
    expect(out).toEqual({ id: 'x', when: [{ kind: 'flag' }], nested: [{ keep: fn, map }] });
    expect(out.nested[0]!.map).toBe(map);
    expect(input.requires).toHaveLength(1);
  });

  it('con l’interruttore spento restituisce i contenuti com’erano', () => {
    const files = { areas: [{ id: 'a', requires: [{ kind: 'flag' }] }] };
    expect(unlockedContent(files, false)).toBe(files);
  });

  it('con l’interruttore acceso nessun contenuto del gioco porta regole di accesso', () => {
    expect(OPEN_ALL_CONTENT).toBe(true);
    expect(carriesRules(content)).toBe(false);
    expect(content.activities.size).toBeGreaterThan(0);
    expect(content.minigames.size).toBeGreaterThan(0);
  });
});
