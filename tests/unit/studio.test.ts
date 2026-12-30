import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import { actionTargets } from '../../src/activities/studio/brain';
import { demoView } from '../../src/activities/logic/demo';
import {
  currentPosition,
  perform,
  positions,
  solve,
  startSession,
  type Session,
} from '../../src/activities/logic/session';
import { demoActions, type SimAction } from '../../src/contracts';
import { onBoard, type BrainState } from '../../src/simulation/second-brain';

const activity = content.activities.get('second-brain')!;
const simulation = content.simulations.get('second-brain')!;
const all = positions(activity);
const step = (s: Session) => currentPosition(activity, s)!.step;
const bySelf = (s: Session) =>
  demoActions(step(s).demo).reduce((now, action) => perform(activity, simulation, now, action).session, s);
const helped = (mode: 'demo' | 'assisted') => (s: Session) =>
  solve(activity, simulation, s, step(s).id, mode).session;
const attempt = (state: unknown, action: SimAction) => simulation.apply(state as BrainState, action);
const at = (stepId: string) => {
  let s = startSession(activity, simulation);
  while (step(s).id !== stepId) s = helped('assisted')(s);
  return s;
};

describe('second brain', () => {
  test.each([
    ['self', bySelf],
    ['demo', helped('demo')],
    ['assisted', helped('assisted')],
  ] as const)('%s porta fino alla risposta', (_, play) => {
    const s = all.reduce((now) => play(now), startSession(activity, simulation));
    expect(s.progress.completed).toBe(true);
    expect((s.state as BrainState).seats).toBe(3);
  });

  test('l’appunto inutile resta nel cassetto, con una spiegazione', () => {
    const result = attempt(simulation.initial(), { type: 'collect', note: 'rumore' });
    expect(result.accepted).toBe(false);
    expect(result.feedbackKey).toBe('brain.hint.not-useful');
  });

  test('la nota lunga compare dopo i tre appunti e diventa tre note con due tagli', () => {
    expect(onBoard(simulation.initial() as BrainState)).toEqual([]);
    let state = at('taglia').state as BrainState;
    expect(onBoard(state)).toContain('lunga');
    state = attempt(state, { type: 'cut', at: 2 }).state as BrainState;
    state = attempt(state, { type: 'cut', at: 1 }).state as BrainState;
    expect(onBoard(state)).toEqual(['orari', 'posti', 'abitudini', 'zaino', 'cartello', 'rocco']);
  });

  test('si collegano solo note che parlano della stessa cosa, in qualunque ordine', () => {
    const state = at('quando').state;
    expect(attempt(state, { type: 'link', a: 'rocco', b: 'orari' }).feedbackKey).toBe('brain.hint.different');
    expect(attempt(state, { type: 'link', a: 'rocco', b: 'abitudini' }).accepted).toBe(true);
  });

  test('si segue il filo dalla nota dei posti, non a salti', () => {
    const state = at('segui').state;
    expect(attempt(state, { type: 'follow', note: 'zaino' }).feedbackKey).toBe('brain.hint.wrong-start');
    const started = attempt(state, { type: 'follow', note: 'posti' }).state;
    expect(attempt(started, { type: 'follow', note: 'rocco' }).feedbackKey).toBe('brain.hint.no-thread');
    expect(attempt(state, { type: 'answer', seats: 4 }).feedbackKey).toBe('brain.hint.count');
  });

  test('la dimostrazione indica i foglietti che sta per usare', () => {
    const s = at('quando');
    const view = demoView(simulation, s.progress.checkpoint, step(s).demo, 0, actionTargets);
    expect(view.highlights).toEqual(['abitudini', 'rocco']);
  });
});
