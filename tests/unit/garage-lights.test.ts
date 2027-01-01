import { DirectionalLight } from 'three';
import { expect, it } from 'vitest';
import { content } from '../../src/content';
import { buildLights } from '../../src/world/garage/lights';

it('le ombre si stringono sulla stanza e dall’alto tornano su tutta la pianta', () => {
  const { bounds, rooms } = content.areas.get('garage')!;
  const lights = buildLights({ bounds });
  const sun = lights.objects.find((light) => light instanceof DirectionalLight) as DirectionalLight;
  const { camera } = sun.shadow;
  const whole = camera.right;
  for (const room of rooms!) {
    lights.cover(room);
    expect(camera.right).toBeLessThan(whole);
    expect(camera.right - camera.left).toBeGreaterThan(room.max[0] - room.min[0]);
    expect(sun.target.position.x).toBeCloseTo((room.min[0] + room.max[0]) / 2);
    expect(sun.target.position.z).toBeCloseTo((room.min[1] + room.max[1]) / 2);
  }
  lights.cover();
  expect(camera.right).toBe(whole);
});
