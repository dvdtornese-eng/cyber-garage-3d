import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';
import { LAYERS } from '../../simulation/print-3d';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `print.step.${id}.task`,
    hintKeys: [`print.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `print.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `print.step.${id}.why` },
    ],
    successKey: `print.step.${id}.done`,
  }) satisfies ActivityStep;

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `print.module.${id}.title`,
  objectiveKey: `print.module.${id}.goal`,
  steps,
});

const view = (layer: number): SimAction => ({ type: 'view', layer });
const defect = (where: string, how: string): SimAction[] => [
  { type: 'spot', where },
  { type: 'fix', how },
];

export default {
  id: 'print-3d',
  version: 1,
  subject: 'printing',
  titleKey: 'print.title',
  summaryKey: 'print.summary',
  learnedKeys: ['print.learned.1', 'print.learned.2', 'print.learned.3'],
  level: 'basic',
  minutes: 12,
  simulationId: 'print-3d',
  safetyKeys: ['print.safety.hot', 'print.safety.watch', 'print.safety.air'],
  modules: [
    module('strati', [
      step('fette', 'sliced', [{ type: 'slice' }, view(5), view(13), view(LAYERS)], ['slice', 'view']),
    ]),
    module('scelte', [
      step('altezza', 'height', [{ type: 'height', value: 'medium' }], ['height']),
      step('riempimento', 'infill', [{ type: 'infill', value: 'light' }], ['infill']),
      step('supporti', 'supports', [{ type: 'supports', on: true }], ['supports']),
    ]),
    module('stampa', [
      step('piatto', 'ready', [{ type: 'clean' }, { type: 'load' }], ['clean', 'load', 'start']),
      step('avvia', 'printed', [{ type: 'start' }], ['start']),
      step('togli', 'removed', [{ type: 'cool' }, { type: 'take' }], ['cool', 'take']),
    ]),
    module('angoli', [step('angoli', 'warp', defect('corners', 'bed'), ['spot', 'fix'])]),
    module('fili', [step('fili', 'strings', defect('gap', 'cooler'), ['spot', 'fix'])]),
  ],
} satisfies ActivityDefinition;
