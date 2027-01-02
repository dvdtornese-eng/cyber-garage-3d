import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'town',
  id: 'energy-peak',
  version: 1,
  subject: 'energy',
  titleKey: 'da-dove-arriva-la-corrente.energy-peak.title',
  summaryKey: 'da-dove-arriva-la-corrente.energy-peak.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'decide',
  setup: {
    look: 'washing',
    mood: 'start',
    readings: [
      {
        id: 'mezzogiorno',
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.reading.mezzogiorno.name',
        valueKey: 'da-dove-arriva-la-corrente.energy-peak.reading.mezzogiorno.value',
      },
      {
        id: 'sera',
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.reading.sera.name',
        valueKey: 'da-dove-arriva-la-corrente.energy-peak.reading.sera.value',
      },
      {
        id: 'fretta',
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.reading.fretta.name',
        valueKey: 'da-dove-arriva-la-corrente.energy-peak.reading.fretta.value',
      },
    ],
    choices: [
      {
        id: 'subito20',
        mood: 'subito20',
        right: false,
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.choice.subito20.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-peak.choice.subito20.result',
      },
      {
        id: 'batteria',
        mood: 'batteria',
        right: false,
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.choice.batteria.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-peak.choice.batteria.result',
      },
      {
        id: 'sole',
        mood: 'sole',
        right: true,
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.choice.sole.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-peak.choice.sole.result',
      },
      {
        id: 'insieme',
        mood: 'insieme',
        right: false,
        nameKey: 'da-dove-arriva-la-corrente.energy-peak.choice.insieme.name',
        resultKey: 'da-dove-arriva-la-corrente.energy-peak.choice.insieme.result',
      },
    ],
  },
  learnedKeys: [
    'da-dove-arriva-la-corrente.energy-peak.learned.1',
    'da-dove-arriva-la-corrente.energy-peak.learned.2',
    'da-dove-arriva-la-corrente.energy-peak.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'da-dove-arriva-la-corrente.energy-peak.module.title',
      objectiveKey: 'da-dove-arriva-la-corrente.energy-peak.objective',
      steps: [
        {
          id: 'mezzogiorno',
          instructionKey: 'da-dove-arriva-la-corrente.energy-peak.mezzogiorno.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-peak.mezzogiorno.hint'],
          goalId: 'read',
          goalParams: {
            id: 'mezzogiorno',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'mezzogiorno',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-peak.mezzogiorno.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-peak.mezzogiorno.done',
        },
        {
          id: 'sera',
          instructionKey: 'da-dove-arriva-la-corrente.energy-peak.sera.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-peak.sera.hint'],
          goalId: 'read',
          goalParams: {
            id: 'sera',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'sera',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-peak.sera.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-peak.sera.done',
        },
        {
          id: 'fretta',
          instructionKey: 'da-dove-arriva-la-corrente.energy-peak.fretta.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-peak.fretta.hint'],
          goalId: 'read',
          goalParams: {
            id: 'fretta',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'fretta',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-peak.fretta.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-peak.fretta.done',
        },
        {
          id: 'decidi',
          instructionKey: 'da-dove-arriva-la-corrente.energy-peak.decidi.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-peak.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'sole',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-peak.decidi.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-peak.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
