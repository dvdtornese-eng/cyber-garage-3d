// Il favore di Lina: il divano ha due posti. I biglietti di chi vuole la pausa vanno nel turno giusto.

import type { ActivityDefinition } from '../../contracts';
import type { SortState } from '../../simulation/sort';

const slip = (id: string, bin: 't10' | 't11' | 't12') => ({
  id,
  nameKey: `breakturns.item.${id}`,
  bin,
  look: 'card' as const,
  picture: 'person',
  color: '#f3e7c9',
  whyKey: 'breakturns.why',
});

const setup: Pick<SortState, 'items' | 'bins'> = {
  // In disordine: l'ordine dei turni lo trova chi gioca.
  items: [
    slip('rocco', 't11'),
    slip('ada', 't10'),
    slip('teo', 't12'),
    slip('lina', 't10'),
    slip('amal', 't11'),
  ],
  bins: [
    { id: 't10', picture: 'ten', nameKey: 'breakturns.bin.t10' },
    { id: 't11', picture: 'eleven', nameKey: 'breakturns.bin.t11' },
    { id: 't12', picture: 'twelve', nameKey: 'breakturns.bin.t12' },
  ],
};

export default {
  id: 'break-turns',
  version: 1,
  kind: 'favour',
  subject: 'ideas',
  titleKey: 'breakturns.title',
  summaryKey: 'breakturns.summary',
  learnedKeys: ['breakturns.learned.1', 'breakturns.learned.2'],
  level: 'intro',
  minutes: 3,
  // Il posto lo propone dopo il sì.
  requires: [{ kind: 'favour-offered', favourId: 'il-divano-occupato' }],
  stationId: 'break-turns',
  simulationId: 'sort',
  setup,
  modules: [
    {
      id: 'turni',
      titleKey: 'breakturns.module.title',
      objectiveKey: 'breakturns.module.goal',
      steps: [
        {
          id: 'ordina',
          instructionKey: 'breakturns.step.ordina.task',
          hintKeys: ['breakturns.step.ordina.look'],
          goalId: 'sorted',
          actionTypes: ['put'],
          demo: [
            { kind: 'say', textKey: 'breakturns.step.ordina.look' },
            ...setup.items.map(({ id, bin }) => ({
              kind: 'action' as const,
              action: { type: 'put', item: id, bin },
            })),
            { kind: 'say', textKey: 'breakturns.step.ordina.why' },
          ],
          successKey: 'breakturns.step.ordina.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
