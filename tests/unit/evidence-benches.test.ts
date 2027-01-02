import { describe, expect, it } from 'vitest';
import { hasEvidence } from '../../src/activities/decide/evidence';
import { ICON_NAMES } from '../../src/activities/icons';
import { layout } from '../../src/activities/lock/scene';
import { filed } from '../../src/activities/sort/cards';
import { content } from '../../src/content';
import type { DecideState } from '../../src/simulation/decide';
import type { SortState } from '../../src/simulation/sort';

const all = [...content.activities.values()];

describe('i banchi con le cose vere', () => {
  it('ogni attività con un suo banco ha il nome della spia', () => {
    for (const activity of all.filter(({ simulationId }) =>
      ['decide', 'sort', 'lock', 'copy'].includes(simulationId),
    ))
      for (const module of activity.modules)
        expect(content.texts.has(`${activity.id}.lamp.${module.id}`), `${activity.id}.${module.id}`).toBe(
          true,
        );
  });

  it('chi decide davanti a una cosa la vede: mai uno schermo con sole scritte', () => {
    const drawn = new Set(['plant', 'hook', 'plan', 'bag']);
    for (const activity of all.filter(({ simulationId }) => simulationId === 'decide')) {
      const { look } = activity.setup as unknown as DecideState;
      expect(hasEvidence(look) || drawn.has(look), `${activity.id}: ${look}`).toBe(true);
    }
  });

  it('i biglietti e i loro cassetti hanno un disegno che esiste', () => {
    for (const activity of all.filter(({ simulationId }) => simulationId === 'sort')) {
      const { items, bins } = activity.setup as unknown as SortState;
      if (items.some((item) => item.look !== 'card')) continue;
      for (const { id, picture } of [...items, ...bins])
        expect(ICON_NAMES, `${activity.id}: ${id}`).toContain(picture?.split(':')[0]);
    }
  });

  it('tre biglietti in un cassetto restano dentro', () => {
    for (const bins of [3, 4]) {
      const width = 6 / bins - 0.14;
      for (const n of [0, 1, 2]) expect(Math.abs(filed(n, 3, width)) + 0.31).toBeLessThan(width / 2);
    }
  });

  it('da tre a quindici rulli, tutti in righe piene', () => {
    for (const wheels of [3, 6, 9, 12, 15]) {
      const { rows, columns } = layout(wheels);
      expect(rows * columns).toBe(wheels);
      expect(rows).toBeLessThanOrEqual(3);
      expect(Number.isInteger(columns)).toBe(true);
    }
  });
});
