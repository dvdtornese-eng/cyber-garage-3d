import { describe, expect, it } from 'vitest';
import {
  actionKey,
  KNOB_VALUES,
  nearestNotch,
  NOTCH_SQUARE,
  NOTCHES,
  notchX,
  pickAction,
  THRESHOLD,
  waveHeight,
  type Knob,
  type WavePick,
} from '../../src/activities/wave/logic';
import wave, { lit, type WaveState } from '../../src/simulation/wave';

const start = wave.initial();

/** Il gesto sul banco, mandato alla simulazione. */
function touch(state: WaveState, pick: WavePick): WaveState {
  const action = pickAction(pick, state);
  expect(action).not.toBeNull();
  const result = wave.apply(state, action!);
  expect(result.accepted).toBe(true);
  return result.state;
}

describe('banco delle onde: dal banco alla simulazione', () => {
  it('l’interruttore accende e spegne', () => {
    const on = touch(start, { part: 'switch' });
    expect(on.on).toBe(true);
    expect(touch(on, { part: 'switch' }).on).toBe(false);
  });

  it('ogni manopola gira su tutti i suoi numeri e torna al primo', () => {
    const key = { freq: 'freq', amp: 'amp', tune: 'receiver' } as const;
    for (const knob of Object.keys(KNOB_VALUES) as Knob[]) {
      let state = start;
      const seen = KNOB_VALUES[knob].map(() => (state = touch(state, { knob }))[key[knob]]);
      expect([...seen].sort()).toEqual([...KNOB_VALUES[knob]]);
      expect(state).toEqual(start);
    }
  });

  it('toccare la tacca o lasciare lì vicino il ricevitore cambia la distanza', () => {
    for (const n of NOTCHES) {
      expect(nearestNotch(notchX(n) + 0.5)).toBe(n);
      expect(nearestNotch(notchX(n) - 0.5)).toBe(n);
    }
    expect(nearestNotch(-9)).toBe(1);
    expect(nearestNotch(9)).toBe(3);
    expect(touch(start, { notch: 3 }).distance).toBe(3);
    expect(pickAction({ notch: 1 }, start)).toBeNull();
    expect(pickAction({ part: 'receiver' }, start)).toBeNull();
  });

  it('con i soli gesti si raggiungono i traguardi dei cinque passi', () => {
    let state = touch(start, { part: 'switch' });
    expect(wave.check(state, 'on').reached).toBe(true);
    state = touch(touch(state, { knob: 'freq' }), { knob: 'freq' });
    expect(wave.check(state, 'freq').reached).toBe(true);
    state = touch(touch(state, { knob: 'tune' }), { knob: 'tune' });
    expect(wave.check(state, 'tuned').reached).toBe(true);
    state = touch(state, { notch: nearestNotch(notchX(3)) });
    expect(wave.check(state, 'away').reached).toBe(true);
    state = touch(touch(state, { knob: 'amp' }), { knob: 'amp' });
    expect(wave.check(state, 'heard').reached).toBe(true);
  });

  it('i comandi della dimostrazione hanno il nome dei tasti', () => {
    expect(actionKey({ type: 'power' })).toBe('wave-power');
    expect(actionKey({ type: 'tune', value: 4 })).toBe('wave-tune-4');
  });

  it('lo schermo dice il vero: l’onda supera la soglia proprio quando la lucina può accendersi', () => {
    for (const amp of KNOB_VALUES.amp)
      for (const distance of NOTCHES) {
        const state = { on: true, freq: 2, receiver: 2, amp, distance };
        expect(waveHeight(amp, NOTCH_SQUARE[distance]) >= THRESHOLD).toBe(lit(state));
      }
  });
});
