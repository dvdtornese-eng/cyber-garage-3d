import { BoxGeometry, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { coarse, figureRanges } from '../../src/rendering/coarse';

describe('versione rada per chi guarda da lontano', () => {
  it('lascia interi i triangoli lunghi, anche se sottili', () => {
    const strip = new BoxGeometry(3, 0.01, 0.01);
    strip.deleteAttribute('uv');
    const kept = coarse(strip, strip.index!.array, 0.06);
    // Restano le quattro facce lunghe; le due testate, più piccole di un cubetto, spariscono.
    expect(kept).toHaveLength(24);
  });

  it('non usa vertici nuovi né lascia triangoli schiacciati', () => {
    const ball = new SphereGeometry(0.2, 40, 40);
    const source = new Set(ball.index!.array);
    const kept = coarse(ball, ball.index!.array, 0.06);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((i) => source.has(i))).toBe(true);
    for (let i = 0; i < kept.length; i += 3) expect(new Set(kept.slice(i, i + 3)).size).toBe(3);
  });

  it('di una figura tiene la versione intera e la rada, una volta sola', () => {
    const body = new SphereGeometry(0.9, 60, 60);
    const whole = body.index!.count;
    const ranges = figureRanges(body)!;
    expect(ranges.near).toEqual([0, whole]);
    expect(ranges.far[0]).toBe(whole);
    expect(ranges.far[1]).toBeLessThan(whole);
    expect(figureRanges(body)).toBe(ranges);
    expect(body.index!.count).toBe(whole + ranges.far[1]);
  });
});
