import { describe, expect, it } from 'vitest';
import texts from '../../src/content/texts/it/npcs';
import { lineFor } from '../../src/npc/logic/social';

const HINTS = [
  'npc.nives.hello.4',
  'npc.amal.hello.3',
  'npc.rocco.hello.3',
  'npc.miro-rete.hello.3',
  'npc.lina.hello.4',
  'npc.teo.hello.4',
];

describe('gli accenni ai giochi nascosti', () => {
  it('ognuno viene detto salutando: senza buchi nei numeri delle battute', () => {
    const has = (key: string) => key in texts;
    for (const hint of HINTS) {
      const base = hint.slice(0, hint.lastIndexOf('.'));
      const said = Array.from({ length: 8 }, (_, turn) => lineFor(has, base, turn));
      expect(said).toContain(hint);
    }
  });
});
