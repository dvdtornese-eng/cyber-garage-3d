import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'keyring',
  version: 1,
  subject: 'security',
  titleKey: 'chiavi-e-segreti.keyring.title',
  summaryKey: 'chiavi-e-segreti.keyring.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'sort',
  setup: {
    items: [
      {
        id: 'forum',
        picture: 'forum',
        bin: 'gestore',
        look: 'card',
        color: '#f3e7c9',
        nameKey: 'chiavi-e-segreti.keyring.item.forum.name',
        whyKey: 'chiavi-e-segreti.keyring.item.forum.why',
      },
      {
        id: 'negozio',
        picture: 'shop',
        bin: 'gestore',
        look: 'card',
        color: '#f3e7c9',
        nameKey: 'chiavi-e-segreti.keyring.item.negozio.name',
        whyKey: 'chiavi-e-segreti.keyring.item.negozio.why',
      },
      {
        id: 'codici',
        picture: 'codes',
        bin: 'sicuro',
        look: 'card',
        color: '#cfe3d4',
        nameKey: 'chiavi-e-segreti.keyring.item.codici.name',
        whyKey: 'chiavi-e-segreti.keyring.item.codici.why',
      },
      {
        id: 'frase',
        picture: 'phrase',
        bin: 'sicuro',
        look: 'card',
        color: '#cfe3d4',
        nameKey: 'chiavi-e-segreti.keyring.item.frase.name',
        whyKey: 'chiavi-e-segreti.keyring.item.frase.why',
      },
      {
        id: 'uguale',
        picture: 'same',
        bin: 'cambiare',
        look: 'card',
        color: '#f0c9b8',
        nameKey: 'chiavi-e-segreti.keyring.item.uguale.name',
        whyKey: 'chiavi-e-segreti.keyring.item.uguale.why',
      },
      {
        id: 'trapelata',
        picture: 'leak',
        bin: 'cambiare',
        look: 'card',
        color: '#f0c9b8',
        nameKey: 'chiavi-e-segreti.keyring.item.trapelata.name',
        whyKey: 'chiavi-e-segreti.keyring.item.trapelata.why',
      },
    ],
    bins: [
      {
        id: 'gestore',
        picture: 'vault',
        nameKey: 'chiavi-e-segreti.keyring.bin.gestore',
      },
      {
        id: 'sicuro',
        picture: 'shield',
        nameKey: 'chiavi-e-segreti.keyring.bin.sicuro',
      },
      {
        id: 'cambiare',
        picture: 'renew',
        nameKey: 'chiavi-e-segreti.keyring.bin.cambiare',
      },
    ],
  },
  stationId: 'padlock-wall',
  learnedKeys: [
    'chiavi-e-segreti.keyring.learned.1',
    'chiavi-e-segreti.keyring.learned.2',
    'chiavi-e-segreti.keyring.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'chiavi-e-segreti.keyring.module.title',
      objectiveKey: 'chiavi-e-segreti.keyring.objective',
      steps: [
        {
          id: 'gestore',
          instructionKey: 'chiavi-e-segreti.keyring.gestore.task',
          hintKeys: ['chiavi-e-segreti.keyring.gestore.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'gestore',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'forum',
                bin: 'gestore',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'negozio',
                bin: 'gestore',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.keyring.gestore.why',
            },
          ],
          successKey: 'chiavi-e-segreti.keyring.gestore.done',
        },
        {
          id: 'sicuro',
          instructionKey: 'chiavi-e-segreti.keyring.sicuro.task',
          hintKeys: ['chiavi-e-segreti.keyring.sicuro.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'sicuro',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'codici',
                bin: 'sicuro',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'frase',
                bin: 'sicuro',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.keyring.sicuro.why',
            },
          ],
          successKey: 'chiavi-e-segreti.keyring.sicuro.done',
        },
        {
          id: 'cambiare',
          instructionKey: 'chiavi-e-segreti.keyring.cambiare.task',
          hintKeys: ['chiavi-e-segreti.keyring.cambiare.hint'],
          goalId: 'sorted',
          goalParams: {
            bin: 'cambiare',
          },
          actionTypes: ['put'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'uguale',
                bin: 'cambiare',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'put',
                item: 'trapelata',
                bin: 'cambiare',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.keyring.cambiare.why',
            },
          ],
          successKey: 'chiavi-e-segreti.keyring.cambiare.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
