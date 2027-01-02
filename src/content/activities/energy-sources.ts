import type { ActivityDefinition } from '../../contracts';

export default {
  stationId: 'batteries',
  id: 'energy-sources',
  version: 1,
  subject: 'energy',
  titleKey: 'da-dove-arriva-la-corrente.energy-sources.title',
  summaryKey: 'da-dove-arriva-la-corrente.energy-sources.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'sort',
  setup: {
    bins: [
      {
        id: 'fa',
        picture: 'bolt',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.bin.fa',
      },
      {
        id: 'tiene',
        picture: 'battery',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.bin.tiene',
      },
      {
        id: 'usa',
        picture: 'plug',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.bin.usa',
      },
    ],
    items: [
      {
        id: 'pannello',
        picture: 'panel',
        bin: 'fa',
        look: 'card',
        color: '#e0a82e',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.item.pannello.name',
        whyKey: 'da-dove-arriva-la-corrente.energy-sources.item.pannello.why',
      },
      {
        id: 'pala',
        picture: 'turbine',
        bin: 'fa',
        look: 'card',
        color: '#e0a82e',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.item.pala.name',
        whyKey: 'da-dove-arriva-la-corrente.energy-sources.item.pala.why',
      },
      {
        id: 'batteria',
        picture: 'battery',
        bin: 'tiene',
        look: 'card',
        color: '#37a86a',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.item.batteria.name',
        whyKey: 'da-dove-arriva-la-corrente.energy-sources.item.batteria.why',
      },
      {
        id: 'volano',
        picture: 'flywheel',
        bin: 'tiene',
        look: 'card',
        color: '#37a86a',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.item.volano.name',
        whyKey: 'da-dove-arriva-la-corrente.energy-sources.item.volano.why',
      },
      {
        id: 'bollitore',
        picture: 'kettle',
        bin: 'usa',
        look: 'card',
        color: '#3f7fd1',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.item.bollitore.name',
        whyKey: 'da-dove-arriva-la-corrente.energy-sources.item.bollitore.why',
      },
      {
        id: 'lampada',
        picture: 'bulb',
        bin: 'usa',
        look: 'card',
        color: '#3f7fd1',
        nameKey: 'da-dove-arriva-la-corrente.energy-sources.item.lampada.name',
        whyKey: 'da-dove-arriva-la-corrente.energy-sources.item.lampada.why',
      },
    ],
    turned: {},
  },
  learnedKeys: [
    'da-dove-arriva-la-corrente.energy-sources.learned.1',
    'da-dove-arriva-la-corrente.energy-sources.learned.2',
    'da-dove-arriva-la-corrente.energy-sources.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'da-dove-arriva-la-corrente.energy-sources.module.title',
      objectiveKey: 'da-dove-arriva-la-corrente.energy-sources.objective',
      steps: [
        {
          id: 'fa',
          instructionKey: 'da-dove-arriva-la-corrente.energy-sources.fa.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-sources.fa.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'fa',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'pannello',
                bin: 'fa',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'pala',
                bin: 'fa',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-sources.fa.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-sources.fa.done',
        },
        {
          id: 'tiene',
          instructionKey: 'da-dove-arriva-la-corrente.energy-sources.tiene.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-sources.tiene.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'tiene',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'batteria',
                bin: 'tiene',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'volano',
                bin: 'tiene',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-sources.tiene.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-sources.tiene.done',
        },
        {
          id: 'usa',
          instructionKey: 'da-dove-arriva-la-corrente.energy-sources.usa.task',
          hintKeys: ['da-dove-arriva-la-corrente.energy-sources.usa.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'usa',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'bollitore',
                bin: 'usa',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'lampada',
                bin: 'usa',
              },
            },
            {
              kind: 'say',
              textKey: 'da-dove-arriva-la-corrente.energy-sources.usa.why',
            },
          ],
          successKey: 'da-dove-arriva-la-corrente.energy-sources.usa.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
