import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { checkDemos } from '../../src/content/validate';
import drone, { NEEDS, SOLUTION, execute, type DroneState } from '../../src/simulation/drone-build';
import { demoActions, startState, type SimAction } from '../../src/contracts';

const run = (actions: SimAction[], from: DroneState = drone.initial()) =>
  actions.reduce((state, action) => drone.apply(state, action).state, from);
const mounts = Object.entries(NEEDS).map(([corner, spin]) => ({ type: 'mount', corner, spin }));
const checked: SimAction[] = [{ type: 'radio' }, { type: 'battery', on: true }, { type: 'motors' }];

describe('drone', () => {
  it('le dimostrazioni portano in fondo tutti i passi', () => {
    expect(checkDemos(content.activities.get('drone-build')!, drone)).toEqual([]);
  });

  it('ogni spunta chiede un’azione sola, e la prima riga della rotta è già scritta', () => {
    const activity = content.activities.get('drone-build')!;
    const steps = activity.modules.flatMap((module) => module.steps);
    for (const step of steps.filter((s) => s.goalId !== 'route'))
      expect(new Set(demoActions(step.demo).map((action) => action.type)).size, step.id).toBe(1);
    const flying = activity.modules.filter((m) => m.id === 'controlli' || m.id === 'comandi');
    for (const step of flying.flatMap((m) => m.steps).filter((s) => s.id !== 'rimetti'))
      expect(demoActions(step.demo), step.id).toHaveLength(1);
    expect(startState(drone, activity)).toMatchObject({ program: ['up'] });
  });

  it('le diagonali hanno le eliche uguali', () => {
    expect([NEEDS.fl, NEEDS.fr]).toEqual([NEEDS.rr, NEEDS.rl]);
    expect(NEEDS.fl).not.toBe(NEEDS.fr);
  });

  it('con le eliche montate al banco la batteria non si collega', () => {
    const state = run([...mounts, { type: 'radio' }]);
    const result = drone.apply(state, { type: 'battery', on: true });
    expect(result.accepted).toBe(false);
    expect(result.feedbackKey).toBe('drone.hint.props-on');
  });

  it('il radiocomando viene prima della batteria', () => {
    expect(drone.apply(drone.initial(), { type: 'battery', on: true }).feedbackKey).toBe(
      'drone.hint.radio-first',
    );
  });

  it('con la batteria collegata le eliche non si toccano', () => {
    const state = run(checked);
    expect(drone.apply(state, mounts[0]!).feedbackKey).toBe('drone.hint.unplug');
  });

  it('non si vola con il campo occupato né con un’elica al contrario', () => {
    const up = { type: 'fly', command: 'up' };
    expect(drone.apply(run([...checked]), up).feedbackKey).toBe('drone.hint.field');
    const wrong = run([{ type: 'field' }, { type: 'mount', corner: 'fl', spin: 'ccw' }]);
    expect(drone.apply(wrong, up).feedbackKey).toBe('drone.hint.wrong-spin');
  });

  it('la rotta giusta passa nell’anello; quella diritta urta il pilone', () => {
    expect(execute(SOLUTION)).toMatchObject({ failedAt: -1, gate: true });
    expect(execute(['up', 'forward', 'forward'])).toMatchObject({ failedAt: 2, problem: 'pylon' });
    expect(execute(['forward'])).toMatchObject({ failedAt: 0, problem: 'ground' });
  });

  it('si apre dal banco della sua stanza', () => {
    const bench = content.areas.get('garage')!.interactables.find((item) => item.id === 'drone-bench');
    expect(bench?.availability).toBe('ready');
    expect(bench?.actions).toContainEqual(expect.objectContaining({ activityId: 'drone-build' }));
  });
});
