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
import { PARTS, PASSWORDS, readable, strangers, type NetState } from '../../src/simulation/network-safety';

const activity = content.activities.get('network-safety')!;
const simulation = content.simulations.get('network-safety')!;
const all = positions(activity);
const step = (s: Session) => currentPosition(activity, s)!.step;
const bySelf = (s: Session) =>
  demoActions(step(s).demo).reduce((now, action) => perform(activity, simulation, now, action).session, s);
const helped = (mode: 'demo' | 'assisted') => (s: Session) =>
  solve(activity, simulation, s, step(s).id, mode).session;
const attempt = (state: unknown, action: SimAction) => simulation.apply(state as NetState, action);
const initial = () => simulation.initial() as NetState;

describe('sicurezza e reti', () => {
  test.each([
    ['self', bySelf],
    ['demo', helped('demo')],
    ['assisted', helped('assisted')],
  ] as const)('%s porta fino alla segnalazione', (_, play) => {
    const s = all.reduce((now) => play(now), startSession(activity, simulation));
    expect(s.progress.completed).toBe(true);
    expect(s.state).toMatchObject({ reply: 'segnala', sealed: true, second: true });
  });

  test('il messaggio non salta tappe', () => {
    const result = attempt(initial(), { type: 'hop', id: 'server' });
    expect(result.accepted).toBe(false);
    expect(result.feedbackKey).toBe('net.hint.order');
  });

  test('il Wi-Fi protegge solo il primo tratto; la connessione cifrata tutti', () => {
    const state = initial();
    expect([readable(state, 'wifi'), readable(state, 'cavo'), readable(state, 'sito')]).toEqual([
      false,
      true,
      true,
    ]);
    const sealed = attempt(state, { type: 'seal' }).state as NetState;
    expect(readable(sealed, 'cavo')).toBe(false);
    expect(attempt(sealed, { type: 'inspect', id: 'cavo' }).feedbackKey).toBe('net.hint.closed.cavo');
  });

  test('gli sconosciuti escono solo con il router sistemato', () => {
    let state: unknown = initial();
    expect(strangers(state as NetState)).toBe(2);
    state = attempt(state, { type: 'router', setting: 'protection', value: 'none' }).state;
    expect(strangers(state as NetState)).toBe(3);
    state = attempt(state, { type: 'router', setting: 'protection', value: 'new' }).state;
    expect(simulation.check(state as NetState, 'secured').reached).toBe(false);
    state = attempt(state, { type: 'router', setting: 'password', value: 'strong' }).state;
    expect(strangers(state as NetState)).toBe(0);
    expect(simulation.check(state as NetState, 'secured').reached).toBe(true);
  });

  test('il router chiede due scelte in fila: la password, poi la protezione', () => {
    const { steps } = activity.modules.find((module) => module.id === 'rete')!;
    expect(steps.map((s) => demoActions(s.demo))).toEqual([
      [{ type: 'router', setting: 'password', value: 'strong' }],
      [{ type: 'router', setting: 'protection', value: 'new' }],
    ]);
  });

  test('una password debole lo dice, e serve anche il secondo controllo', () => {
    for (const id of PASSWORDS.filter((p) => p !== 'frase'))
      expect(attempt(initial(), { type: 'password', id }).feedbackKey).toBe(`net.hint.password.${id}`);
    const strong = attempt(initial(), { type: 'password', id: 'frase' }).state as NetState;
    expect(simulation.check(strong, 'strong').reached).toBe(false);
  });

  test('aprire o rispondere spiega la conseguenza e non chiude il passo', () => {
    for (const id of ['apri', 'rispondi']) {
      const result = attempt(initial(), { type: 'reply', id });
      expect(result.accepted).toBe(false);
      expect(result.feedbackKey).toBe(`net.hint.reply.${id}`);
    }
  });

  test('ogni parte del messaggio ha la sua spiegazione', () => {
    for (const id of PARTS) {
      const { feedbackKey } = attempt(initial(), { type: 'flag', id });
      expect(content.texts.has(feedbackKey!), id).toBe(true);
    }
  });

  test('gli indirizzi del messaggio finto non esistono davvero', () => {
    for (const key of ['net.mail.mittente', 'net.mail.target'])
      expect(content.texts.get(key)).toContain('.example');
  });
});
