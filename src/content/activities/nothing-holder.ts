// Il favore di Miro: quanto regge il porta-niente? Si legge il limite del gancio, poi si sceglie che cosa appendere.

import type { ActivityDefinition } from '../../contracts';
import type { DecideState } from '../../simulation/decide';

const reading = (id: string) => ({
  id,
  nameKey: `nothingholder.read.${id}`,
  valueKey: `nothingholder.read.${id}.value`,
});
const choice = (id: string, right = false) => ({
  id,
  nameKey: `nothingholder.choose.${id}`,
  resultKey: `nothingholder.choose.${id}.result`,
  // La scena reagisce alla scelta fatta.
  mood: id,
  right,
});

const setup: Pick<DecideState, 'look' | 'mood' | 'readings' | 'choices'> = {
  look: 'hook',
  mood: 'start',
  readings: [reading('hook'), reading('margin')],
  choices: [choice('cap', true), choice('can'), choice('tools')],
};

export default {
  id: 'nothing-holder',
  version: 1,
  kind: 'favour',
  subject: 'workshop',
  titleKey: 'nothingholder.title',
  summaryKey: 'nothingholder.summary',
  learnedKeys: ['nothingholder.learned.1', 'nothingholder.learned.2'],
  level: 'intro',
  minutes: 3,
  // Il banco lo propone dopo il sì.
  requires: [{ kind: 'favour-offered', favourId: 'il-porta-niente' }],
  stationId: 'electronics-bench',
  simulationId: 'decide',
  setup,
  modules: [
    {
      id: 'peso',
      titleKey: 'nothingholder.module.title',
      objectiveKey: 'nothingholder.module.goal',
      steps: [
        {
          id: 'leggi',
          instructionKey: 'nothingholder.step.leggi.task',
          hintKeys: ['nothingholder.step.leggi.look'],
          goalId: 'read',
          actionTypes: ['read'],
          demo: [
            { kind: 'say', textKey: 'nothingholder.step.leggi.look' },
            { kind: 'action', action: { type: 'read', id: 'hook' } },
            { kind: 'action', action: { type: 'read', id: 'margin' } },
            { kind: 'say', textKey: 'nothingholder.step.leggi.why' },
          ],
          successKey: 'nothingholder.step.leggi.done',
        },
        {
          id: 'decidi',
          instructionKey: 'nothingholder.step.decidi.task',
          hintKeys: ['nothingholder.step.decidi.look'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            { kind: 'say', textKey: 'nothingholder.step.decidi.look' },
            { kind: 'action', action: { type: 'choose', id: 'cap' } },
            { kind: 'say', textKey: 'nothingholder.step.decidi.why' },
          ],
          successKey: 'nothingholder.step.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
