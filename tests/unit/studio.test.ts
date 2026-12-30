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
import { actionTargets as mapTargets } from '../../src/activities/studio/map';
import { onBoard, type BrainState } from '../../src/simulation/second-brain';
import { counted, sign, truly, type VibeState } from '../../src/simulation/vibe-coding';
import { RIGHT, WRONG, threads, type MapState } from '../../src/simulation/concept-map';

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

describe('mappa concettuale', () => {
  const map = content.activities.get('concept-map')!;
  const rules = content.simulations.get('concept-map')!;
  const steps = positions(map);
  const current = (s: Session) => currentPosition(map, s)!.step;
  const own = (s: Session) =>
    demoActions(current(s).demo).reduce((now, action) => perform(map, rules, now, action).session, s);
  const help = (mode: 'demo' | 'assisted') => (s: Session) =>
    solve(map, rules, s, current(s).id, mode).session;
  const until = (stepId: string) => {
    let s = startSession(map, rules);
    while (current(s).id !== stepId) s = help('assisted')(s);
    return s.state as MapState;
  };
  const tryOn = (state: MapState, action: SimAction) => rules.apply(state, action);

  test.each([
    ['self', own],
    ['demo', help('demo')],
    ['assisted', help('assisted')],
  ] as const)('%s porta alla mappa corretta', (_, play) => {
    const s = steps.reduce((now) => play(now), startSession(map, rules));
    expect(s.progress.completed).toBe(true);
    expect(threads(s.state as MapState)).toContain(RIGHT);
    expect(threads(s.state as MapState)).not.toContain(WRONG);
  });

  test('le domande sbagliate spiegano perché', () => {
    const state = rules.initial() as MapState;
    expect(tryOn(state, { type: 'choose', card: 'garage' }).feedbackKey).toBe('cmap.hint.garage');
    expect(tryOn(state, { type: 'choose', card: 'preferito' }).feedbackKey).toBe('cmap.hint.preferito');
  });

  test('un legame vale da entrambi i capi, ma con la parola giusta', () => {
    const state = until('meno');
    const link = (a: string, word: string, b: string) => tryOn(state, { type: 'relate', a, word, b });
    expect(link('occupati', 'meno', 'posti').accepted).toBe(true);
    expect(link('posti', 'da', 'occupati').feedbackKey).toBe('cmap.hint.word');
    expect(link('posti', 'meno', 'cartello').feedbackKey).toBe('cmap.hint.pair');
  });

  test('il filo falso compare a mappa fatta e va tagliato prima di rifarlo', () => {
    expect(threads(until('resto'))).not.toContain(WRONG);
    const state = until('taglia');
    expect(threads(state)).toContain(WRONG);
    expect(tryOn(state, { type: 'unlink', wire: threads(state)[0]! }).feedbackKey).toBe(
      'cmap.hint.true-wire',
    );
    const early = tryOn(state, { type: 'relate', a: 'zaino', word: 'fra', b: 'occupati' });
    expect(early.feedbackKey).toBe('cmap.hint.cut-first');
  });

  test('la dimostrazione indica il filo da tagliare', () => {
    expect(mapTargets({ type: 'unlink', wire: WRONG })).toEqual(['wire-zaino>liberi']);
  });
});

describe('vibe coding', () => {
  const code = content.activities.get('vibe-coding')!;
  const rules = content.simulations.get('vibe-coding')!;
  const steps = positions(code);
  const current = (s: Session) => currentPosition(code, s)!.step;
  const own = (s: Session) =>
    demoActions(current(s).demo).reduce((now, action) => perform(code, rules, now, action).session, s);
  const help = (mode: 'demo' | 'assisted') => (s: Session) =>
    solve(code, rules, s, current(s).id, mode).session;
  const until = (stepId: string) => {
    let s = startSession(code, rules);
    while (current(s).id !== stepId) s = help('assisted')(s);
    return s.state as VibeState;
  };
  const tryOn = (state: VibeState, action: SimAction) => rules.apply(state, action);

  test.each([
    ['self', own],
    ['demo', help('demo')],
    ['assisted', help('assisted')],
  ] as const)('%s porta a un cartello che dice il vero', (_, play) => {
    const s = steps.reduce((now) => play(now), startSession(code, rules));
    const state = s.state as VibeState;
    expect(s.progress.completed).toBe(true);
    expect(sign(state)).toBe(truly(state) > 0 ? 'free' : 'busy');
  });

  test('senza programma il cartello è spento e i posti non si toccano', () => {
    const state = rules.initial() as VibeState;
    expect(sign(state)).toBeNull();
    expect(tryOn(state, { type: 'seat', seat: 0, who: 'person' }).accepted).toBe(false);
  });

  test('il primo programma conta come libero il posto con lo zaino', () => {
    const state = until('errore');
    expect(truly(state)).toBe(0);
    expect(counted(state)).toBe(1);
    expect(sign(state)).toBe('free');
  });

  test('il cartello cambia davvero secondo la richiesta scelta', () => {
    const state = until('richiesta');
    const better = tryOn(state, { type: 'improve', card: 'zaini' }).state as VibeState;
    expect(sign(better)).toBe('busy');
    const lazy = tryOn(state, { type: 'improve', card: 'sempre' });
    const emptied = tryOn(lazy.state as VibeState, { type: 'seat', seat: 0, who: 'none' }).state as VibeState;
    expect(sign(emptied)).toBe('busy');
    expect(rules.check(emptied, 'improved').reached).toBe(false);
    expect(tryOn(state, { type: 'improve', card: 'meglio' }).feedbackKey).toBe('vibe.hint.meglio');
  });
});
