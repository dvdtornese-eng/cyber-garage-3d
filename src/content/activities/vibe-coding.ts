import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `vibe.step.${id}.task`,
    hintKeys: [`vibe.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `vibe.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `vibe.step.${id}.why` },
    ],
    successKey: `vibe.step.${id}.done`,
  }) satisfies ActivityStep;

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `vibe.module.${id}.title`,
  objectiveKey: `vibe.module.${id}.goal`,
  steps,
});

const sit = (seat: number, who: string): SimAction => ({ type: 'seat', seat, who });

export default {
  id: 'vibe-coding',
  version: 1,
  subject: 'ideas',
  titleKey: 'vibe.title',
  summaryKey: 'vibe.summary',
  learnedKeys: ['vibe.learned.1', 'vibe.learned.2'],
  level: 'basic',
  minutes: 8,
  simulationId: 'vibe-coding',
  modules: [
    module('chiedi', [step('scegli', 'asked', [{ type: 'ask', card: 'chiara' }], ['ask'])]),
    module('scomponi', [
      step(
        'blocchi',
        'built',
        ['conta', 'togli', 'decidi'].map((block) => ({ type: 'place', block })),
        ['place'],
      ),
    ]),
    module('prova', [
      step(
        'riempi',
        'exposed',
        [sit(0, 'person'), sit(1, 'person'), sit(2, 'person'), sit(3, 'bag')],
        ['seat'],
      ),
      step('errore', 'diagnosed', [{ type: 'diagnose', card: 'zaino' }], ['diagnose', 'seat']),
    ]),
    module('migliora', [
      step('richiesta', 'improved', [{ type: 'improve', card: 'zaini' }], ['improve', 'seat']),
      step('verifica', 'verified', [sit(3, 'none'), sit(3, 'bag')], ['seat', 'improve']),
    ]),
  ],
} satisfies ActivityDefinition;
