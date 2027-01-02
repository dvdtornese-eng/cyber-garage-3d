import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'flywheel',
  id: 'energy-blackout',
  version: 1,
  kind: 'trial',
  subject: 'energy',
  titleKey: 'da-dove-arriva-la-corrente.energy-blackout.title',
  summaryKey: 'da-dove-arriva-la-corrente.energy-blackout.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'decide',
  setup: {
    look: 'blackout',
    mood: 'start',
    readings: [
      {
        id: 'scorta',
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.reading.scorta.name',
        valueKey: 'da-dove-arriva-la-corrente.energy-blackout.reading.scorta.value',
      },
      {
        id: 'durata',
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.reading.durata.name',
        valueKey: 'da-dove-arriva-la-corrente.energy-blackout.reading.durata.value',
      },
      {
        id: 'consumi',
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.reading.consumi.name',
        valueKey: 'da-dove-arriva-la-corrente.energy-blackout.reading.consumi.value',
      },
    ],
    choices: [
      {
        id: 'tutto',
        mood: 'tutto',
        right: false,
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.tutto.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.tutto.result',
      },
      {
        id: 'necessario',
        mood: 'necessario',
        right: true,
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.necessario.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.necessario.result',
      },
      {
        id: 'buio',
        mood: 'buio',
        right: false,
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.buio.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.buio.result',
      },
      {
        id: 'forno',
        mood: 'forno',
        right: false,
        nameKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.forno.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-blackout.choice.forno.result',
      },
    ],
  },
  learnedKeys: [
    'da-dove-arriva-la-corrente.energy-blackout.learned.1',
    'da-dove-arriva-la-corrente.energy-blackout.learned.2',
    'da-dove-arriva-la-corrente.energy-blackout.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'da-dove-arriva-la-corrente.energy-blackout.module.title',
      objectiveKey: 'da-dove-arriva-la-corrente.energy-blackout.objective',
      steps: [
        {
          id: 'scorta',
          instructionKey: 'da-dove-arriva-la-corrente.energy-blackout.scorta.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-blackout.scorta.hint'],
          goalId: 'read',
          goalParams: {
            id: 'scorta',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'scorta',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-blackout.scorta.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-blackout.scorta.done',
        },
        {
          id: 'durata',
          instructionKey: 'da-dove-arriva-la-corrente.energy-blackout.durata.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-blackout.durata.hint'],
          goalId: 'read',
          goalParams: {
            id: 'durata',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'durata',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-blackout.durata.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-blackout.durata.done',
        },
        {
          id: 'consumi',
          instructionKey: 'da-dove-arriva-la-corrente.energy-blackout.consumi.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-blackout.consumi.hint'],
          goalId: 'read',
          goalParams: {
            id: 'consumi',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'consumi',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-blackout.consumi.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-blackout.consumi.done',
        },
        {
          id: 'decidi',
          instructionKey: 'da-dove-arriva-la-corrente.energy-blackout.decidi.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-blackout.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'necessario',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-blackout.decidi.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-blackout.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
