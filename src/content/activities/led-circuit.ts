import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';

const step = (id: string, goalId: string, action: SimAction, actionTypes: string[] = [action.type]) =>
  ({
    id,
    instructionKey: `led.step.${id}.task`,
    hintKeys: [`led.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `led.step.${id}.look` },
      ...(action.type === 'select-part' ? [{ kind: 'focus' as const, partId: String(action.part) }] : []),
      { kind: 'action', action },
      { kind: 'say', textKey: `led.step.${id}.why` },
    ],
    successKey: `led.step.${id}.done`,
  }) satisfies ActivityStep;

const find = (id: string, part: string) => step(id, `found-${part}`, { type: 'select-part', part });
const wire = (id: string, goalId: string, color: 'red' | 'black', from: string, to: string) =>
  step(id, goalId, { type: 'connect-wire', wire: color, from, to }, ['connect-wire', 'remove']);

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `led.module.${id}.title`,
  objectiveKey: `led.module.${id}.goal`,
  steps,
});

export default {
  id: 'led-circuit',
  version: 1,
  subject: 'electronics',
  titleKey: 'led.title',
  summaryKey: 'led.summary',
  learnedKeys: ['led.learned.1', 'led.learned.2', 'led.learned.3'],
  level: 'intro',
  minutes: 10,
  simulationId: 'electronics',
  objectId: 'electronics-board',
  safetyKeys: ['led.safety'],
  modules: [
    module('conoscere', [
      find('processore', 'processor'),
      find('piedini', 'pins'),
      find('alimentazione', 'power'),
    ]),
    module('posizionare', [
      step('breadboard', 'breadboard-ready', { type: 'place-breadboard' }),
      step('led', 'led-placed', { type: 'place-led', anode: 'c5', cathode: 'c6' }, ['place-led', 'remove']),
      step('resistenza', 'resistor-placed', { type: 'place-resistor', a: 'b2', b: 'b5', ohms: 330 }, [
        'place-resistor',
        'remove',
      ]),
    ]),
    module('collegare', [
      wire('filo-rosso', 'red-wired', 'red', 'pin-uscita', 'a2'),
      wire('filo-nero', 'black-wired', 'black', 'a6', 'pin-massa'),
      step('accendi', 'lit', { type: 'set-power', on: true }),
    ]),
  ],
} satisfies ActivityDefinition;
