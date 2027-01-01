import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `net.step.${id}.task`,
    hintKeys: [`net.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `net.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `net.step.${id}.why` },
    ],
    successKey: `net.step.${id}.done`,
  }) satisfies ActivityStep;

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `net.module.${id}.title`,
  objectiveKey: `net.module.${id}.goal`,
  steps,
});

const each = (type: string, ids: string[]): SimAction[] => ids.map((id) => ({ type, id }));
const set = (setting: string, value: string): SimAction => ({ type: 'router', setting, value });

export default {
  id: 'network-safety',
  version: 1,
  subject: 'network',
  titleKey: 'net.title',
  summaryKey: 'net.summary',
  learnedKeys: ['net.learned.1', 'net.learned.2', 'net.learned.3'],
  level: 'basic',
  minutes: 12,
  simulationId: 'network-safety',
  safetyKeys: ['net.safety.own', 'net.safety.secret', 'net.safety.tell'],
  modules: [
    module('viaggio', [step('segui', 'delivered', each('hop', ['router', 'internet', 'server']), ['hop'])]),
    module('chiaro', [
      step('guarda', 'looked', each('inspect', ['wifi', 'cavo', 'sito']), ['inspect']),
      step('chiudi', 'sealed', [{ type: 'seal' }], ['seal', 'inspect']),
    ]),
    module('rete', [
      step(
        'proteggi',
        'secured',
        [set('password', 'strong'), set('protection', 'new'), set('updates', 'on'), set('guest', 'on')],
        ['router'],
      ),
    ]),
    module('password', [
      step(
        'scegli',
        'strong',
        [{ type: 'password', id: 'frase' }, { type: 'second' }],
        ['password', 'second'],
      ),
    ]),
    module('truffa', [
      step('segnali', 'spotted', each('flag', ['mittente', 'fretta', 'richiesta', 'link']), ['flag']),
      step('rispondi', 'reported', [{ type: 'reply', id: 'segnala' }], ['reply']),
    ]),
  ],
} satisfies ActivityDefinition;
