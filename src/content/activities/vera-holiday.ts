import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'vera-holiday',
  version: 1,
  kind: 'trial',
  subject: 'security',
  titleKey: 'chiavi-e-segreti.vera-holiday.title',
  summaryKey: 'chiavi-e-segreti.vera-holiday.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'decide',
  setup: {
    look: 'holiday',
    mood: 'start',
    readings: [
      {
        id: 'chi',
        round: 1,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.chi.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.chi.value',
      },
      {
        id: 'serve',
        round: 1,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.serve.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.serve.value',
      },
      {
        id: 'dentro',
        round: 1,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.dentro.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.dentro.value',
      },
      {
        id: 'testo',
        round: 2,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.testo.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.testo.value',
      },
      {
        id: 'numero',
        round: 2,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.numero.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.numero.value',
      },
      {
        id: 'fretta',
        round: 2,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.fretta.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.fretta.value',
      },
      {
        id: 'ritorno',
        round: 3,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.ritorno.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.ritorno.value',
      },
      {
        id: 'ancora',
        round: 3,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.ancora.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.ancora.value',
      },
      {
        id: 'registro',
        round: 3,
        nameKey: 'chiavi-e-segreti.vera-holiday.reading.registro.name',
        valueKey: 'chiavi-e-segreti.vera-holiday.reading.registro.value',
      },
    ],
    choices: [
      {
        id: 'presta',
        mood: 'presta',
        right: false,
        round: 1,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.presta.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.presta.result',
      },
      {
        id: 'proprio',
        mood: 'proprio',
        right: true,
        round: 1,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.proprio.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.proprio.result',
      },
      {
        id: 'foglio',
        mood: 'foglio',
        right: false,
        round: 1,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.foglio.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.foglio.result',
      },
      {
        id: 'manda',
        mood: 'manda',
        right: false,
        round: 2,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.manda.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.manda.result',
      },
      {
        id: 'chiama',
        mood: 'chiama',
        right: true,
        round: 2,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.chiama.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.chiama.result',
      },
      {
        id: 'rispondi',
        mood: 'rispondi',
        right: false,
        round: 2,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.rispondi.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.rispondi.result',
      },
      {
        id: 'lascia',
        mood: 'lascia',
        right: false,
        round: 3,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.lascia.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.lascia.result',
      },
      {
        id: 'togli',
        mood: 'togli',
        right: true,
        round: 3,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.togli.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.togli.result',
      },
      {
        id: 'cambia',
        mood: 'cambia',
        right: false,
        round: 3,
        nameKey: 'chiavi-e-segreti.vera-holiday.choice.cambia.name',
        resultKey: 'chiavi-e-segreti.vera-holiday.choice.cambia.result',
      },
    ],
  },
  stationId: 'turnstile',
  learnedKeys: [
    'chiavi-e-segreti.vera-holiday.learned.1',
    'chiavi-e-segreti.vera-holiday.learned.2',
    'chiavi-e-segreti.vera-holiday.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'chiavi-e-segreti.vera-holiday.module.title',
      objectiveKey: 'chiavi-e-segreti.vera-holiday.objective',
      steps: [
        {
          id: 'leggi1',
          instructionKey: 'chiavi-e-segreti.vera-holiday.leggi1.task',
          hintKeys: ['chiavi-e-segreti.vera-holiday.leggi1.hint'],
          goalId: 'read',
          goalParams: {
            round: 1,
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'chi',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'serve',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'dentro',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.vera-holiday.leggi1.why',
            },
          ],
          successKey: 'chiavi-e-segreti.vera-holiday.leggi1.done',
        },
        {
          id: 'decidi1',
          instructionKey: 'chiavi-e-segreti.vera-holiday.decidi1.task',
          hintKeys: ['chiavi-e-segreti.vera-holiday.decidi1.hint'],
          goalId: 'decided',
          goalParams: {
            round: 1,
          },
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'proprio',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.vera-holiday.decidi1.why',
            },
          ],
          successKey: 'chiavi-e-segreti.vera-holiday.decidi1.done',
        },
        {
          id: 'leggi2',
          instructionKey: 'chiavi-e-segreti.vera-holiday.leggi2.task',
          hintKeys: ['chiavi-e-segreti.vera-holiday.leggi2.hint'],
          goalId: 'read',
          goalParams: {
            round: 2,
          },
          actionTypes: ['read'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'testo',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'numero',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'fretta',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.vera-holiday.leggi2.why',
            },
          ],
          successKey: 'chiavi-e-segreti.vera-holiday.leggi2.done',
        },
        {
          id: 'decidi2',
          instructionKey: 'chiavi-e-segreti.vera-holiday.decidi2.task',
          hintKeys: ['chiavi-e-segreti.vera-holiday.decidi2.hint'],
          goalId: 'decided',
          goalParams: {
            round: 2,
          },
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'chiama',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.vera-holiday.decidi2.why',
            },
          ],
          successKey: 'chiavi-e-segreti.vera-holiday.decidi2.done',
        },
        {
          id: 'decidi3',
          instructionKey: 'chiavi-e-segreti.vera-holiday.decidi3.task',
          hintKeys: ['chiavi-e-segreti.vera-holiday.decidi3.hint'],
          goalId: 'decided',
          goalParams: {
            round: 3,
          },
          actionTypes: ['read', 'choose'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'choose',
                id: 'togli',
              },
            },
            {
              kind: 'say',
              textKey: 'chiavi-e-segreti.vera-holiday.decidi3.why',
            },
          ],
          successKey: 'chiavi-e-segreti.vera-holiday.decidi3.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
