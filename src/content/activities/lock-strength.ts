import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'lock-strength',
  version: 1,
  subject: 'security',
  titleKey: 'chiavi-e-segreti.lock-strength.title',
  summaryKey: 'chiavi-e-segreti.lock-strength.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'lock',
  setup: {
    wheels: 3,
    symbols: 'digits',
    pick: 'random',
    brake: false,
    tried: false,
  },
  stationId: 'lock-bench',
  learnedKeys: [
    'chiavi-e-segreti.lock-strength.learned.1',
    'chiavi-e-segreti.lock-strength.learned.2',
    'chiavi-e-segreti.lock-strength.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'chiavi-e-segreti.lock-strength.module.title',
      objectiveKey: 'chiavi-e-segreti.lock-strength.objective',
      steps: [
        {
          id: 'prova',
          instructionKey: 'chiavi-e-segreti.lock-strength.prova.task',
          hintKeys: ['chiavi-e-segreti.lock-strength.prova.hint'],
          goalId: 'tried',
          actionTypes: ['try'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'try',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.lock-strength.prova.why',
            },
          ],
          successKey: 'chiavi-e-segreti.lock-strength.prova.done',
        },
        {
          id: 'allunga',
          instructionKey: 'chiavi-e-segreti.lock-strength.allunga.task',
          hintKeys: ['chiavi-e-segreti.lock-strength.allunga.hint'],
          goalId: 'length',
          goalParams: {
            wheels: 12,
          },
          actionTypes: ['wheel', 'try'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'wheel',
                by: 3,
              },
            },
            {
              kind: 'action',
              action: {
                type: 'wheel',
                by: 3,
              },
            },
            {
              kind: 'action',
              action: {
                type: 'wheel',
                by: 3,
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.lock-strength.allunga.why',
            },
          ],
          successKey: 'chiavi-e-segreti.lock-strength.allunga.done',
        },
        {
          id: 'mescola',
          instructionKey: 'chiavi-e-segreti.lock-strength.mescola.task',
          hintKeys: ['chiavi-e-segreti.lock-strength.mescola.hint'],
          goalId: 'grade',
          goalParams: {
            min: 3,
          },
          actionTypes: ['wheel', 'symbols', 'try'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'symbols',
                id: 'letters',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'wheel',
                by: 3,
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.lock-strength.mescola.why',
            },
          ],
          successKey: 'chiavi-e-segreti.lock-strength.mescola.done',
        },
        {
          id: 'famosa',
          instructionKey: 'chiavi-e-segreti.lock-strength.famosa.task',
          hintKeys: ['chiavi-e-segreti.lock-strength.famosa.hint'],
          goalId: 'picked',
          goalParams: {
            pick: 'common',
          },
          actionTypes: ['pick', 'try'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'pick',
                id: 'common',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.lock-strength.famosa.why',
            },
          ],
          successKey: 'chiavi-e-segreti.lock-strength.famosa.done',
        },
        {
          id: 'freno',
          instructionKey: 'chiavi-e-segreti.lock-strength.freno.task',
          hintKeys: ['chiavi-e-segreti.lock-strength.freno.hint'],
          goalId: 'safe',
          actionTypes: ['pick', 'brake', 'try'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'pick',
                id: 'random',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'brake',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.lock-strength.freno.why',
            },
          ],
          successKey: 'chiavi-e-segreti.lock-strength.freno.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
