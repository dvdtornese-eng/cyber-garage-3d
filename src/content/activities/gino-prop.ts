import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';

// Il favore di Rocco: Gino ha un'elica che gira al contrario.
const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `gino.step.${id}.task`,
    hintKeys: [`gino.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `gino.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `gino.step.${id}.why` },
    ],
    successKey: `gino.step.${id}.done`,
  }) satisfies ActivityStep;

export default {
  id: 'gino-prop',
  version: 1,
  kind: 'favour',
  subject: 'drones',
  titleKey: 'gino.title',
  summaryKey: 'gino.summary',
  level: 'intro',
  minutes: 3,
  simulationId: 'drone-build',
  setup: { signal: 5, power: 3, props: { fl: 'cw', fr: 'cw', rl: 'ccw', rr: 'cw' } },
  stationId: 'gino',
  learnedKeys: ['gino.learned'],
  requires: [{ kind: 'favour-offered', favourId: 'l-elica-di-gino' }],
  modules: [
    {
      // Con questo nome il banco disegna le frecce del verso.
      id: 'eliche',
      titleKey: 'gino.module.title',
      objectiveKey: 'gino.module.goal',
      steps: [
        step('trova', 'mounted', [{ type: 'mount', corner: 'fr', spin: 'ccw' }], ['mount']),
        step(
          'decolla',
          'airborne',
          [
            { type: 'field' },
            { type: 'radio' },
            { type: 'battery', on: true },
            { type: 'fly', command: 'up' },
          ],
          ['field', 'radio', 'battery', 'fly'],
        ),
      ],
    },
  ],
} satisfies ActivityDefinition;
