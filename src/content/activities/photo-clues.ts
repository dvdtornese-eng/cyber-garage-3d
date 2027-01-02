import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'photo-clues',
  version: 1,
  subject: 'forensics',
  titleKey: 'niente-sparisce.photo-clues.title',
  summaryKey: 'niente-sparisce.photo-clues.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'decide',
  setup: {
    look: 'photo',
    mood: 'start',
    readings: [
      {
        id: 'file',
        nameKey: 'niente-sparisce.photo-clues.reading.file.name',
        valueKey: 'niente-sparisce.photo-clues.reading.file.value',
      },
      {
        id: 'muro',
        nameKey: 'niente-sparisce.photo-clues.reading.muro.name',
        valueKey: 'niente-sparisce.photo-clues.reading.muro.value',
      },
      {
        id: 'macchina',
        nameKey: 'niente-sparisce.photo-clues.reading.macchina.name',
        valueKey: 'niente-sparisce.photo-clues.reading.macchina.value',
      },
    ],
    choices: [
      {
        id: 'file17',
        mood: 'file17',
        right: false,
        nameKey: 'niente-sparisce.photo-clues.choice.file17.name',
        resultKey: 'niente-sparisce.photo-clues.choice.file17.result',
      },
      {
        id: 'undici',
        mood: 'undici',
        right: true,
        nameKey: 'niente-sparisce.photo-clues.choice.undici.name',
        resultKey: 'niente-sparisce.photo-clues.choice.undici.result',
      },
      {
        id: 'falsa',
        mood: 'falsa',
        right: false,
        nameKey: 'niente-sparisce.photo-clues.choice.falsa.name',
        resultKey: 'niente-sparisce.photo-clues.choice.falsa.result',
      },
    ],
  },
  stationId: 'light-table',
  learnedKeys: [
    'niente-sparisce.photo-clues.learned.1',
    'niente-sparisce.photo-clues.learned.2',
    'niente-sparisce.photo-clues.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'niente-sparisce.photo-clues.module.title',
      objectiveKey: 'niente-sparisce.photo-clues.objective',
      steps: [
        {
          id: 'file',
          instructionKey: 'niente-sparisce.photo-clues.file.task',
          hintKeys: ['niente-sparisce.photo-clues.file.hint'],
          goalId: 'read',
          goalParams: {
            id: 'file',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'file',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.photo-clues.file.why',
            },
          ],
          successKey: 'niente-sparisce.photo-clues.file.done',
        },
        {
          id: 'muro',
          instructionKey: 'niente-sparisce.photo-clues.muro.task',
          hintKeys: ['niente-sparisce.photo-clues.muro.hint'],
          goalId: 'read',
          goalParams: {
            id: 'muro',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'muro',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.photo-clues.muro.why',
            },
          ],
          successKey: 'niente-sparisce.photo-clues.muro.done',
        },
        {
          id: 'macchina',
          instructionKey: 'niente-sparisce.photo-clues.macchina.task',
          hintKeys: ['niente-sparisce.photo-clues.macchina.hint'],
          goalId: 'read',
          goalParams: {
            id: 'macchina',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'macchina',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.photo-clues.macchina.why',
            },
          ],
          successKey: 'niente-sparisce.photo-clues.macchina.done',
        },
        {
          id: 'decidi',
          instructionKey: 'niente-sparisce.photo-clues.decidi.task',
          hintKeys: ['niente-sparisce.photo-clues.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'undici',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.photo-clues.decidi.why',
            },
          ],
          successKey: 'niente-sparisce.photo-clues.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
