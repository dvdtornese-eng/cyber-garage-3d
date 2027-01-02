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
/** Un difetto in due passi: prima si tocca il punto, poi si sceglie la correzione. */
const defect = (id: string, goalId: string, where: string, how: string) => [
  step(id, `${goalId}-found`, [{ type: 'spot', where }], ['spot']),
  step(`${id}-fix`, goalId, [{ type: 'fix', how }], ['fix']),
];

export default {
  id: 'print-3d',
  version: 2,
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
    module('angoli', defect('angoli', 'warp', 'corners', 'bed')),
    module('fili', defect('fili', 'strings', 'gap', 'cooler')),
  ],
} satisfies ActivityDefinition;
