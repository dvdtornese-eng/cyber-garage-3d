import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'visore-appeso',
  id: 'virtual-space',
  version: 1,
  subject: 'virtual',
  titleKey: 'mondi-che-stanno-in-piedi.virtual-space.title',
  summaryKey: 'mondi-che-stanno-in-piedi.virtual-space.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'sort',
  setup: {
    bins: [
      {
        id: 'prima',
        picture: 'hourglass',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.bin.prima',
      },
      {
        id: 'durante',
        picture: 'headset',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.bin.durante',
      },
      {
        id: 'mai',
        picture: 'cross',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.bin.mai',
      },
    ],
    items: [
      {
        id: 'sedia',
        picture: 'chair',
        bin: 'prima',
        look: 'card',
        color: '#37a86a',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.item.sedia.name',
        whyKey: 'mondi-che-stanno-in-piedi.virtual-space.item.sedia.why',
      },
      {
        id: 'bordo',
        picture: 'border',
        bin: 'prima',
        look: 'card',
        color: '#37a86a',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.item.bordo.name',
        whyKey: 'mondi-che-stanno-in-piedi.virtual-space.item.bordo.why',
      },
      {
        id: 'dentro',
        picture: 'inside',
        bin: 'durante',
        look: 'card',
        color: '#3f7fd1',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.item.dentro.name',
        whyKey: 'mondi-che-stanno-in-piedi.virtual-space.item.dentro.why',
      },
      {
        id: 'pausa',
        picture: 'pause',
        bin: 'durante',
        look: 'card',
        color: '#3f7fd1',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.item.pausa.name',
        whyKey: 'mondi-che-stanno-in-piedi.virtual-space.item.pausa.why',
      },
      {
        id: 'tavolo',
        picture: 'table',
        bin: 'mai',
        look: 'card',
        color: '#d1543f',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.item.tavolo.name',
        whyKey: 'mondi-che-stanno-in-piedi.virtual-space.item.tavolo.why',
      },
      {
        id: 'scale',
        picture: 'stairs',
        bin: 'mai',
        look: 'card',
        color: '#d1543f',
        nameKey: 'mondi-che-stanno-in-piedi.virtual-space.item.scale.name',
        whyKey: 'mondi-che-stanno-in-piedi.virtual-space.item.scale.why',
      },
    ],
    turned: {},
  },
  learnedKeys: [
    'mondi-che-stanno-in-piedi.virtual-space.learned.1',
    'mondi-che-stanno-in-piedi.virtual-space.learned.2',
    'mondi-che-stanno-in-piedi.virtual-space.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'mondi-che-stanno-in-piedi.virtual-space.module.title',
      objectiveKey: 'mondi-che-stanno-in-piedi.virtual-space.objective',
      steps: [
        {
          id: 'prima',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-space.prima.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-space.prima.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'prima',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'sedia',
                bin: 'prima',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'bordo',
                bin: 'prima',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-space.prima.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-space.prima.done',
        },
        {
          id: 'durante',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-space.durante.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-space.durante.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'durante',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'dentro',
                bin: 'durante',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'pausa',
                bin: 'durante',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-space.durante.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-space.durante.done',
        },
        {
          id: 'mai',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-space.mai.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-space.mai.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'mai',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'tavolo',
                bin: 'mai',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'scale',
                bin: 'mai',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-space.mai.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-space.mai.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
