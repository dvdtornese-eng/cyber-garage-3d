import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { checkDemos } from '../../src/content/validate';
import print, { type PrintState } from '../../src/simulation/print-3d';
import type { SimAction } from '../../src/contracts';

const run = (actions: SimAction[], from: PrintState = print.initial()) =>
  actions.reduce((state, action) => print.apply(state, action).state, from);

describe('stampa 3D', () => {
  it('le dimostrazioni portano in fondo tutti i passi', () => {
    expect(checkDemos(content.activities.get('print-3d')!, print)).toEqual([]);
  });

  it('non si parte con il piatto sporco o senza filo', () => {
    expect(print.apply(print.initial(), { type: 'start' }).feedbackKey).toBe('print.hint.dirty');
    expect(print.apply(run([{ type: 'clean' }]), { type: 'start' }).feedbackKey).toBe('print.hint.empty');
  });

  it('il pezzo caldo non si tocca', () => {
    const state = run([{ type: 'clean' }, { type: 'load' }, { type: 'start' }]);
    expect(print.apply(state, { type: 'take' }).feedbackKey).toBe('print.hint.hot');
    expect(run([{ type: 'cool' }, { type: 'take' }], state).removed).toBe(true);
  });

  it('prima si indica il difetto, poi si corregge; prima gli angoli, poi i fili', () => {
    const fix = (how: string) => ({ type: 'fix', how });
    expect(print.apply(print.initial(), fix('bed')).feedbackKey).toBe('print.hint.spot-first');
    const found = run([{ type: 'spot', where: 'corners' }]);
    expect(print.apply(found, fix('faster')).feedbackKey).toBe('print.hint.warp-faster');
    const flat = run([fix('bed')], found);
    expect(flat.warp).toBe(true);
    expect(print.apply(flat, fix('cooler')).feedbackKey).toBe('print.hint.spot-first');
    expect(run([{ type: 'spot', where: 'gap' }, fix('cooler')], flat).strings).toBe(true);
  });

  it('per ogni difetto si chiede una cosa per volta: prima il punto, poi la correzione', () => {
    const activity = content.activities.get('print-3d')!;
    for (const id of ['angoli', 'fili']) {
      const { steps } = activity.modules.find((module) => module.id === id)!;
      expect(steps.map((step) => step.actionTypes)).toEqual([['spot'], ['fix']]);
    }
    const found = run([{ type: 'spot', where: 'corners' }]);
    expect(print.check(found, 'warp-found').reached).toBe(true);
    expect(print.check(found, 'warp').reached).toBe(false);
  });

  it('si apre dal banco della sua stanza', () => {
    const bench = content.areas.get('garage')!.interactables.find((item) => item.id === 'printing-bench');
    expect(bench?.availability).toBe('ready');
    expect(bench?.actions).toContainEqual(expect.objectContaining({ activityId: 'print-3d' }));
  });
});
