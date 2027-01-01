// Il favore di Amal: dei tre disegni del lampione, quale resta in piedi col vento della sera?

import type { ActivityDefinition } from '../../contracts';
import type { DecideState } from '../../simulation/decide';

const reading = (id: string) => ({
  id,
  nameKey: `lampchoice.read.${id}`,
  valueKey: `lampchoice.read.${id}.value`,
});
const choice = (id: string, right = false) => ({
  id,
  nameKey: `lampchoice.choose.${id}`,
  resultKey: `lampchoice.choose.${id}.result`,
  // La scena reagisce alla scelta fatta.
  mood: id,
  right,
});

const setup: Pick<DecideState, 'look' | 'mood' | 'readings' | 'choices'> = {
  look: 'plan',
  mood: 'start',
  readings: [reading('wind'), reading('panel')],
  choices: [choice('tall'), choice('wide', true), choice('thin')],
};

export default {
  id: 'lamp-choice',
  version: 1,
  kind: 'favour',
  subject: 'ideas',
  titleKey: 'lampchoice.title',
  summaryKey: 'lampchoice.summary',
  learnedKeys: ['lampchoice.learned.1', 'lampchoice.learned.2'],
  level: 'intro',
  minutes: 3,
  // Il banco lo propone dopo il sì.
  requires: [{ kind: 'favour-offered', favourId: 'diciotto-disegni' }],
  stationId: 'concept-wall',
  simulationId: 'decide',
  setup,
  modules: [
    {
      id: 'lampione',
      titleKey: 'lampchoice.module.title',
      objectiveKey: 'lampchoice.module.goal',
      steps: [
        {
          id: 'leggi',
          instructionKey: 'lampchoice.step.leggi.task',
          hintKeys: ['lampchoice.step.leggi.look'],
          goalId: 'read',
          actionTypes: ['read'],
          demo: [
            { kind: 'say', textKey: 'lampchoice.step.leggi.look' },
            { kind: 'action', action: { type: 'read', id: 'wind' } },
            { kind: 'action', action: { type: 'read', id: 'panel' } },
            { kind: 'say', textKey: 'lampchoice.step.leggi.why' },
          ],
          successKey: 'lampchoice.step.leggi.done',
        },
        {
          id: 'decidi',
          instructionKey: 'lampchoice.step.decidi.task',
          hintKeys: ['lampchoice.step.decidi.look'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            { kind: 'say', textKey: 'lampchoice.step.decidi.look' },
            { kind: 'action', action: { type: 'choose', id: 'wide' } },
            { kind: 'say', textKey: 'lampchoice.step.decidi.why' },
          ],
          successKey: 'lampchoice.step.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
