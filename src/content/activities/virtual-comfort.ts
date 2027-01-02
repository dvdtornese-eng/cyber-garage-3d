import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'vr-ring',
  id: 'virtual-comfort',
  version: 1,
  subject: 'virtual',
  titleKey: 'mondi-che-stanno-in-piedi.virtual-comfort.title',
  summaryKey: 'mondi-che-stanno-in-piedi.virtual-comfort.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'decide',
  setup: {
    look: 'dizzy',
    mood: 'start',
    readings: [
      {
        id: 'occhi',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.reading.occhi.name',
        valueKey: 'mondi-che-stanno-in-piedi.virtual-comfort.reading.occhi.value',
      },
      {
        id: 'orecchio',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.reading.orecchio.name',
        valueKey: 'mondi-che-stanno-in-piedi.virtual-comfort.reading.orecchio.value',
      },
      {
        id: 'ritardo',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.reading.ritardo.name',
        valueKey: 'mondi-che-stanno-in-piedi.virtual-comfort.reading.ritardo.value',
      },
    ],
    choices: [
      {
        id: 'insisto',
        mood: 'insisto',
        right: false,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.insisto.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.insisto.result',
      },
      {
        id: 'correre',
        mood: 'correre',
        right: false,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.correre.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.correre.result',
      },
      {
        id: 'salti',
        mood: 'salti',
        right: true,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.salti.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.salti.result',
      },
      {
        id: 'scuoti',
        mood: 'scuoti',
        right: false,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.scuoti.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-comfort.choice.scuoti.result',
      },
    ],
  },
  learnedKeys: [
    'mondi-che-stanno-in-piedi.virtual-comfort.learned.1',
    'mondi-che-stanno-in-piedi.virtual-comfort.learned.2',
    'mondi-che-stanno-in-piedi.virtual-comfort.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'mondi-che-stanno-in-piedi.virtual-comfort.module.title',
      objectiveKey: 'mondi-che-stanno-in-piedi.virtual-comfort.objective',
      steps: [
        {
          id: 'occhi',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-comfort.occhi.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-comfort.occhi.hint'],
          goalId: 'read',
          goalParams: {
            id: 'occhi',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'occhi',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-comfort.occhi.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-comfort.occhi.done',
        },
        {
          id: 'orecchio',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-comfort.orecchio.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-comfort.orecchio.hint'],
          goalId: 'read',
          goalParams: {
            id: 'orecchio',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'orecchio',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-comfort.orecchio.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-comfort.orecchio.done',
        },
        {
          id: 'ritardo',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-comfort.ritardo.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-comfort.ritardo.hint'],
          goalId: 'read',
          goalParams: {
            id: 'ritardo',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'ritardo',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-comfort.ritardo.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-comfort.ritardo.done',
        },
        {
          id: 'decidi',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-comfort.decidi.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-comfort.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'salti',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-comfort.decidi.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-comfort.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
