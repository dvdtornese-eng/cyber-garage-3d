import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import {
  currentPosition,
  perform,
  positions,
  solve,
  startSession,
  type Session,
} from '../../src/activities/logic/session';
import { demoActions, type SimAction } from '../../src/contracts';
import {
  LIMITS,
  POSES,
  SOLUTION,
  START,
  STEP,
  collision,
  execute,
  tip,
  type ArmState,
} from '../../src/simulation/robot-arm';

const activity = content.activities.get('robot-arm')!;
const simulation = content.simulations.get('robot-arm')!;
const all = positions(activity);
const step = (s: Session) => currentPosition(activity, s)!.step;
const bySelf = (s: Session) =>
  demoActions(step(s).demo).reduce((now, action) => perform(activity, simulation, now, action).session, s);
const helped = (mode: 'demo' | 'assisted') => (s: Session) =>
  solve(activity, simulation, s, step(s).id, mode).session;
const attempt = (state: unknown, action: SimAction) => simulation.apply(state as ArmState, action);
const at = (stepId: string) => {
  let s = startSession(activity, simulation);
  while (step(s).id !== stepId) s = helped('assisted')(s);
  return s.state as ArmState;
};

describe('braccio robotico', () => {
  test.each([
    ['self', bySelf],
    ['demo', helped('demo')],
    ['assisted', helped('assisted')],
  ] as const)('%s porta il pezzo sul supporto con il programma', (_, play) => {
    const s = all.reduce((now) => play(now), startSession(activity, simulation));
    expect(s.progress.completed).toBe(true);
    expect(s.state).toMatchObject({ piece: 'support', failedAt: -1, ran: true });
  });

  test('ogni mossa delle dimostrazioni è accettata: nessun urto nascosto', () => {
    let state = simulation.initial();
    for (const { step } of all)
      for (const action of demoActions(step.demo)) {
        const result = simulation.apply(state, action);
        expect(result, `${step.id} ${JSON.stringify(action)}`).toMatchObject({ accepted: true });
        expect(result.feedbackKey).toBeUndefined();
        state = result.state;
      }
  });

  test('la velocità ha il suo passo, che la nomina', () => {
    const [tool, speed] = activity.modules[0]!.steps;
    expect([tool!.actionTypes, speed!.actionTypes]).toEqual([['clear'], ['speed']]);
    expect(content.texts.get(tool!.instructionKey)).not.toMatch(/velocità/i);
    expect(content.texts.get(speed!.instructionKey)).toMatch(/velocità lenta/i);
  });

  test('senza area libera e velocità lenta il braccio non si muove', () => {
    const move = { type: 'joint', joint: 'elbow', by: -STEP };
    const initial = simulation.initial();
    expect(attempt(initial, move).feedbackKey).toBe('robot.hint.not-ready');
    expect(attempt(initial, { type: 'speed', value: 'fast' }).feedbackKey).toBe('robot.hint.fast');
  });

  test('un giunto si ferma a fine corsa e prima di un urto, senza muoversi', () => {
    const state = at('sopra');
    const out = { ...state, shoulder: LIMITS.shoulder[1] };
    expect(attempt(out, { type: 'joint', joint: 'shoulder', by: STEP }).feedbackKey).toBe('robot.hint.limit');
    const low = { ...state, ...POSES.pezzo };
    const forward = attempt(low, { type: 'joint', joint: 'elbow', by: STEP });
    expect(forward.accepted).toBe(false);
    expect(forward.state).toEqual(low);
  });

  test('la via diretta urta il divisorio, quella dall’alto no', () => {
    expect(collision(POSES.pezzo, POSES.supporto)?.part).toBe('wall');
    expect(collision(POSES.pezzo, POSES.alto)).toBeNull();
    expect(collision(POSES.alto, POSES.supporto)).toBeNull();
    expect(collision(START, POSES.sopra)).toBeNull();
    expect(tip(POSES.pezzo)[1]).toBeLessThan(tip(POSES.sopra)[1]);
  });

  test('il programma nell’ordine sbagliato si ferma alla riga che urta', () => {
    const run = execute(['sopra', 'pezzo', 'chiudi', 'supporto', 'apri']);
    expect(run).toMatchObject({ failedAt: 3, problem: 'wall' });
    expect(execute(['sopra', 'chiudi'])).toMatchObject({ failedAt: 1, problem: 'empty' });
    expect(execute(['pezzo', 'chiudi', 'alto', 'apri'])).toMatchObject({ failedAt: 3, problem: 'dropped' });
    expect(execute(SOLUTION).failedAt).toBe(-1);
  });

  test('un programma incompleto lo dice, e il passo resta aperto', () => {
    let state: unknown = { ...at('fila'), program: [] };
    state = attempt(state, { type: 'add', command: 'sopra' }).state;
    const result = attempt(state, { type: 'run' });
    expect(result.feedbackKey).toBe('robot.hint.unfinished');
    expect(simulation.check(result.state, 'programmed').reached).toBe(false);
  });

  test('il pezzo lasciato cadere torna nel vassoio', () => {
    const result = attempt(at('scavalca'), { type: 'grip', closed: false });
    expect(result.feedbackKey).toBe('robot.hint.dropped');
    expect(result.state).toMatchObject({ piece: 'tray', closed: false });
  });
});
