import { describe, expect, it } from 'vitest';
import { CARD, seat } from '../../src/activities/sort/scene';
import turns from '../../src/content/activities/break-turns';

describe('i biglietti nei cassetti', () => {
  it('non si coprono e restano dentro: l’orario si legge per intero', () => {
    const { items, bins } = turns.setup;
    for (const bin of bins) {
      const total = items.filter((item) => item.bin === bin.id).length;
      const at = Array.from({ length: total }, (_, n) => seat('card', n, total));
      for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(CARD.width);
      // Il cassetto è largo 1,7, con le sponde da 0,08.
      for (const x of at) expect(Math.abs(x) + CARD.width / 2).toBeLessThanOrEqual(0.77);
    }
  });
});
