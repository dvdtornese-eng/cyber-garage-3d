import { describe, expect, it } from 'vitest';
import { planar, select } from '../../src/interaction/logic/select';

const c = (key: string, distance: number, radius = 2) => ({ key, distance, radius });

describe('scelta del bersaglio', () => {
  it('prende il più vicino a portata', () => {
    expect(select([c('a', 1.5), c('b', 1), c('far', 0.9, 0.5)], null)).toBe('b');
    expect(select([c('a', 3)], null)).toBeNull();
    expect(select([], 'a')).toBeNull();
  });

  it('non sfarfalla: tiene quello attuale finché un altro non è chiaramente più vicino', () => {
    expect(select([c('a', 1.2), c('b', 1.1)], 'a')).toBe('a');
    expect(select([c('a', 1.5), c('b', 1.1)], 'a')).toBe('b');
  });

  it('lo lascia solo un poco oltre il raggio', () => {
    expect(select([c('a', 2.2)], 'a')).toBe('a');
    expect(select([c('a', 2.2)], null)).toBeNull();
    expect(select([c('a', 2.3)], 'a')).toBeNull();
  });

  it('un personaggio si misura a terra, non dal punto del fumetto sopra la testa', () => {
    const distance = planar(0, 0, [1.2, 1.9, 1.6]);
    expect(distance).toBeCloseTo(2);
    expect(select([c('n:guida', distance, 2.2)], null)).toBe('n:guida');
  });

  it('ciò che si è chiesto vince su chi è più vicino, finché è a portata', () => {
    expect(select([c('n:ada', 0.5), c('i:banco', 1.4)], 'n:ada', 'i:banco')).toBe('i:banco');
    expect(select([c('n:ada', 0.5), c('i:banco', 2.4)], null, 'i:banco')).toBe('n:ada');
  });

  it('un bersaglio non più disponibile si perde subito', () => {
    expect(select([c('b', 1)], 'a')).toBe('b');
  });
});
