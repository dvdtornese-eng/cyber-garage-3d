import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'virtual-room',
  stationId: 'vr-ring',
  version: 1,
  kind: 'trial',
  subject: 'virtual',
  titleKey: 'mondi-che-stanno-in-piedi.virtual-room.title',
  summaryKey: 'mondi-che-stanno-in-piedi.virtual-room.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'decide',
  setup: {
    look: 'holiday',
    mood: 'start',
    readings: [
      {
        id: 'sara',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.reading.sara.name',
        valueKey: 'mondi-che-stanno-in-piedi.virtual-room.reading.sara.value',
      },
      {
        id: 'nico',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.reading.nico.name',
        valueKey: 'mondi-che-stanno-in-piedi.virtual-room.reading.nico.value',
      },
      {
        id: 'ale',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.reading.ale.name',
        valueKey: 'mondi-che-stanno-in-piedi.virtual-room.reading.ale.value',
      },
    ],
    choices: [
      {
        id: 'cammina',
        mood: 'cammina',
        right: false,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.cammina.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.cammina.result',
      },
      {
        id: 'alto',
        mood: 'alto',
        right: false,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.alto.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.alto.result',
      },
      {
        id: 'tutti',
        mood: 'tutti',
        right: true,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.tutti.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.tutti.result',
      },
      {
        id: 'veloce',
        mood: 'veloce',
        right: false,
        nameKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.veloce.name',
        resultKey: 'mondi-che-stanno-in-piedi.virtual-room.choice.veloce.result',
      },
    ],
  },
  learnedKeys: [
    'mondi-che-stanno-in-piedi.virtual-room.learned.1',
    'mondi-che-stanno-in-piedi.virtual-room.learned.2',
    'mondi-che-stanno-in-piedi.virtual-room.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'mondi-che-stanno-in-piedi.virtual-room.module.title',
      objectiveKey: 'mondi-che-stanno-in-piedi.virtual-room.objective',
      steps: [
        {
          id: 'sara',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-room.sara.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-room.sara.hint'],
          goalId: 'read',
          goalParams: {
            id: 'sara',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'sara',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-room.sara.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-room.sara.done',
        },
        {
          id: 'nico',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-room.nico.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-room.nico.hint'],
          goalId: 'read',
          goalParams: {
            id: 'nico',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'nico',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-room.nico.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-room.nico.done',
        },
        {
          id: 'ale',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-room.ale.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-room.ale.hint'],
          goalId: 'read',
          goalParams: {
            id: 'ale',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'ale',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-room.ale.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-room.ale.done',
        },
        {
          id: 'decidi',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-room.decidi.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-room.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'tutti',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-room.decidi.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-room.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
