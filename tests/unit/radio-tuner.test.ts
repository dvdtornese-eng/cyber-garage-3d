import { describe, expect, it } from 'vitest';
import texts from '../../src/content/texts/it/minigame-radio-tuner';
import radio from '../../src/content/minigames/radio-tuner';
import {
  levels as LEVELS,
  hidden,
  signal,
  startRadio,
  station,
  stationAt,
  tickRadio,
  turnDial,
  wave,
  type RadioLevel,
} from '../../src/minigames/radio-tuner/logic';

const FRAME = 1 / 30;

/** Un giocatore che gira la manopola verso la stazione, a venti punti al secondo. */
function play(level: RadioLevel, relaxed: boolean) {
  let state = startRadio();
  while (state.outcome === 'listening' && state.elapsed < 120) {
    const gap = stationAt(station(level, state), state.elapsed) - state.dial;
    state = turnDial(state, Math.max(-20 * FRAME, Math.min(20 * FRAME, gap)));
    state = tickRadio(level, state, FRAME, relaxed);
  }
  return state;
}

describe('La radio di Tullio', () => {
  it('ha sei livelli da tre stazioni, tutti vincibili, con e senza fretta', () => {
    expect(LEVELS).toHaveLength(6);
    LEVELS.forEach((level, index) => {
      expect(level.stations).toHaveLength(3);
      for (const relaxed of [false, true]) {
        const end = play(level, relaxed);
        expect(end.outcome, `livello ${index + 1}`).toBe('won');
        expect(end.elapsed).toBeLessThan(40);
      }
    });
  });

  it('non si vince a manopola ferma; al sesto la pila dura un minuto, senza fretta no', () => {
    for (const level of LEVELS) {
      let state = startRadio();
      for (let frame = 0; frame < 30 * 70; frame++) state = tickRadio(level, state, FRAME, false);
      expect(state.found).toBe(0);
      expect(state.outcome).toBe(level.minute ? 'battery' : 'listening');
    }
    let calm = startRadio();
    for (let frame = 0; frame < 30 * 70; frame++) calm = tickRadio(LEVELS[5]!, calm, FRAME, true);
    expect(calm.outcome).toBe('listening');
  });

  it('la stazione che si sposta va piano e resta entro il suo tratto', () => {
    const moving = { at: 50, drift: 4 };
    for (let t = 0; t < 60; t += FRAME) {
      const at = stationAt(moving, t);
      expect(Math.abs(at - 50)).toBeLessThanOrEqual(4 + 1e-9);
      expect(Math.abs(stationAt(moving, t + FRAME) - at)).toBeLessThanOrEqual(0.8 * FRAME + 1e-9);
    }
  });

  it('senza fretta la tolleranza raddoppia e la riga non si nasconde', () => {
    const level = LEVELS[0]!;
    const near = turnDial(startRadio(), 72 - 50 - 5);
    expect(signal(level, near, false)).toBeLessThan(1);
    expect(signal(level, near, true)).toBe(1);
    const covered = LEVELS[4]!.stations[0]!;
    expect(hidden(covered, 2.5, false)).toBe(true);
    expect(hidden(covered, 2.5, true)).toBe(false);
    expect(hidden(covered, 0.5, false)).toBe(false);
  });

  it('le forme si distinguono e le onde combaciano solo sullo stesso punto', () => {
    expect(wave(72, 0.3)).toBe(wave(72, 0.3));
    expect(wave(72, 0.9)).not.toBeCloseTo(wave(68, 0.9), 1);
    expect(new Set([wave(40, 0.31), wave(40, 0.31, 'saw'), wave(40, 0.31, 'square')]).size).toBe(3);
  });

  it('ogni testo che il gioco chiede è scritto', () => {
    for (let level = 1; level <= 6; level++)
      for (let n = 1; n <= 3; n++) expect(texts).toHaveProperty([`mg-radio.say.${level}.${n}`]);
    expect(radio.levels).toBe(LEVELS.length);
    for (const key of [radio.titleKey, radio.ruleKey, radio.placeKey, radio.recordKey])
      expect(texts).toHaveProperty([key]);
    for (const key of ['won', 'learned', 'battery']) expect(texts).toHaveProperty([`mg-radio.${key}`]);
  });
});
