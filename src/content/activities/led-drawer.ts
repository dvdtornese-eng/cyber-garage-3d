// Il favore di Ada: un cassetto di LED da rimettere in ordine, per colore e per verso.

import type { ActivityDefinition } from '../../contracts';
import type { SortState } from '../../simulation/sort';

const led = (id: string, bin: 'red' | 'green' | 'yellow', color: string) => ({
  id,
  nameKey: `leddrawer.item.${bin}`,
  bin,
  look: 'led' as const,
  color,
  whyKey: 'leddrawer.why',
});

const setup: Pick<SortState, 'items' | 'bins' | 'turned'> = {
  items: [
    led('a', 'red', '#e4322b'),
    led('b', 'green', '#37c75a'),
    led('c', 'yellow', '#f2c319'),
    led('d', 'green', '#37c75a'),
    led('e', 'red', '#e4322b'),
    led('f', 'yellow', '#f2c319'),
  ],
  bins: [
    { id: 'red', nameKey: 'leddrawer.bin.red' },
    { id: 'green', nameKey: 'leddrawer.bin.green' },
    { id: 'yellow', nameKey: 'leddrawer.bin.yellow' },
  ],
  turned: { b: true, e: true },
};

const put = (item: string, bin: string) => ({ type: 'put', item, bin });

export default {
  id: 'led-drawer',
  version: 1,
  kind: 'favour',
  subject: 'electronics',
  titleKey: 'leddrawer.title',
  summaryKey: 'leddrawer.summary',
  learnedKeys: ['leddrawer.learned.1', 'leddrawer.learned.2'],
  level: 'intro',
  minutes: 3,
  // Si apre quando il favore viene chiesto: finché non c'è il dialogo, il banco non lo propone.
  requires: [{ kind: 'flag', flag: 'favour.led-drawer' }],
  stationId: 'electronics-bench',
  simulationId: 'sort',
  setup,
  modules: [
    {
      id: 'ordina',
      titleKey: 'leddrawer.module.ordina.title',
      objectiveKey: 'leddrawer.module.ordina.goal',
      steps: [
        {
          id: 'colore',
          instructionKey: 'leddrawer.step.colore.task',
          hintKeys: ['leddrawer.step.colore.look'],
          goalId: 'sorted',
          actionTypes: ['put'],
          demo: [
            { kind: 'say', textKey: 'leddrawer.step.colore.look' },
            ...setup.items.map(({ id, bin }) => ({ kind: 'action' as const, action: put(id, bin) })),
            { kind: 'say', textKey: 'leddrawer.step.colore.why' },
          ],
          successKey: 'leddrawer.step.colore.done',
        },
        {
          id: 'verso',
          instructionKey: 'leddrawer.step.verso.task',
          hintKeys: ['leddrawer.step.verso.look'],
          goalId: 'upright',
          actionTypes: ['turn'],
          demo: [
            { kind: 'say', textKey: 'leddrawer.step.verso.look' },
            { kind: 'action', action: { type: 'turn', item: 'b' } },
            { kind: 'action', action: { type: 'turn', item: 'e' } },
            { kind: 'say', textKey: 'leddrawer.step.verso.why' },
          ],
          successKey: 'leddrawer.step.verso.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
