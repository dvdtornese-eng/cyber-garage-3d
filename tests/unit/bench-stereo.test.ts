import { describe, expect, it } from 'vitest';
import {
  actionTargets,
  cameraX,
  nearestSep,
  SEPS,
  sliderX,
  toAction,
  VIEWS,
} from '../../src/activities/stereo/commands';
import { ON_SCREEN, SCREEN, type ShapeId } from '../../src/activities/stereo/screens';
import texts from '../../src/content/texts/it/bench-stereo';
import stereo, { eyeShift, type StereoState } from '../../src/simulation/stereo';

const start: StereoState = {
  ...stereo.initial(),
  objects: [
    { id: 'cubo', nome: 'Cubo', distance: 1 },
    { id: 'sfera', nome: 'Sfera', distance: 2 },
    { id: 'cono', nome: 'Cono', distance: 4 },
  ],
};

describe('banco stereo', () => {
  it('ogni comando diventa un’azione che la simulazione accetta', () => {
    const state = [
      ...VIEWS.map((eye) => ({ eye })),
      { shape: 'cubo' },
      ...SEPS.map((sep) => ({ sep })),
    ].reduce((now, command) => {
      const result = stereo.apply(now, toAction(command));
      expect(result.accepted).toBe(true);
      return result.state;
    }, start);
    expect(state.eyes).toEqual(['left', 'right']);
    expect(state.picked).toBe('cubo');
    expect(stereo.apply(state, toAction({ shape: 'cono' })).accepted).toBe(false);
  });

  it('la dimostrazione accende il tasto giusto', () => {
    expect(actionTargets(toAction({ eye: 'left' }))).toEqual(['eye-left']);
    expect(actionTargets(toAction({ shape: 'cubo' }))).toEqual(['item-cubo']);
    expect(actionTargets(toAction({ sep: 0 }))).toEqual(['sep-0']);
  });

  it('eyeShift: opposto nei due occhi, nullo a zero, più grande da vicino', () => {
    expect(eyeShift(63, 1, 'left')).toBeCloseTo(0.15);
    expect(eyeShift(63, 1, 'right')).toBeCloseTo(-0.15);
    expect(eyeShift(0, 1, 'left')).toBeCloseTo(0);
    expect(eyeShift(63, 4, 'left')).toBeCloseTo(0.0375);
    expect(eyeShift(200, 2, 'left')).toBeCloseTo((0.15 * 200) / 63 / 2);
  });

  it('a 200 millimetri nessuna forma esce dallo schermetto', () => {
    for (const { id, distance } of start.objects) {
      const { x, width } = ON_SCREEN[id as ShapeId];
      for (const eye of ['left', 'right'] as const)
        expect(Math.abs(x + eyeShift(200, distance, eye)) + width / 2).toBeLessThanOrEqual(SCREEN.width / 2);
    }
  });

  it('il cursore si ferma sulla tacca più vicina e le telecamere non si compenetrano', () => {
    for (const sep of SEPS) expect(nearestSep(sliderX(sep))).toBe(sep);
    expect(nearestSep(sliderX(40))).toBe(63);
    expect(nearestSep(9)).toBe(200);
    // Il corpo è largo 0,3.
    expect(cameraX(0, 'right') - cameraX(0, 'left')).toBeGreaterThanOrEqual(0.3);
    expect(cameraX(200, 'right')).toBeGreaterThan(cameraX(63, 'right'));
  });

  it('ogni forma, occhio e tacca ha il suo testo', () => {
    for (const key of [
      ...VIEWS.map((eye) => `bench.stereo.eye.${eye}`),
      ...start.objects.map((object) => `bench.stereo.shape.${object.id}`),
      ...SEPS.flatMap((sep) => [`bench.stereo.separation.${sep}`, `bench.stereo.mark.${sep}`]),
    ])
      expect(texts).toHaveProperty([key]);
  });
});
