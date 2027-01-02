import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'virtual-eyes',
  stationId: 'eye-cameras',
  version: 1,
  subject: 'virtual',
  titleKey: 'mondi-che-stanno-in-piedi.virtual-eyes.title',
  summaryKey: 'mondi-che-stanno-in-piedi.virtual-eyes.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'stereo',
  setup: {
    view: 'both',
    eyes: [],
    picked: '',
    sep: 63,
    sawFlat: false,
    objects: [
      {
        id: 'cubo',
        nome: 'Cubo',
        distance: 1,
      },
      {
        id: 'sfera',
        nome: 'Sfera',
        distance: 2,
      },
      {
        id: 'cono',
        nome: 'Cono',
        distance: 4,
      },
    ],
  },
  learnedKeys: [
    'mondi-che-stanno-in-piedi.virtual-eyes.learned.1',
    'mondi-che-stanno-in-piedi.virtual-eyes.learned.2',
    'mondi-che-stanno-in-piedi.virtual-eyes.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'mondi-che-stanno-in-piedi.virtual-eyes.module.title',
      objectiveKey: 'mondi-che-stanno-in-piedi.virtual-eyes.objective',
      steps: [
        {
          id: 'guarda',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-eyes.guarda.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-eyes.guarda.hint'],
          goalId: 'looked',
          actionTypes: ['eye'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'eye',
                value: 'left',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'eye',
                value: 'right',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-eyes.guarda.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-eyes.guarda.done',
        },
        {
          id: 'vicino',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-eyes.vicino.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-eyes.vicino.hint'],
          goalId: 'nearest',
          actionTypes: ['pick', 'eye'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'pick',
                id: 'cubo',
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-eyes.vicino.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-eyes.vicino.done',
        },
        {
          id: 'piatto',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-eyes.piatto.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-eyes.piatto.hint'],
          goalId: 'flat',
          actionTypes: ['separation'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'separation',
                value: 0,
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-eyes.piatto.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-eyes.piatto.done',
        },
        {
          id: 'rilievo',
          instructionKey: 'mondi-che-stanno-in-piedi.virtual-eyes.rilievo.task',
          hintKeys: ['mondi-che-stanno-in-piedi.virtual-eyes.rilievo.hint'],
          goalId: 'depth',
          actionTypes: ['separation'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'separation',
                value: 63,
              },
            },
            {
              kind: 'say',
              textKey: 'mondi-che-stanno-in-piedi.virtual-eyes.rilievo.why',
            },
          ],
          successKey: 'mondi-che-stanno-in-piedi.virtual-eyes.rilievo.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
