import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'server-backup',
  stationId: 'cable-board',
  version: 1,
  subject: 'servers',
  titleKey: 'macchine-che-non-dormono.server-backup.title',
  summaryKey: 'macchine-che-non-dormono.server-backup.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'sort',
  setup: {
    bins: [
      {
        id: 'casa',
        picture: 'archive',
        nameKey: 'macchine-che-non-dormono.server-backup.bin.casa',
      },
      {
        id: 'fuori',
        picture: 'shield',
        nameKey: 'macchine-che-non-dormono.server-backup.bin.fuori',
      },
      {
        id: 'no',
        picture: 'bin',
        nameKey: 'macchine-che-non-dormono.server-backup.bin.no',
      },
    ],
    items: [
      {
        id: 'disco',
        picture: 'vault',
        bin: 'casa',
        look: 'card',
        color: '#37a86a',
        nameKey: 'macchine-che-non-dormono.server-backup.item.disco.name',
        whyKey: 'macchine-che-non-dormono.server-backup.item.disco.why',
      },
      {
        id: 'chiavetta',
        picture: 'file',
        bin: 'casa',
        look: 'card',
        color: '#37a86a',
        nameKey: 'macchine-che-non-dormono.server-backup.item.chiavetta.name',
        whyKey: 'macchine-che-non-dormono.server-backup.item.chiavetta.why',
      },
      {
        id: 'amica',
        picture: 'person',
        bin: 'fuori',
        look: 'card',
        color: '#3f7fd1',
        nameKey: 'macchine-che-non-dormono.server-backup.item.amica.name',
        whyKey: 'macchine-che-non-dormono.server-backup.item.amica.why',
      },
      {
        id: 'rete',
        picture: 'links',
        bin: 'fuori',
        look: 'card',
        color: '#3f7fd1',
        nameKey: 'macchine-che-non-dormono.server-backup.item.rete.name',
        whyKey: 'macchine-che-non-dormono.server-backup.item.rete.why',
      },
      {
        id: 'cartella',
        picture: 'archive',
        bin: 'no',
        look: 'card',
        color: '#d1543f',
        nameKey: 'macchine-che-non-dormono.server-backup.item.cartella.name',
        whyKey: 'macchine-che-non-dormono.server-backup.item.cartella.why',
      },
      {
        id: 'specchio',
        picture: 'same',
        bin: 'no',
        look: 'card',
        color: '#d1543f',
        nameKey: 'macchine-che-non-dormono.server-backup.item.specchio.name',
        whyKey: 'macchine-che-non-dormono.server-backup.item.specchio.why',
      },
    ],
    turned: {},
  },
  learnedKeys: [
    'macchine-che-non-dormono.server-backup.learned.1',
    'macchine-che-non-dormono.server-backup.learned.2',
    'macchine-che-non-dormono.server-backup.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'macchine-che-non-dormono.server-backup.module.title',
      objectiveKey: 'macchine-che-non-dormono.server-backup.objective',
      steps: [
        {
          id: 'casa',
          instructionKey: 'macchine-che-non-dormono.server-backup.casa.task',
          hintKeys: ['macchine-che-non-dormono.server-backup.casa.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'casa',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'disco',
                bin: 'casa',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'chiavetta',
                bin: 'casa',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-backup.casa.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-backup.casa.done',
        },
        {
          id: 'fuori',
          instructionKey: 'macchine-che-non-dormono.server-backup.fuori.task',
          hintKeys: ['macchine-che-non-dormono.server-backup.fuori.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'fuori',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'amica',
                bin: 'fuori',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'rete',
                bin: 'fuori',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-backup.fuori.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-backup.fuori.done',
        },
        {
          id: 'no',
          instructionKey: 'macchine-che-non-dormono.server-backup.no.task',
          hintKeys: ['macchine-che-non-dormono.server-backup.no.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'no',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'cartella',
                bin: 'no',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'specchio',
                bin: 'no',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-backup.no.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-backup.no.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
