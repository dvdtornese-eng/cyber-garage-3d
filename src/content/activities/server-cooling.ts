import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'dischi-armadio',
  id: 'server-cooling',
  version: 1,
  subject: 'servers',
  titleKey: 'macchine-che-non-dormono.server-cooling.title',
  summaryKey: 'macchine-che-non-dormono.server-cooling.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'decide',
  setup: {
    look: 'airflow',
    mood: 'start',
    readings: [
      {
        id: 'davanti',
        nameKey: 'macchine-che-non-dormono.server-cooling.reading.davanti.name',
        valueKey: 'macchine-che-non-dormono.server-cooling.reading.davanti.value',
      },
      {
        id: 'dietro',
        nameKey: 'macchine-che-non-dormono.server-cooling.reading.dietro.name',
        valueKey: 'macchine-che-non-dormono.server-cooling.reading.dietro.value',
      },
      {
        id: 'vuoto',
        nameKey: 'macchine-che-non-dormono.server-cooling.reading.vuoto.name',
        valueKey: 'macchine-che-non-dormono.server-cooling.reading.vuoto.value',
      },
    ],
    choices: [
      {
        id: 'pannello',
        mood: 'pannello',
        right: true,
        nameKey: 'macchine-che-non-dormono.server-cooling.choice.pannello.name',
        resultKey: 'macchine-che-non-dormono.server-cooling.choice.pannello.result',
      },
      {
        id: 'porta',
        mood: 'porta',
        right: false,
        nameKey: 'macchine-che-non-dormono.server-cooling.choice.porta.name',
        resultKey: 'macchine-che-non-dormono.server-cooling.choice.porta.result',
      },
      {
        id: 'ventola',
        mood: 'ventola',
        right: false,
        nameKey: 'macchine-che-non-dormono.server-cooling.choice.ventola.name',
        resultKey: 'macchine-che-non-dormono.server-cooling.choice.ventola.result',
      },
      {
        id: 'coperta',
        mood: 'coperta',
        right: false,
        nameKey: 'macchine-che-non-dormono.server-cooling.choice.coperta.name',
        resultKey: 'macchine-che-non-dormono.server-cooling.choice.coperta.result',
      },
    ],
  },
  learnedKeys: [
    'macchine-che-non-dormono.server-cooling.learned.1',
    'macchine-che-non-dormono.server-cooling.learned.2',
    'macchine-che-non-dormono.server-cooling.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'macchine-che-non-dormono.server-cooling.module.title',
      objectiveKey: 'macchine-che-non-dormono.server-cooling.objective',
      steps: [
        {
          id: 'davanti',
          instructionKey: 'macchine-che-non-dormono.server-cooling.davanti.task',
          hintKeys: ['macchine-che-non-dormono.server-cooling.davanti.hint'],
          goalId: 'read',
          goalParams: {
            id: 'davanti',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'davanti',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-cooling.davanti.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-cooling.davanti.done',
        },
        {
          id: 'dietro',
          instructionKey: 'macchine-che-non-dormono.server-cooling.dietro.task',
          hintKeys: ['macchine-che-non-dormono.server-cooling.dietro.hint'],
          goalId: 'read',
          goalParams: {
            id: 'dietro',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'dietro',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-cooling.dietro.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-cooling.dietro.done',
        },
        {
          id: 'vuoto',
          instructionKey: 'macchine-che-non-dormono.server-cooling.vuoto.task',
          hintKeys: ['macchine-che-non-dormono.server-cooling.vuoto.hint'],
          goalId: 'read',
          goalParams: {
            id: 'vuoto',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'vuoto',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-cooling.vuoto.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-cooling.vuoto.done',
        },
        {
          id: 'decidi',
          instructionKey: 'macchine-che-non-dormono.server-cooling.decidi.task',
          hintKeys: ['macchine-che-non-dormono.server-cooling.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'pannello',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-cooling.decidi.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-cooling.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
