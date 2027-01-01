import { describe, expect, it } from 'vitest';
import { leggi, TIPI } from '../../scripts/catalogo.mjs';
import { content } from '../../src/content';
import type { ActivityKind } from '../../src/contracts';

const voci = leggi();
/** Le attività fatte apposta per un favore non hanno una riga: la riga è quella del favore. */
const TIPO: Record<ActivityKind, string | null> = {
  guided: 'guidata',
  case: 'caso',
  trial: 'prova',
  cross: 'sfida',
  favour: null,
};

/** Ciò che il gioco contiene davvero, con lo stesso tipo e lo stesso id del catalogo. */
const scritti = [
  ...[...content.activities.values()].map(({ id, kind }) => ({ id, tipo: TIPO[kind ?? 'guided'] })),
  ...(
    [
      ['corso', content.courses],
      ['oggetto', content.objects],
      ['favore', content.favours],
      ['scoperta', content.discoveries],
      ['gioco', content.minigames],
    ] as const
  ).flatMap(([tipo, map]) => [...map.keys()].map((id) => ({ id, tipo }))),
]
  .filter(({ tipo }) => tipo !== null)
  .map(({ id, tipo }) => `${tipo} ${id}`);
const righe = voci.map(({ tipo, id }) => `${tipo} ${id}`);

describe('catalogo dei contenuti', () => {
  it('ha righe complete, con tipi noti e senza doppioni', () => {
    for (const voce of voci) {
      expect(Object.values(voce).every(Boolean), voce.id).toBe(true);
      expect(TIPI, voce.id).toContain(voce.tipo);
    }
    for (const key of ['id', 'nome'] as const)
      expect(voci.map((voce) => voce[key]).filter((value, i, all) => all.indexOf(value) !== i)).toEqual([]);
  });

  it('ha una riga per ogni contenuto del gioco', () => {
    expect(scritti.filter((voce) => !righe.includes(voce))).toEqual([]);
  });

  it('non elenca nulla che nel gioco non ci sia', () => {
    expect(righe.filter((voce) => !scritti.includes(voce))).toEqual([]);
  });
});
