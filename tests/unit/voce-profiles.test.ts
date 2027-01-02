import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { BUBBLE_RANGE } from '../../src/ui/place';
import {
  audibleVolume,
  HEARING_RANGE,
  NEUTRAL,
  profileFor,
  PROFILES,
  speechSeconds,
} from '../../src/voce/profiles';

describe('profili delle voci', () => {
  it('ogni personaggio dei due quartieri ha il suo profilo', () => {
    for (const id of content.npcs.keys()) expect(PROFILES, id).toHaveProperty(id);
  });

  it('tono e velocità restano in una fascia che il browser accetta, senza deformare la voce', () => {
    for (const { pitch, rate } of Object.values(PROFILES)) {
      expect(pitch).toBeGreaterThanOrEqual(0.8);
      expect(pitch).toBeLessThanOrEqual(1.35);
      expect(rate).toBeGreaterThanOrEqual(0.85);
      expect(rate).toBeLessThanOrEqual(1.2);
    }
  });

  it('chi non si conosce parla neutro', () => {
    expect(profileFor('nessuno')).toBe(NEUTRAL);
    expect(profileFor('constructor')).toBe(NEUTRAL);
  });

  it('il volume scende con la distanza e oltre la portata è zero', () => {
    expect(HEARING_RANGE).toBe(BUBBLE_RANGE);
    expect(audibleVolume(0)).toBe(1);
    expect(audibleVolume(2)).toBe(1);
    expect(audibleVolume(5.25)).toBeCloseTo(0.75);
    expect(audibleVolume(8.5)).toBeCloseTo(0.5);
    expect(audibleVolume(8.6)).toBe(0);
    expect(audibleVolume(Infinity)).toBe(0);
  });

  it('stima la durata di una battuta', () => {
    expect(speechSeconds('a'.repeat(100))).toBeCloseTo(6.5);
    expect(speechSeconds('a'.repeat(100), 1.1)).toBeLessThan(6.5);
  });
});
