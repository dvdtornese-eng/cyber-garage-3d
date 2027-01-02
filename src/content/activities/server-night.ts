import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'server-night',
  stationId: 'granny',
  version: 1,
  kind: 'trial',
  subject: 'servers',
  titleKey: 'macchine-che-non-dormono.server-night.title',
  summaryKey: 'macchine-che-non-dormono.server-night.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'decide',
  setup: {
    look: 'login',
    mood: 'start',
    readings: [
      {
        id: 'stato',
        nameKey: 'macchine-che-non-dormono.server-night.reading.stato.name',
        valueKey: 'macchine-che-non-dormono.server-night.reading.stato.value',
      },
      {
        id: 'disco',
        nameKey: 'macchine-che-non-dormono.server-night.reading.disco.name',
        valueKey: 'macchine-che-non-dormono.server-night.reading.disco.value',
      },
      {
        id: 'copia',
        nameKey: 'macchine-che-non-dormono.server-night.reading.copia.name',
        valueKey: 'macchine-che-non-dormono.server-night.reading.copia.value',
      },
    ],
    choices: [
      {
        id: 'riavvia',
        mood: 'riavvia',
        right: false,
        nameKey: 'macchine-che-non-dormono.server-night.choice.riavvia.name',
        resultKey: 'macchine-che-non-dormono.server-night.choice.riavvia.result',
      },
      {
        id: 'ripristina',
        mood: 'ripristina',
        right: true,
        nameKey: 'macchine-che-non-dormono.server-night.choice.ripristina.name',
        resultKey: 'macchine-che-non-dormono.server-night.choice.ripristina.result',
      },
      {
        id: 'sovrascrivi',
        mood: 'sovrascrivi',
        right: false,
        nameKey: 'macchine-che-non-dormono.server-night.choice.sovrascrivi.name',
        resultKey: 'macchine-che-non-dormono.server-night.choice.sovrascrivi.result',
      },
      {
        id: 'unica',
        mood: 'unica',
        right: false,
        nameKey: 'macchine-che-non-dormono.server-night.choice.unica.name',
        resultKey: 'macchine-che-non-dormono.server-night.choice.unica.result',
      },
    ],
  },
  learnedKeys: [
    'macchine-che-non-dormono.server-night.learned.1',
    'macchine-che-non-dormono.server-night.learned.2',
    'macchine-che-non-dormono.server-night.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'macchine-che-non-dormono.server-night.module.title',
      objectiveKey: 'macchine-che-non-dormono.server-night.objective',
      steps: [
        {
          id: 'stato',
          instructionKey: 'macchine-che-non-dormono.server-night.stato.task',
          hintKeys: ['macchine-che-non-dormono.server-night.stato.hint'],
          goalId: 'read',
          goalParams: {
            id: 'stato',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'stato',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-night.stato.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-night.stato.done',
        },
        {
          id: 'disco',
          instructionKey: 'macchine-che-non-dormono.server-night.disco.task',
          hintKeys: ['macchine-che-non-dormono.server-night.disco.hint'],
          goalId: 'read',
          goalParams: {
            id: 'disco',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'disco',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-night.disco.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-night.disco.done',
        },
        {
          id: 'copia',
          instructionKey: 'macchine-che-non-dormono.server-night.copia.task',
          hintKeys: ['macchine-che-non-dormono.server-night.copia.hint'],
          goalId: 'read',
          goalParams: {
            id: 'copia',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'copia',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-night.copia.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-night.copia.done',
        },
        {
          id: 'decidi',
          instructionKey: 'macchine-che-non-dormono.server-night.decidi.task',
          hintKeys: ['macchine-che-non-dormono.server-night.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'ripristina',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-night.decidi.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-night.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
