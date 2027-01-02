import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'what-vanishes-first',
  version: 1,
  subject: 'forensics',
  titleKey: 'niente-sparisce.what-vanishes-first.title',
  summaryKey: 'niente-sparisce.what-vanishes-first.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'sort',
  setup: {
    items: [
      {
        id: 'programmi',
        bin: 'subito',
        look: 'card',
        color: '#f0c9b8',
        nameKey: 'niente-sparisce.what-vanishes-first.item.programmi.name',
        whyKey: 'niente-sparisce.what-vanishes-first.item.programmi.why',
      },
      {
        id: 'rete',
        bin: 'subito',
        look: 'card',
        color: '#f0c9b8',
        nameKey: 'niente-sparisce.what-vanishes-first.item.rete.name',
        whyKey: 'niente-sparisce.what-vanishes-first.item.rete.why',
      },
      {
        id: 'file',
        bin: 'dopo',
        look: 'card',
        color: '#f3e7c9',
        nameKey: 'niente-sparisce.what-vanishes-first.item.file.name',
        whyKey: 'niente-sparisce.what-vanishes-first.item.file.why',
      },
      {
        id: 'foto',
        bin: 'dopo',
        look: 'card',
        color: '#f3e7c9',
        nameKey: 'niente-sparisce.what-vanishes-first.item.foto.name',
        whyKey: 'niente-sparisce.what-vanishes-first.item.foto.why',
      },
      {
        id: 'archivio',
        bin: 'calma',
        look: 'card',
        color: '#cfe3d4',
        nameKey: 'niente-sparisce.what-vanishes-first.item.archivio.name',
        whyKey: 'niente-sparisce.what-vanishes-first.item.archivio.why',
      },
      {
        id: 'stampa',
        bin: 'calma',
        look: 'card',
        color: '#cfe3d4',
        nameKey: 'niente-sparisce.what-vanishes-first.item.stampa.name',
        whyKey: 'niente-sparisce.what-vanishes-first.item.stampa.why',
      },
    ],
    bins: [
      {
        id: 'subito',
        nameKey: 'niente-sparisce.what-vanishes-first.bin.subito',
      },
      {
        id: 'dopo',
        nameKey: 'niente-sparisce.what-vanishes-first.bin.dopo',
      },
      {
        id: 'calma',
        nameKey: 'niente-sparisce.what-vanishes-first.bin.calma',
      },
    ],
  },
  stationId: 'paper-desk',
  learnedKeys: [
    'niente-sparisce.what-vanishes-first.learned.1',
    'niente-sparisce.what-vanishes-first.learned.2',
    'niente-sparisce.what-vanishes-first.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'niente-sparisce.what-vanishes-first.module.title',
      objectiveKey: 'niente-sparisce.what-vanishes-first.objective',
      steps: [
        {
          id: 'subito',
          instructionKey: 'niente-sparisce.what-vanishes-first.subito.task',
          hintKeys: ['niente-sparisce.what-vanishes-first.subito.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'subito',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'programmi',
                bin: 'subito',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'rete',
                bin: 'subito',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.what-vanishes-first.subito.why',
            },
          ],
          successKey: 'niente-sparisce.what-vanishes-first.subito.done',
        },
        {
          id: 'dopo',
          instructionKey: 'niente-sparisce.what-vanishes-first.dopo.task',
          hintKeys: ['niente-sparisce.what-vanishes-first.dopo.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'dopo',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'file',
                bin: 'dopo',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'foto',
                bin: 'dopo',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.what-vanishes-first.dopo.why',
            },
          ],
          successKey: 'niente-sparisce.what-vanishes-first.dopo.done',
        },
        {
          id: 'calma',
          instructionKey: 'niente-sparisce.what-vanishes-first.calma.task',
          hintKeys: ['niente-sparisce.what-vanishes-first.calma.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'calma',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'archivio',
                bin: 'calma',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'stampa',
                bin: 'calma',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.what-vanishes-first.calma.why',
            },
          ],
          successKey: 'niente-sparisce.what-vanishes-first.calma.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
