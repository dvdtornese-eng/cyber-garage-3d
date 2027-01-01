import type { ActivityDefinition, ActivityStep, SimAction } from '../../contracts';
import { NEEDS, POWER, SIGNAL, SOLUTION } from '../../simulation/drone-build';

const step = (id: string, goalId: string, actions: SimAction[], actionTypes: string[]) =>
  ({
    id,
    instructionKey: `drone.step.${id}.task`,
    hintKeys: [`drone.step.${id}.look`],
    goalId,
    actionTypes,
    demo: [
      { kind: 'say', textKey: `drone.step.${id}.look` },
      ...actions.map((action) => ({ kind: 'action' as const, action })),
      { kind: 'say', textKey: `drone.step.${id}.why` },
    ],
    successKey: `drone.step.${id}.done`,
  }) satisfies ActivityStep;

const module = (id: string, steps: ActivityStep[]) => ({
  id,
  titleKey: `drone.module.${id}.title`,
  objectiveKey: `drone.module.${id}.goal`,
  steps,
});

const touch = (...parts: string[]): SimAction[] => parts.map((part) => ({ type: 'touch', part }));
const mounts: SimAction[] = Object.entries(NEEDS).map(([corner, spin]) => ({ type: 'mount', corner, spin }));
const fly = (command: string): SimAction => ({ type: 'fly', command });

export default {
  id: 'drone-build',
  version: 1,
  subject: 'drones',
  titleKey: 'drone.title',
  summaryKey: 'drone.summary',
  learnedKeys: ['drone.learned.1', 'drone.learned.2', 'drone.learned.3'],
  level: 'basic',
  minutes: 12,
  simulationId: 'drone-build',
  safetyKeys: ['drone.safety.props', 'drone.safety.field', 'drone.safety.battery'],
  modules: [
    module('parti', [
      step('segnale', 'signal', touch(...SIGNAL), ['touch']),
      step('corrente', 'power', touch(...POWER), ['touch']),
    ]),
    module('eliche', [step('monta', 'mounted', mounts, ['mount', 'unmount'])]),
    module('controlli', [
      step(
        'banco',
        'bench',
        [{ type: 'unmount' }, { type: 'check', item: 'frame' }, { type: 'check', item: 'cell' }],
        ['unmount', 'check'],
      ),
      step(
        'motori',
        'motors',
        [{ type: 'radio' }, { type: 'battery', on: true }, { type: 'motors' }],
        ['radio', 'battery', 'motors'],
      ),
      step('rimonta', 'ready', [{ type: 'battery', on: false }, ...mounts], ['battery', 'mount', 'unmount']),
    ]),
    module('comandi', [
      step(
        'decollo',
        'airborne',
        [{ type: 'field' }, { type: 'battery', on: true }, fly('up')],
        ['field', 'battery', 'fly'],
      ),
      step('muovi', 'hopped', [fly('left'), fly('forward'), fly('down')], ['fly']),
    ]),
    module('rotta', [
      step(
        'programma',
        'route',
        [...SOLUTION.map((command) => ({ type: 'add', command })), { type: 'run' }],
        ['add', 'remove', 'run'],
      ),
    ]),
  ],
} satisfies ActivityDefinition;
