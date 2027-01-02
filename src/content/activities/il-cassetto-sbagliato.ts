import type { ActivityDefinition } from '../../contracts';

// Favore di Elio: una foto riposta senza data, tre indizi e uno che mente. Banco decide al cassetto (card-drawers).
export default {
  id: 'il-cassetto-sbagliato',
  version: 1,
  kind: 'favour',
  level: 'basic',
  minutes: 4,
  titleKey: 'favour.cassetto.title',
  summaryKey: 'favour.cassetto.summary',
  simulationId: 'decide',
  requires: [{ kind: 'favour-offered', favourId: 'il-cassetto-sbagliato' }],
  stationId: 'card-drawers',
  setup: {
    look: 'drawer',
    readings: [
      {
        id: 'ombra',
        nameKey: 'favour.cassetto.reading.ombra.name',
        valueKey: 'favour.cassetto.reading.ombra.value',
      },
      {
        id: 'luce',
        nameKey: 'favour.cassetto.reading.luce.name',
        valueKey: 'favour.cassetto.reading.luce.value',
      },
      {
        id: 'orologio',
        nameKey: 'favour.cassetto.reading.orologio.name',
        valueKey: 'favour.cassetto.reading.orologio.value',
      },
    ],
    choices: [
      {
        id: 'ieri-mattina',
        nameKey: 'favour.cassetto.choice.mattina.name',
        resultKey: 'favour.cassetto.choice.mattina.result',
        mood: 'aspetta',
        right: false,
      },
      {
        id: 'ieri-pomeriggio',
        nameKey: 'favour.cassetto.choice.pomeriggio.name',
        resultKey: 'favour.cassetto.choice.pomeriggio.result',
        mood: 'cambia',
        right: true,
      },
      {
        id: 'ieri-sera',
        nameKey: 'favour.cassetto.choice.sera.name',
        resultKey: 'favour.cassetto.choice.sera.result',
        mood: 'buio',
        right: false,
      },
      {
        id: 'oggi',
        nameKey: 'favour.cassetto.choice.oggi.name',
        resultKey: 'favour.cassetto.choice.oggi.result',
        mood: 'aspetta',
        right: false,
      },
    ],
  },
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'favour.cassetto.module.title',
      objectiveKey: 'favour.cassetto.objective',
      steps: [
        {
          id: 'leggi',
          instructionKey: 'favour.cassetto.step.leggi.task',
          hintKeys: ['favour.cassetto.step.leggi.hint'],
          goalId: 'read',
          actionTypes: ['read'],
          demo: [
            { kind: 'action', action: { type: 'read', id: 'ombra' } },
            { kind: 'action', action: { type: 'read', id: 'luce' } },
            { kind: 'action', action: { type: 'read', id: 'orologio' } },
            { kind: 'say', textKey: 'favour.cassetto.step.leggi.why' },
          ],
          successKey: 'favour.cassetto.step.leggi.done',
        },
        {
          id: 'scegli',
          instructionKey: 'favour.cassetto.step.scegli.task',
          hintKeys: ['favour.cassetto.step.scegli.hint'],
          goalId: 'decided',
          actionTypes: ['choose'],
          demo: [
            { kind: 'action', action: { type: 'choose', id: 'ieri-pomeriggio' } },
            { kind: 'say', textKey: 'favour.cassetto.step.scegli.why' },
          ],
          successKey: 'favour.cassetto.step.scegli.done',
        },
      ],
    },
  ],
  learnedKeys: ['favour.cassetto.learned'],
} satisfies ActivityDefinition;
