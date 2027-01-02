import { describe, expect, it } from 'vitest';
import { MOUTH_SHAPES } from '../../src/contracts/acting';
import type { MouthCue } from '../../src/voce/babble/engine';
import { mouthAt, silentMouth, smoothMouth } from '../../src/voce/logic/mouth';

const cues: MouthCue[] = [
  { time: 0, shape: 'A' },
  { time: 0.2, shape: 'D' },
  { time: 0.5, shape: 'X' },
];

describe('labbra dai tempi del motore', () => {
  it('la m chiude la bocca, la a la apre', () => {
    const out = silentMouth();
    expect(mouthAt(cues, 0.1, out)['bocca-m']).toBe(1);
    expect(mouthAt(cues, 0.3, out)['mouth-open']).toBe(1);
    expect(mouthAt(cues, 0.3, out)['bocca-m']).toBe(0);
  });

  it('il riposo e il prima della battuta tengono la bocca ferma', () => {
    const out = silentMouth();
    expect(Object.values(mouthAt(cues, 0.6, out)).every((value) => value === 0)).toBe(true);
    expect(Object.values(mouthAt(cues, -0.1, out)).every((value) => value === 0)).toBe(true);
  });

  it('la bocca si avvicina alla forma voluta senza scatti', () => {
    const current = silentMouth();
    const target = { ...silentMouth(), 'mouth-open': 1 };
    smoothMouth(current, target, 0.01);
    expect(current['mouth-open']).toBeGreaterThan(0);
    expect(current['mouth-open']).toBeLessThan(1);
    smoothMouth(current, target, 1);
    expect(current['mouth-open']).toBeGreaterThan(0.99);
  });

  it('ha tutte e quattro le forme del gioco', () => {
    expect(Object.keys(silentMouth()).sort()).toEqual([...MOUTH_SHAPES].sort());
  });
});
