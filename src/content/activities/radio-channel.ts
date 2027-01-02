import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'antenna-rack',
  id: 'radio-channel',
  version: 1,
  subject: 'radio',
  titleKey: 'un-messaggio-nell-aria.radio-channel.title',
  summaryKey: 'un-messaggio-nell-aria.radio-channel.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'decide',
  setup: {
    look: 'channels',
    mood: 'start',
    readings: [
      {
        id: 'uno',
        nameKey: 'un-messaggio-nell-aria.radio-channel.reading.uno.name',
        valueKey: 'un-messaggio-nell-aria.radio-channel.reading.uno.value',
      },
      {
        id: 'sei',
        nameKey: 'un-messaggio-nell-aria.radio-channel.reading.sei.name',
        valueKey: 'un-messaggio-nell-aria.radio-channel.reading.sei.value',
      },
      {
        id: 'undici',
        nameKey: 'un-messaggio-nell-aria.radio-channel.reading.undici.name',
        valueKey: 'un-messaggio-nell-aria.radio-channel.reading.undici.value',
      },
    ],
    choices: [
      {
        id: 'c1',
        mood: 'c1',
        right: false,
        nameKey: 'un-messaggio-nell-aria.radio-channel.choice.c1.name',
        resultKey: 'un-messaggio-nell-aria.radio-channel.choice.c1.result',
      },
      {
        id: 'c6',
        mood: 'c6',
        right: false,
        nameKey: 'un-messaggio-nell-aria.radio-channel.choice.c6.name',
        resultKey: 'un-messaggio-nell-aria.radio-channel.choice.c6.result',
      },
      {
        id: 'c9',
        mood: 'c9',
        right: false,
        nameKey: 'un-messaggio-nell-aria.radio-channel.choice.c9.name',
        resultKey: 'un-messaggio-nell-aria.radio-channel.choice.c9.result',
      },
      {
        id: 'c11',
        mood: 'c11',
        right: true,
        nameKey: 'un-messaggio-nell-aria.radio-channel.choice.c11.name',
        resultKey: 'un-messaggio-nell-aria.radio-channel.choice.c11.result',
      },
    ],
  },
  learnedKeys: [
    'un-messaggio-nell-aria.radio-channel.learned.1',
    'un-messaggio-nell-aria.radio-channel.learned.2',
    'un-messaggio-nell-aria.radio-channel.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'un-messaggio-nell-aria.radio-channel.module.title',
      objectiveKey: 'un-messaggio-nell-aria.radio-channel.objective',
      steps: [
        {
          id: 'uno',
          instructionKey: 'un-messaggio-nell-aria.radio-channel.uno.task',
          hintKeys: ['un-messaggio-nell-aria.radio-channel.uno.hint'],
          goalId: 'read',
          goalParams: {
            id: 'uno',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'uno',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-channel.uno.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-channel.uno.done',
        },
        {
          id: 'sei',
          instructionKey: 'un-messaggio-nell-aria.radio-channel.sei.task',
          hintKeys: ['un-messaggio-nell-aria.radio-channel.sei.hint'],
          goalId: 'read',
          goalParams: {
            id: 'sei',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'sei',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-channel.sei.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-channel.sei.done',
        },
        {
          id: 'undici',
          instructionKey: 'un-messaggio-nell-aria.radio-channel.undici.task',
          hintKeys: ['un-messaggio-nell-aria.radio-channel.undici.hint'],
          goalId: 'read',
          goalParams: {
            id: 'undici',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'undici',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-channel.undici.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-channel.undici.done',
        },
        {
          id: 'decidi',
          instructionKey: 'un-messaggio-nell-aria.radio-channel.decidi.task',
          hintKeys: ['un-messaggio-nell-aria.radio-channel.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'c11',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-channel.decidi.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-channel.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
