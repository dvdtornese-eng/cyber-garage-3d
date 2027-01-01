import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';
import { MAIN, RIGHT, WRONG } from '../../simulation/concept-map';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `cmap.step.${id}.task`,
    hintKeys: [`cmap.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `cmap.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `cmap.step.${id}.why` },
    ],
    successKey: `cmap.step.${id}.done`,
  }) satisfies ActivityStep;

const relate = (id: string, goalId: string, relation: string) => {
  const [a, word, b] = relation.split('>') as [string, string, string];
  return step(id, goalId, [{ type: 'relate', a, word, b }], ['relate']);
};

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `cmap.module.${id}.title`,
  objectiveKey: `cmap.module.${id}.goal`,
  steps,
});

export default {
  id: 'concept-map',
  version: 1,
  subject: 'ideas',
  titleKey: 'cmap.title',
  summaryKey: 'cmap.summary',
  learnedKeys: ['cmap.learned.1', 'cmap.learned.2', 'cmap.learned.3'],
  level: 'intro',
  minutes: 6,
  simulationId: 'concept-map',
  modules: [
    module('domanda', [step('scegli', 'asked', [{ type: 'choose', card: 'domanda' }], ['choose'])]),
    module('concetti', [
      step(
        'disponi',
        'concepts',
        ['posti', 'occupati', 'liberi', 'cartello'].map((note) => ({ type: 'collect', note })),
        ['collect'],
      ),
    ]),
    module('relazioni', [
      relate('meno', 'minus', MAIN[0]),
      relate('resto', 'result', MAIN[1]),
      relate('cartello', 'shows', MAIN[2]),
    ]),
    module('correggi', [
      step('taglia', 'cut', [{ type: 'unlink', wire: WRONG }], ['unlink']),
      relate('rifai', 'fixed', RIGHT),
    ]),
  ],
} satisfies ActivityDefinition;
