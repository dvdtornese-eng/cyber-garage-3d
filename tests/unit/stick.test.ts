import { describe, expect, it } from 'vitest';
import { stickPush } from '../../src/player/logic/stick';

const push = (dx: number, dy: number) => stickPush({ forward: 0, side: 0 }, dx, dy, 60);

describe('la levetta a tocco', () => {
  it('vicino al centro non muove', () => {
    expect(push(0, 0)).toEqual({ forward: 0, side: 0 });
    expect(push(6, -6)).toEqual({ forward: 0, side: 0 });
  });

  it('in su si va avanti, a destra di lato, e oltre il bordo non si va più forte', () => {
    expect(push(0, -60).forward).toBeCloseTo(1);
    expect(push(0, -200).forward).toBeCloseTo(1);
    expect(push(60, 0).side).toBeCloseTo(1);
    expect(push(0, 60).forward).toBeCloseTo(-1);
  });

  it('a metà corsa si cammina piano', () => {
    const { forward } = push(0, -30);
    expect(forward).toBeGreaterThan(0.2);
    expect(forward).toBeLessThan(0.6);
  });
});
