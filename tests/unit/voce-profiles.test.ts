import { describe, expect, it } from 'vitest';
import { VOICES, voiceFor } from '../../src/voce/profiles';

describe('voci delle persone', () => {
  it('ogni persona di base ha una voce sua', () => {
    const names = Object.values(VOICES).map((voice) => `${voice.style}/${voice.voice}`);
    expect(names).toHaveLength(8);
    expect(new Set(names).size).toBe(8);
  });

  it('le varianti prendono la voce della persona di base', () => {
    expect(voiceFor('amal-studio')).toEqual(voiceFor('amal'));
    expect(voiceFor('miro-rete')).toEqual(voiceFor('miro'));
  });

  it('chi non ha una voce prende la riserva', () => {
    expect(voiceFor('nessuno')).toEqual({ style: 'sim', voice: 'kiki' });
  });
});
