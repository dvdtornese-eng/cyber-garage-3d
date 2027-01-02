import { AnimationMixer, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCarriage } from '../../src/animation/carriage';
import { createGesturer } from '../../src/animation/gesture';
import { content } from '../../src/content';
import { MANNERS } from '../../src/npc/bearing';
import { loadModel } from './glb';

const people = [...new Set([...content.npcs.values()].map((npc) => npc.modelId))].filter(
  (id) => !/byte|pixel/.test(id),
);

describe('ognuno a modo suo', () => {
  it('ogni persona ha un portamento, e non ce ne sono due uguali', () => {
    for (const id of people) expect(MANNERS[id], id).toBeDefined();
    const seen = new Set(Object.values(MANNERS).map(({ lean, out, speed }) => `${lean} ${out} ${speed}`));
    expect(seen.size).toBe(Object.keys(MANNERS).length);
    expect(new Set(Object.values(MANNERS).map((m) => m.habit)).size).toBe(Object.keys(MANNERS).length);
  });

  it.each(Object.keys(MANNERS))('%s: il vizio porta le mani dove servono e poi tutto torna', async (id) => {
    const { scene, animations } = await loadModel(id);
    scene.updateMatrixWorld(true);
    const manner = MANNERS[id]!;
    const carriage = createCarriage(scene, manner)!;
    const gesturer = createGesturer(scene)!;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(animations.find((clip) => clip.name === 'idle')!).play();
    mixer.update(0.4);
    const at = (name: string) => {
      scene.updateMatrixWorld(true);
      return scene.getObjectByName(name)!.getWorldPosition(new Vector3());
    };
    const feet = [at('foot_l'), at('foot_r')];
    const still = at('middle_01_r');
    carriage.apply(0, 0);
    // Piegarsi non sposta i piedi.
    expect(at('foot_l').distanceTo(feet[0]!)).toBeLessThan(1e-6);
    expect(at('foot_r').distanceTo(feet[1]!)).toBeLessThan(1e-6);
    let closest = Infinity;
    for (let i = 0; i < 40; i++) {
      gesturer.restore();
      gesturer.apply(0.05, manner.habit);
      const hand = at('middle_01_r');
      // Mai una mano dentro la testa.
      closest = Math.min(closest, hand.distanceTo(at('eye_r')));
    }
    expect(at('middle_01_r').distanceTo(still)).toBeGreaterThan(0.1);
    expect(closest).toBeGreaterThan(0.03);
    gesturer.restore();
    carriage.restore();
    expect(at('middle_01_r').distanceTo(still)).toBeLessThan(1e-3);
  });
});
