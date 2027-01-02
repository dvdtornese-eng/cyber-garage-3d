import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `robot.step.${id}.task`,
    hintKeys: [`robot.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `robot.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `robot.step.${id}.why` },
    ],
    successKey: `robot.step.${id}.done`,
  }) satisfies ActivityStep;

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `robot.module.${id}.title`,
  objectiveKey: `robot.module.${id}.goal`,
  steps,
});

const move = (joint: string, by: number, times = 1): SimAction[] =>
  Array.from({ length: times }, () => ({ type: 'joint', joint, by }));

export default {
  id: 'robot-arm',
  version: 2,
  subject: 'robotics',
  titleKey: 'robot.title',
  summaryKey: 'robot.summary',
  learnedKeys: ['robot.learned.1', 'robot.learned.2', 'robot.learned.3'],
  level: 'basic',
  minutes: 10,
  simulationId: 'robot-arm',
  safetyKeys: ['robot.safety.distance', 'robot.safety.stop', 'robot.safety.slow'],
  modules: [
    module('sicurezza', [
      step('area', 'cleared', [{ type: 'clear' }], ['clear']),
      step('velocita', 'ready', [{ type: 'speed', value: 'slow' }], ['speed']),
    ]),
    module('giunti', [
      step('sopra', 'over', [...move('elbow', -15, 2), ...move('shoulder', -15, 2)], ['joint']),
    ]),
    module('presa', [
      step(
        'prendi',
        'holding',
        [...move('shoulder', -15), { type: 'grip', closed: true }],
        ['joint', 'grip'],
      ),
    ]),
    module('ordine', [
      step(
        'scavalca',
        'placed',
        [
          ...move('shoulder', 15, 2),
          ...move('elbow', 15, 4),
          ...move('shoulder', -15, 3),
          { type: 'grip', closed: false },
        ],
        ['joint', 'grip'],
      ),
    ]),
    module('programma', [
      step(
        'fila',
        'programmed',
        [
          ...['sopra', 'pezzo', 'chiudi', 'alto', 'supporto', 'apri'].map((command) => ({
            type: 'add',
            command,
          })),
          { type: 'run' },
        ],
        ['add', 'remove', 'run'],
      ),
    ]),
  ],
} satisfies ActivityDefinition;
