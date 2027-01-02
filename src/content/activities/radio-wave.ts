import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'radio-wave',
  stationId: 'radio-scope',
  version: 1,
  subject: 'radio',
  titleKey: 'un-messaggio-nell-aria.radio-wave.title',
  summaryKey: 'un-messaggio-nell-aria.radio-wave.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'wave',
  setup: {
    on: false,
    freq: 2,
    amp: 1,
    distance: 1,
    receiver: 2,
  },
  learnedKeys: [
    'un-messaggio-nell-aria.radio-wave.learned.1',
    'un-messaggio-nell-aria.radio-wave.learned.2',
    'un-messaggio-nell-aria.radio-wave.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'un-messaggio-nell-aria.radio-wave.module.title',
      objectiveKey: 'un-messaggio-nell-aria.radio-wave.objective',
      steps: [
        {
          id: 'accendi',
          instructionKey: 'un-messaggio-nell-aria.radio-wave.accendi.task',
          hintKeys: ['un-messaggio-nell-aria.radio-wave.accendi.hint'],
          goalId: 'on',
          actionTypes: ['power'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'power',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-wave.accendi.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-wave.accendi.done',
        },
        {
          id: 'fitta',
          instructionKey: 'un-messaggio-nell-aria.radio-wave.fitta.task',
          hintKeys: ['un-messaggio-nell-aria.radio-wave.fitta.hint'],
          goalId: 'freq',
          actionTypes: ['freq'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'freq',
                value: 4,
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-wave.fitta.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-wave.fitta.done',
        },
        {
          id: 'sintonizza',
          instructionKey: 'un-messaggio-nell-aria.radio-wave.sintonizza.task',
          hintKeys: ['un-messaggio-nell-aria.radio-wave.sintonizza.hint'],
          goalId: 'tuned',
          actionTypes: ['tune'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'tune',
                value: 4,
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-wave.sintonizza.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-wave.sintonizza.done',
        },
        {
          id: 'lontano',
          instructionKey: 'un-messaggio-nell-aria.radio-wave.lontano.task',
          hintKeys: ['un-messaggio-nell-aria.radio-wave.lontano.hint'],
          goalId: 'away',
          actionTypes: ['distance'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'distance',
                value: 3,
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-wave.lontano.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-wave.lontano.done',
        },
        {
          id: 'forza',
          instructionKey: 'un-messaggio-nell-aria.radio-wave.forza.task',
          hintKeys: ['un-messaggio-nell-aria.radio-wave.forza.hint'],
          goalId: 'heard',
          actionTypes: ['amp'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'amp',
                value: 3,
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-wave.forza.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-wave.forza.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
