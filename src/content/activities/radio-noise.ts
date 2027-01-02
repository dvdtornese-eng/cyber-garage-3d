import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'key-booth',
  id: 'radio-noise',
  version: 1,
  subject: 'radio',
  titleKey: 'un-messaggio-nell-aria.radio-noise.title',
  summaryKey: 'un-messaggio-nell-aria.radio-noise.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'sort',
  setup: {
    bins: [
      {
        id: 'aiuta',
        picture: 'plus',
        nameKey: 'un-messaggio-nell-aria.radio-noise.bin.aiuta',
      },
      {
        id: 'disturba',
        picture: 'noise',
        nameKey: 'un-messaggio-nell-aria.radio-noise.bin.disturba',
      },
      {
        id: 'niente',
        picture: 'equal',
        nameKey: 'un-messaggio-nell-aria.radio-noise.bin.niente',
      },
    ],
    items: [
      {
        id: 'alto',
        picture: 'antenna',
        bin: 'aiuta',
        look: 'card',
        color: '#37a86a',
        nameKey: 'un-messaggio-nell-aria.radio-noise.item.alto.name',
        whyKey: 'un-messaggio-nell-aria.radio-noise.item.alto.why',
      },
      {
        id: 'vicini',
        picture: 'near',
        bin: 'aiuta',
        look: 'card',
        color: '#37a86a',
        nameKey: 'un-messaggio-nell-aria.radio-noise.item.vicini.name',
        whyKey: 'un-messaggio-nell-aria.radio-noise.item.vicini.why',
      },
      {
        id: 'forno',
        picture: 'microwave',
        bin: 'disturba',
        look: 'card',
        color: '#d1543f',
        nameKey: 'un-messaggio-nell-aria.radio-noise.item.forno.name',
        whyKey: 'un-messaggio-nell-aria.radio-noise.item.forno.why',
      },
      {
        id: 'muro',
        picture: 'wall',
        bin: 'disturba',
        look: 'card',
        color: '#d1543f',
        nameKey: 'un-messaggio-nell-aria.radio-noise.item.muro.name',
        whyKey: 'un-messaggio-nell-aria.radio-noise.item.muro.why',
      },
      {
        id: 'colore',
        picture: 'brush',
        bin: 'niente',
        look: 'card',
        color: '#e0a82e',
        nameKey: 'un-messaggio-nell-aria.radio-noise.item.colore.name',
        whyKey: 'un-messaggio-nell-aria.radio-noise.item.colore.why',
      },
      {
        id: 'adesivo',
        picture: 'sticker',
        bin: 'niente',
        look: 'card',
        color: '#e0a82e',
        nameKey: 'un-messaggio-nell-aria.radio-noise.item.adesivo.name',
        whyKey: 'un-messaggio-nell-aria.radio-noise.item.adesivo.why',
      },
    ],
    turned: {},
  },
  learnedKeys: [
    'un-messaggio-nell-aria.radio-noise.learned.1',
    'un-messaggio-nell-aria.radio-noise.learned.2',
    'un-messaggio-nell-aria.radio-noise.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'un-messaggio-nell-aria.radio-noise.module.title',
      objectiveKey: 'un-messaggio-nell-aria.radio-noise.objective',
      steps: [
        {
          id: 'aiuta',
          instructionKey: 'un-messaggio-nell-aria.radio-noise.aiuta.task',
          hintKeys: ['un-messaggio-nell-aria.radio-noise.aiuta.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'aiuta',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'alto',
                bin: 'aiuta',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'vicini',
                bin: 'aiuta',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-noise.aiuta.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-noise.aiuta.done',
        },
        {
          id: 'disturba',
          instructionKey: 'un-messaggio-nell-aria.radio-noise.disturba.task',
          hintKeys: ['un-messaggio-nell-aria.radio-noise.disturba.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'disturba',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'forno',
                bin: 'disturba',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'muro',
                bin: 'disturba',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-noise.disturba.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-noise.disturba.done',
        },
        {
          id: 'niente',
          instructionKey: 'un-messaggio-nell-aria.radio-noise.niente.task',
          hintKeys: ['un-messaggio-nell-aria.radio-noise.niente.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'niente',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'colore',
                bin: 'niente',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'adesivo',
                bin: 'niente',
              },
            },
            {
              kind: 'say',
              textKey: 'un-messaggio-nell-aria.radio-noise.niente.why',
            },
          ],
          successKey: 'un-messaggio-nell-aria.radio-noise.niente.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
