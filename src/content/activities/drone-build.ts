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
  version: 2,
  subject: 'drones',
  titleKey: 'drone.title',
  summaryKey: 'drone.summary',
  learnedKeys: ['drone.learned.1', 'drone.learned.2', 'drone.learned.3'],
  level: 'basic',
  minutes: 12,
  simulationId: 'drone-build',
  // La prima riga della rotta è già scritta.
  setup: { program: SOLUTION.slice(0, 1) },
  safetyKeys: ['drone.safety.props', 'drone.safety.field', 'drone.safety.battery'],
  modules: [
    module('parti', [
      step('segnale', 'signal', touch(...SIGNAL), ['touch']),
      step('corrente', 'power', touch(...POWER), ['touch']),
    ]),
    module('eliche', [step('monta', 'mounted', mounts, ['mount', 'unmount'])]),
    module('controlli', [
      step('banco', 'stripped', [{ type: 'unmount' }], ['unmount']),
      step('struttura', 'frame', [{ type: 'check', item: 'frame' }], ['check']),
      step('cella', 'bench', [{ type: 'check', item: 'cell' }], ['check']),
      step('motori', 'radio', [{ type: 'radio' }], ['radio']),
      step('attacca', 'powered', [{ type: 'battery', on: true }], ['battery']),
      step('prova', 'motors', [{ type: 'motors' }], ['motors']),
      step('rimonta', 'unplugged', [{ type: 'battery', on: false }], ['battery']),
      step('rimetti', 'ready', mounts, ['mount', 'unmount']),
    ]),
    module('comandi', [
      step('decollo', 'field', [{ type: 'field' }], ['field']),
      step('collega', 'powered', [{ type: 'battery', on: true }], ['battery']),
      step('sali', 'airborne', [fly('up')], ['fly']),
      step('muovi', 'turned', [fly('left')], ['fly']),
      step('avanti', 'moved', [fly('forward')], ['fly']),
      step('atterra', 'hopped', [fly('down')], ['fly']),
    ]),
    module('rotta', [
      step(
        'programma',
        'route',
        [...SOLUTION.slice(1).map((command) => ({ type: 'add', command })), { type: 'run' }],
        ['add', 'remove', 'run'],
      ),
    ]),
  ],
} satisfies ActivityDefinition;
