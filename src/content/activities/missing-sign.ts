import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'missing-sign',
  version: 1,
  kind: 'trial',
  subject: 'forensics',
  titleKey: 'niente-sparisce.missing-sign.title',
  summaryKey: 'niente-sparisce.missing-sign.summary',
  level: 'basic',
  minutes: 7,
  simulationId: 'decide',
  setup: {
    look: 'sign',
    mood: 'start',
    readings: [
      {
        id: 'chiodi',
        round: 1,
        nameKey: 'niente-sparisce.missing-sign.reading.chiodi.name',
        valueKey: 'niente-sparisce.missing-sign.reading.chiodi.value',
      },
      {
        id: 'goccia',
        round: 1,
        nameKey: 'niente-sparisce.missing-sign.reading.goccia.name',
        valueKey: 'niente-sparisce.missing-sign.reading.goccia.value',
      },
      {
        id: 'bacheca',
        round: 1,
        nameKey: 'niente-sparisce.missing-sign.reading.bacheca.name',
        valueKey: 'niente-sparisce.missing-sign.reading.bacheca.value',
      },
      {
        id: 'nove',
        round: 2,
        nameKey: 'niente-sparisce.missing-sign.reading.nove.name',
        valueKey: 'niente-sparisce.missing-sign.reading.nove.value',
      },
      {
        id: 'undicif',
        round: 2,
        nameKey: 'niente-sparisce.missing-sign.reading.undicif.name',
        valueKey: 'niente-sparisce.missing-sign.reading.undicif.value',
      },
      {
        id: 'porta',
        round: 2,
        nameKey: 'niente-sparisce.missing-sign.reading.porta.name',
        valueKey: 'niente-sparisce.missing-sign.reading.porta.value',
      },
      {
        id: 'verde',
        round: 3,
        nameKey: 'niente-sparisce.missing-sign.reading.verde.name',
        valueKey: 'niente-sparisce.missing-sign.reading.verde.value',
      },
      {
        id: 'serra',
        round: 3,
        nameKey: 'niente-sparisce.missing-sign.reading.serra.name',
        valueKey: 'niente-sparisce.missing-sign.reading.serra.value',
      },
      {
        id: 'lista',
        round: 3,
        nameKey: 'niente-sparisce.missing-sign.reading.lista.name',
        valueKey: 'niente-sparisce.missing-sign.reading.lista.value',
      },
    ],
    choices: [
      {
        id: 'pulisci',
        mood: 'pulisci',
        right: false,
        round: 1,
        nameKey: 'niente-sparisce.missing-sign.choice.pulisci.name',
        resultKey: 'niente-sparisce.missing-sign.choice.pulisci.result',
      },
      {
        id: 'fotografa',
        mood: 'fotografa',
        right: true,
        round: 1,
        nameKey: 'niente-sparisce.missing-sign.choice.fotografa.name',
        resultKey: 'niente-sparisce.missing-sign.choice.fotografa.result',
      },
      {
        id: 'chiedi',
        mood: 'chiedi',
        right: false,
        round: 1,
        nameKey: 'niente-sparisce.missing-sign.choice.chiedi.name',
        resultKey: 'niente-sparisce.missing-sign.choice.chiedi.result',
      },
      {
        id: 'prima',
        mood: 'prima',
        right: false,
        round: 2,
        nameKey: 'niente-sparisce.missing-sign.choice.prima.name',
        resultKey: 'niente-sparisce.missing-sign.choice.prima.result',
      },
      {
        id: 'fra',
        mood: 'fra',
        right: true,
        round: 2,
        nameKey: 'niente-sparisce.missing-sign.choice.fra.name',
        resultKey: 'niente-sparisce.missing-sign.choice.fra.result',
      },
      {
        id: 'presonives',
        mood: 'presonives',
        right: false,
        round: 2,
        nameKey: 'niente-sparisce.missing-sign.choice.presonives.name',
        resultKey: 'niente-sparisce.missing-sign.choice.presonives.result',
      },
      {
        id: 'accusa',
        mood: 'accusa',
        right: false,
        round: 3,
        nameKey: 'niente-sparisce.missing-sign.choice.accusa.name',
        resultKey: 'niente-sparisce.missing-sign.choice.accusa.result',
      },
      {
        id: 'parla',
        mood: 'parla',
        right: true,
        round: 3,
        nameKey: 'niente-sparisce.missing-sign.choice.parla.name',
        resultKey: 'niente-sparisce.missing-sign.choice.parla.result',
      },
      {
        id: 'vento',
        mood: 'vento',
        right: false,
        round: 3,
        nameKey: 'niente-sparisce.missing-sign.choice.vento.name',
        resultKey: 'niente-sparisce.missing-sign.choice.vento.result',
      },
    ],
  },
  stationId: 'evidence-board',
  learnedKeys: [
    'niente-sparisce.missing-sign.learned.1',
    'niente-sparisce.missing-sign.learned.2',
    'niente-sparisce.missing-sign.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'niente-sparisce.missing-sign.module.title',
      objectiveKey: 'niente-sparisce.missing-sign.objective',
      steps: [
        {
          id: 'leggi1',
          instructionKey: 'niente-sparisce.missing-sign.leggi1.task',
          hintKeys: ['niente-sparisce.missing-sign.leggi1.hint'],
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
                id: 'chiodi',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'goccia',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'bacheca',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.missing-sign.leggi1.why',
            },
          ],
          successKey: 'niente-sparisce.missing-sign.leggi1.done',
        },
        {
          id: 'decidi1',
          instructionKey: 'niente-sparisce.missing-sign.decidi1.task',
          hintKeys: ['niente-sparisce.missing-sign.decidi1.hint'],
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
                id: 'fotografa',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.missing-sign.decidi1.why',
            },
          ],
          successKey: 'niente-sparisce.missing-sign.decidi1.done',
        },
        {
          id: 'leggi2',
          instructionKey: 'niente-sparisce.missing-sign.leggi2.task',
          hintKeys: ['niente-sparisce.missing-sign.leggi2.hint'],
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
                id: 'nove',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'undicif',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'read',
                id: 'porta',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.missing-sign.leggi2.why',
            },
          ],
          successKey: 'niente-sparisce.missing-sign.leggi2.done',
        },
        {
          id: 'decidi2',
          instructionKey: 'niente-sparisce.missing-sign.decidi2.task',
          hintKeys: ['niente-sparisce.missing-sign.decidi2.hint'],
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
                id: 'fra',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.missing-sign.decidi2.why',
            },
          ],
          successKey: 'niente-sparisce.missing-sign.decidi2.done',
        },
        {
          id: 'decidi3',
          instructionKey: 'niente-sparisce.missing-sign.decidi3.task',
          hintKeys: ['niente-sparisce.missing-sign.decidi3.hint'],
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
                id: 'parla',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.missing-sign.decidi3.why',
            },
          ],
          successKey: 'niente-sparisce.missing-sign.decidi3.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
