import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'energy-meter',
  stationId: 'energy-meter',
  version: 1,
  subject: 'energy',
  titleKey: 'da-dove-arriva-la-corrente.energy-meter.title',
  summaryKey: 'da-dove-arriva-la-corrente.energy-meter.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'meter',
  setup: {
    plugged: [],
    tripped: false,
    everTripped: false,
    hours: 1,
    limit: 3000,
    appliances: [
      {
        id: 'led',
        nome: 'Lampadina LED',
        watts: 10,
      },
      {
        id: 'portatile',
        nome: 'Portatile',
        watts: 50,
      },
      {
        id: 'bollitore',
        nome: 'Bollitore',
        watts: 2000,
      },
      {
        id: 'forno',
        nome: 'Forno',
        watts: 2000,
      },
    ],
  },
  learnedKeys: [
    'da-dove-arriva-la-corrente.energy-meter.learned.1',
    'da-dove-arriva-la-corrente.energy-meter.learned.2',
    'da-dove-arriva-la-corrente.energy-meter.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'da-dove-arriva-la-corrente.energy-meter.module.title',
      objectiveKey: 'da-dove-arriva-la-corrente.energy-meter.objective',
      steps: [
        {
          id: 'luce',
          instructionKey: 'da-dove-arriva-la-corrente.energy-meter.luce.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-meter.luce.hint'],
          goalId: 'lit',
          actionTypes: ['plug', 'unplug', 'reset'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'plug',
                id: 'led',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-meter.luce.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-meter.luce.done',
        },
        {
          id: 'acqua',
          instructionKey: 'da-dove-arriva-la-corrente.energy-meter.acqua.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-meter.acqua.hint'],
          goalId: 'boil',
          actionTypes: ['plug', 'unplug', 'reset'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'plug',
                id: 'bollitore',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-meter.acqua.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-meter.acqua.done',
        },
        {
          id: 'salta',
          instructionKey: 'da-dove-arriva-la-corrente.energy-meter.salta.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-meter.salta.hint'],
          goalId: 'tripped',
          actionTypes: ['plug', 'unplug', 'reset'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'plug',
                id: 'forno',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-meter.salta.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-meter.salta.done',
        },
        {
          id: 'riarma',
          instructionKey: 'da-dove-arriva-la-corrente.energy-meter.riarma.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-meter.riarma.hint'],
          goalId: 'restored',
          actionTypes: ['reset', 'unplug'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'unplug',
                id: 'forno',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'reset',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-meter.riarma.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-meter.riarma.done',
        },
        {
          id: 'pari',
          instructionKey: 'da-dove-arriva-la-corrente.energy-meter.pari.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-meter.pari.hint'],
          goalId: 'equal',
          actionTypes: ['hours'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'hours',
                value: 10,
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-meter.pari.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-meter.pari.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
