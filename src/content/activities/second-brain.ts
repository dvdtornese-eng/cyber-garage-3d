import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `brain.step.${id}.task`,
    hintKeys: [`brain.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `brain.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `brain.step.${id}.why` },
    ],
    successKey: `brain.step.${id}.done`,
  }) satisfies ActivityStep;

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `brain.module.${id}.title`,
  objectiveKey: `brain.module.${id}.goal`,
  steps,
});

export default {
  id: 'second-brain',
  version: 1,
  subject: 'ideas',
  titleKey: 'brain.title',
  summaryKey: 'brain.summary',
  learnedKeys: ['brain.learned.1', 'brain.learned.2'],
  level: 'intro',
  minutes: 6,
  simulationId: 'second-brain',
  modules: [
    module('raccogli', [
      step(
        'utili',
        'collected',
        ['orari', 'posti', 'abitudini'].map((note) => ({ type: 'collect', note })),
        ['collect'],
      ),
    ]),
    module('dividi', [
      step(
        'taglia',
        'split',
        [1, 2].map((at) => ({ type: 'cut', at })),
        ['cut'],
      ),
    ]),
    module('collega', [
      step('quando', 'linked-time', [{ type: 'link', a: 'abitudini', b: 'rocco' }], ['link']),
      step('dove', 'linked-seats', [{ type: 'link', a: 'posti', b: 'zaino' }], ['link']),
    ]),
    module('ritrova', [
      step(
        'segui',
        'followed',
        ['posti', 'zaino'].map((note) => ({ type: 'follow', note })),
        ['follow'],
      ),
      step('rispondi', 'answered', [{ type: 'answer', seats: 3 }], ['answer', 'follow']),
    ]),
  ],
} satisfies ActivityDefinition;
