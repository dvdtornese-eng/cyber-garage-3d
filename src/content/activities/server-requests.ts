import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'server-requests',
  stationId: 'server-desk',
  version: 1,
  subject: 'servers',
  titleKey: 'macchine-che-non-dormono.server-requests.title',
  summaryKey: 'macchine-che-non-dormono.server-requests.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'server-desk',
  setup: {
    power: false,
    services: {
      pages: false,
      time: false,
    },
    served: [],
    silent: false,
    requests: [
      {
        id: 'r1',
        client: 'Computer',
        service: 'pages',
        nome: 'Computer: la pagina',
      },
      {
        id: 'r2',
        client: 'Telefono',
        service: 'pages',
        nome: 'Telefono: la pagina',
      },
      {
        id: 'r3',
        client: 'Orologio',
        service: 'time',
        nome: 'Orologio: che ora è?',
      },
    ],
  },
  learnedKeys: [
    'macchine-che-non-dormono.server-requests.learned.1',
    'macchine-che-non-dormono.server-requests.learned.2',
    'macchine-che-non-dormono.server-requests.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'macchine-che-non-dormono.server-requests.module.title',
      objectiveKey: 'macchine-che-non-dormono.server-requests.objective',
      steps: [
        {
          id: 'accendi',
          instructionKey: 'macchine-che-non-dormono.server-requests.accendi.task',
          hintKeys: ['macchine-che-non-dormono.server-requests.accendi.hint'],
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
              textKey: 'macchine-che-non-dormono.server-requests.accendi.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-requests.accendi.done',
        },
        {
          id: 'pagine',
          instructionKey: 'macchine-che-non-dormono.server-requests.pagine.task',
          hintKeys: ['macchine-che-non-dormono.server-requests.pagine.hint'],
          goalId: 'service',
          goalParams: {
            id: 'pages',
          },
          actionTypes: ['service'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'service',
                id: 'pages',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-requests.pagine.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-requests.pagine.done',
        },
        {
          id: 'rispondi',
          instructionKey: 'macchine-che-non-dormono.server-requests.rispondi.task',
          hintKeys: ['macchine-che-non-dormono.server-requests.rispondi.hint'],
          goalId: 'served',
          goalParams: {
            service: 'pages',
          },
          actionTypes: ['ask'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'ask',
                id: 'r1',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'ask',
                id: 'r2',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-requests.rispondi.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-requests.rispondi.done',
        },
        {
          id: 'ora',
          instructionKey: 'macchine-che-non-dormono.server-requests.ora.task',
          hintKeys: ['macchine-che-non-dormono.server-requests.ora.hint'],
          goalId: 'served',
          actionTypes: ['ask', 'service'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'service',
                id: 'time',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'ask',
                id: 'r3',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-requests.ora.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-requests.ora.done',
        },
        {
          id: 'spento',
          instructionKey: 'macchine-che-non-dormono.server-requests.spento.task',
          hintKeys: ['macchine-che-non-dormono.server-requests.spento.hint'],
          goalId: 'silent',
          actionTypes: ['ask', 'power'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'power',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'ask',
                id: 'r2',
              },
            },
            {
              kind: 'say',
              textKey: 'macchine-che-non-dormono.server-requests.spento.why',
            },
          ],
          successKey: 'macchine-che-non-dormono.server-requests.spento.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
