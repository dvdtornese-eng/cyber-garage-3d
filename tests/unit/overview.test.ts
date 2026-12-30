import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { BAR, createOverview } from '../../src/player/overview';

describe('la vista dall’alto', () => {
  it('a 1280x720 la barra in basso non copre la parete sud', () => {
    const area = content.areas.get('garage')!;
    const camera = new PerspectiveCamera(55, 1280 / 720, 0.1, 200);
    const overview = createOverview(camera);
    overview.enter(area, undefined);
    overview.toggle();
    overview.apply(0, true);
    camera.updateMatrixWorld();
    const seen = (x: number, z: number) => new Vector3(x, 0, z).project(camera);
    const { min, max } = area.bounds;
    for (const x of [min[0], max[0]]) {
      // In coordinate di schermo il fondo è -1.
      expect(seen(x, max[1]).y).toBeGreaterThan(-1 + 2 * BAR);
      expect(seen(x, min[1]).y).toBeLessThan(1);
      expect(Math.abs(seen(x, max[1]).x)).toBeLessThan(1);
    }
  });
});
