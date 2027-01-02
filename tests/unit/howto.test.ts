import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { HOWTO } from '../../src/content/howto';
import words from '../../src/content/texts/it/howto';

const texts = words as Record<string, string>;

describe('come si gioca', () => {
  it('ogni gioco e ogni attività ha la sua spiegazione: uno scopo, da uno a tre passi, i tasti', () => {
    for (const id of [...content.minigames.keys(), ...content.activities.keys()]) {
      const howto = HOWTO[id];
      expect(howto, id).toBeDefined();
      expect(howto!.steps.length, id).toBeGreaterThanOrEqual(1);
      expect(howto!.steps.length, id).toBeLessThanOrEqual(3);
      for (const part of ['goal', 'now', 'stuck'])
        expect(texts[`how.${id}.${part}`], `${id} ${part}`).toBeTruthy();
      howto!.steps.forEach((_, i) =>
        expect(texts[`how.${id}.${i + 1}`], `${id} passo ${i + 1}`).toBeTruthy(),
      );
      howto!.keys.forEach((_, i) =>
        expect(texts[`how.${id}.key${i + 1}`], `${id} tasto ${i + 1}`).toBeTruthy(),
      );
      for (const level of howto!.news ?? [])
        expect(texts[`how.${id}.new${level}`], `${id} novità`).toBeTruthy();
    }
  });
});
