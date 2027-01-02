import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'night-login',
  version: 1,
  subject: 'security',
  titleKey: 'chiavi-e-segreti.night-login.title',
  summaryKey: 'chiavi-e-segreti.night-login.summary',
  level: 'basic',
  minutes: 5,
  simulationId: 'decide',
  setup: {
    look: 'login',
    mood: 'start',
    readings: [
      {
        id: 'ora',
        nameKey: 'chiavi-e-segreti.night-login.reading.ora.name',
        valueKey: 'chiavi-e-segreti.night-login.reading.ora.value',
      },
      {
        id: 'da',
        nameKey: 'chiavi-e-segreti.night-login.reading.da.name',
        valueKey: 'chiavi-e-segreti.night-login.reading.da.value',
      },
      {
        id: 'vera',
        nameKey: 'chiavi-e-segreti.night-login.reading.vera.name',
        valueKey: 'chiavi-e-segreti.night-login.reading.vera.value',
      },
    ],
    choices: [
      {
        id: 'aspetta',
        mood: 'aspetta',
        right: false,
        nameKey: 'chiavi-e-segreti.night-login.choice.aspetta.name',
        resultKey: 'chiavi-e-segreti.night-login.choice.aspetta.result',
      },
      {
        id: 'link',
        mood: 'link',
        right: false,
        nameKey: 'chiavi-e-segreti.night-login.choice.link.name',
        resultKey: 'chiavi-e-segreti.night-login.choice.link.result',
      },
      {
        id: 'chiudi',
        mood: 'chiudi',
        right: true,
        nameKey: 'chiavi-e-segreti.night-login.choice.chiudi.name',
        resultKey: 'chiavi-e-segreti.night-login.choice.chiudi.result',
      },
    ],
  },
  stationId: 'turnstile',
  learnedKeys: [
    'chiavi-e-segreti.night-login.learned.1',
    'chiavi-e-segreti.night-login.learned.2',
    'chiavi-e-segreti.night-login.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'chiavi-e-segreti.night-login.module.title',
      objectiveKey: 'chiavi-e-segreti.night-login.objective',
      steps: [
        {
          id: 'ora',
          instructionKey: 'chiavi-e-segreti.night-login.ora.task',
          hintKeys: ['chiavi-e-segreti.night-login.ora.hint'],
          goalId: 'read',
          goalParams: {
            id: 'ora',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'ora',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.night-login.ora.why',
            },
          ],
          successKey: 'chiavi-e-segreti.night-login.ora.done',
        },
        {
          id: 'da',
          instructionKey: 'chiavi-e-segreti.night-login.da.task',
          hintKeys: ['chiavi-e-segreti.night-login.da.hint'],
          goalId: 'read',
          goalParams: {
            id: 'da',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'da',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.night-login.da.why',
            },
          ],
          successKey: 'chiavi-e-segreti.night-login.da.done',
        },
        {
          id: 'vera',
          instructionKey: 'chiavi-e-segreti.night-login.vera.task',
          hintKeys: ['chiavi-e-segreti.night-login.vera.hint'],
          goalId: 'read',
          goalParams: {
            id: 'vera',
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'vera',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.night-login.vera.why',
            },
          ],
          successKey: 'chiavi-e-segreti.night-login.vera.done',
        },
        {
          id: 'decidi',
          instructionKey: 'chiavi-e-segreti.night-login.decidi.task',
          hintKeys: ['chiavi-e-segreti.night-login.decidi.hint'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'chiudi',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.night-login.decidi.why',
            },
          ],
          successKey: 'chiavi-e-segreti.night-login.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
