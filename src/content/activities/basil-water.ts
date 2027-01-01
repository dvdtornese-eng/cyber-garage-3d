// Il favore di Nives: il basilico ha sete? Si leggono il sensore e il meteo, poi si decide.

import type { ActivityDefinition } from '../../contracts';
import type { DecideState } from '../../simulation/decide';

const reading = (id: string) => ({ id, nameKey: `basil.read.${id}`, valueKey: `basil.read.${id}.value` });
const choice = (id: string, mood: string, right = false) => ({
  id,
  nameKey: `basil.choose.${id}`,
  resultKey: `basil.choose.${id}.result`,
  mood,
  right,
});

const setup: Pick<DecideState, 'look' | 'mood' | 'readings' | 'choices'> = {
  look: 'plant',
  mood: 'dry',
  readings: [reading('soil'), reading('sky')],
  choices: [choice('wait', 'wilted'), choice('glass', 'good', true), choice('bucket', 'flooded')],
};

export default {
  id: 'basil-water',
  version: 1,
  kind: 'favour',
  subject: 'nature',
  titleKey: 'basil.title',
  summaryKey: 'basil.summary',
  learnedKeys: ['basil.learned.1', 'basil.learned.2'],
  level: 'intro',
  minutes: 3,
  // Si apre quando il favore viene chiesto: finché non c'è il dialogo, il banco non lo propone.
  requires: [{ kind: 'flag', flag: 'favour.basil-water' }],
  stationId: 'electronics-bench',
  simulationId: 'decide',
  setup,
  modules: [
    {
      id: 'acqua',
      titleKey: 'basil.module.acqua.title',
      objectiveKey: 'basil.module.acqua.goal',
      steps: [
        {
          id: 'leggi',
          instructionKey: 'basil.step.leggi.task',
          hintKeys: ['basil.step.leggi.look'],
          goalId: 'read',
          actionTypes: ['read'],
          demo: [
            { kind: 'say', textKey: 'basil.step.leggi.look' },
            { kind: 'action', action: { type: 'read', id: 'soil' } },
            { kind: 'action', action: { type: 'read', id: 'sky' } },
            { kind: 'say', textKey: 'basil.step.leggi.why' },
          ],
          successKey: 'basil.step.leggi.done',
        },
        {
          id: 'decidi',
          instructionKey: 'basil.step.decidi.task',
          hintKeys: ['basil.step.decidi.look'],
          goalId: 'decided',
          actionTypes: ['read', 'choose'],
          demo: [
            { kind: 'say', textKey: 'basil.step.decidi.look' },
            { kind: 'action', action: { type: 'choose', id: 'glass' } },
            { kind: 'say', textKey: 'basil.step.decidi.why' },
          ],
          successKey: 'basil.step.decidi.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
