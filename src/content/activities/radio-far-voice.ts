import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'dish',
  id: 'radio-far-voice',
  version: 1,
  kind: 'trial',
  subject: 'radio',
  titleKey: 'un-messaggio-nell-aria.radio-far-voice.title',
  summaryKey: 'un-messaggio-nell-aria.radio-far-voice.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'decide',
  setup: {
    look: 'reception',
    mood: 'start',
    readings: [
      {
        id: 'manopola',
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.reading.manopola.name',
        valueKey: 'un-messaggio-nell-aria.radio-far-voice.reading.manopola.value',
      },
      {
        id: 'antenna',
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.reading.antenna.name',
        valueKey: 'un-messaggio-nell-aria.radio-far-voice.reading.antenna.value',
      },
      {
        id: 'lampada',
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.reading.lampada.name',
        valueKey: 'un-messaggio-nell-aria.radio-far-voice.reading.lampada.value',
      },
    ],
    choices: [
      {
        id: 'volume',
        mood: 'volume',
        right: false,
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.choice.volume.name',
        resultKey: 'un-messaggio-nell-aria.radio-far-voice.choice.volume.result',
      },
      {
        id: 'frequenza',
        mood: 'frequenza',
        right: false,
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.choice.frequenza.name',
        resultKey: 'un-messaggio-nell-aria.radio-far-voice.choice.frequenza.result',
      },
      {
        id: 'sistemo',
        mood: 'sistemo',
        right: true,
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.choice.sistemo.name',
        resultKey: 'un-messaggio-nell-aria.radio-far-voice.choice.sistemo.result',
      },
      {
        id: 'parlo',
        mood: 'parlo',
        right: false,
        nameKey: 'un-messaggio-nell-aria.radio-far-voice.choice.parlo.name',
        resultKey: 'un-messaggio-nell-aria.radio-far-voice.choice.parlo.result',
      },
    ],
  },
  learnedKeys: [
    'un-messaggio-nell-aria.radio-far-voice.learned.1',
    'un-messaggio-nell-aria.radio-far-voice.learned.2',
    'un-messaggio-nell-aria.radio-far-voice.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'un-messaggio-nell-aria.radio-far-voice.module.title',
      objectiveKey: 'un-messaggio-nell-aria.radio-far-voice.objective',
      steps: [
        {
          id: 'manopola',
          instructionKey: 'un-messaggio-nell-aria.radio-far-voice.manopola.task',
          hintKeys: ['un-messaggio-nell-aria.radio-far-voice.manopola.hint'],
          goalId: 'read',
          goalParams: {
            id: 'manopola',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'manopola',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-far-voice.manopola.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-far-voice.manopola.done',
        },
        {
          id: 'antenna',
          instructionKey: 'un-messaggio-nell-aria.radio-far-voice.antenna.task',
          hintKeys: ['un-messaggio-nell-aria.radio-far-voice.antenna.hint'],
          goalId: 'read',
          goalParams: {
            id: 'antenna',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'antenna',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-far-voice.antenna.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-far-voice.antenna.done',
        },
        {
          id: 'lampada',
          instructionKey: 'un-messaggio-nell-aria.radio-far-voice.lampada.task',
          hintKeys: ['un-messaggio-nell-aria.radio-far-voice.lampada.hint'],
          goalId: 'read',
          goalParams: {
            id: 'lampada',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'lampada',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-far-voice.lampada.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-far-voice.lampada.done',
        },
        {
          id: 'decidi',
          instructionKey: 'un-messaggio-nell-aria.radio-far-voice.decidi.task',
          hintKeys: ['un-messaggio-nell-aria.radio-far-voice.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'sistemo',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-far-voice.decidi.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-far-voice.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
