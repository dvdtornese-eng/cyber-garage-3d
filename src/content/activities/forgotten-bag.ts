// Il favore di Teo: di chi è lo zaino a terra? Tre indizi, e uno solo non basta.

import type { ActivityDefinition } from '../../contracts';
import type { DecideState } from '../../simulation/decide';

const reading = (id: string) => ({
  id,
  nameKey: `forgottenbag.read.${id}`,
  valueKey: `forgottenbag.read.${id}.value`,
});
const choice = (id: string, right = false) => ({
  id,
  nameKey: `forgottenbag.choose.${id}`,
  resultKey: `forgottenbag.choose.${id}.result`,
  // La scena reagisce alla scelta fatta.
  mood: id,
  right,
});

const setup: Pick<DecideState, 'look' | 'mood' | 'readings' | 'choices'> = {
  look: 'bag',
  mood: 'start',
  readings: [reading('note'), reading('tie'), reading('badge')],
  choices: [choice('ada'), choice('lina', true), choice('rocco')],
};

export default {
  id: 'forgotten-bag',
  version: 1,
  kind: 'favour',
  subject: 'ideas',
  titleKey: 'forgottenbag.title',
  summaryKey: 'forgottenbag.summary',
  learnedKeys: ['forgottenbag.learned.1', 'forgottenbag.learned.2'],
  level: 'intro',
  minutes: 3,
  // Il banco lo propone dopo il sì.
  requires: [{ kind: 'favour-offered', favourId: 'lo-zaino-dimenticato' }],
  stationId: 'teo-backpack',
  simulationId: 'decide',
  setup,
  modules: [
    {
      id: 'indizi',
      titleKey: 'forgottenbag.module.title',
      objectiveKey: 'forgottenbag.module.goal',
      steps: [
        {
          id: 'leggi',
          instructionKey: 'forgottenbag.step.leggi.task',
          hintKeys: ['forgottenbag.step.leggi.look'],
          goalId: 'read',
          actionTypes: ['read'],
          demo: [
            { kind: 'say', textKey: 'forgottenbag.step.leggi.look' },
            { kind: 'action', action: { type: 'read', id: 'note' } },
            { kind: 'action', action: { type: 'read', id: 'tie' } },
            { kind: 'action', action: { type: 'read', id: 'badge' } },
            { kind: 'say', textKey: 'forgottenbag.step.leggi.why' },
          ],
          successKey: 'forgottenbag.step.leggi.done',
        },
        {
          id: 'decidi',
          instructionKey: 'forgottenbag.step.decidi.task',
          hintKeys: ['forgottenbag.step.decidi.look'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            { kind: 'say', textKey: 'forgottenbag.step.decidi.look' },
            { kind: 'action', action: { type: 'choose', id: 'lina' } },
            { kind: 'say', textKey: 'forgottenbag.step.decidi.why' },
          ],
          successKey: 'forgottenbag.step.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
