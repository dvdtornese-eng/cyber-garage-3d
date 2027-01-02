import { BoxGeometry, Group, Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { BLINK_GAP, createBlink, EYES_SHUT } from '../../src/animation/blink';

const person = (shapes: Record<string, number> = { [EYES_SHUT]: 1 }) => {
  const root = new Group();
  const skin = new Mesh(new BoxGeometry());
  skin.morphTargetDictionary = shapes;
  skin.morphTargetInfluences = [0, 0];
  const lid = new Object3D();
  lid.name = 'lid_l';
  root.add(skin, lid);
  return { root, lid, weights: skin.morphTargetInfluences };
};

describe('palpebre', () => {
  it('si chiudono del tutto, poco e a intervalli diversi', () => {
    const { root, weights } = person();
    let turn = 0;
    const blink = createBlink(root, () => [0.5, 0.1, 0.9][turn++ % 3]!)!;
    const starts: number[] = [];
    let shut = 0;
    let closed = 0;
    for (let frame = 0; frame < 60 * 30; frame++) {
      blink.apply(1 / 60);
      const now = weights[1]!;
      if (now > 0 && shut === 0) starts.push(frame / 60);
      if (now === 1) closed++;
      shut = now;
    }
    const gaps = starts.slice(1).map((at, i) => at - starts[i]!);
    expect(starts.length).toBeGreaterThan(5);
    expect(closed).toBeGreaterThan(starts.length);
    expect(closed).toBeLessThan(starts.length * 4);
    expect(Math.min(...gaps)).toBeGreaterThan(BLINK_GAP.min);
    expect(Math.max(...gaps)).toBeLessThan(BLINK_GAP.max + 0.5);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1);
  });

  it('un movimento che le riporta a zero non vince, e il mezzo battito sulle ossa resta fermo', () => {
    const { root, lid, weights } = person();
    const blink = createBlink(root, () => 0)!;
    blink.apply(0.01);
    blink.apply(0.07);
    expect(weights[1]).toBe(1);
    weights[1] = 0;
    lid.rotation.x = 0.6;
    blink.apply(0.01);
    expect(weights[1]).toBe(1);
    expect(lid.rotation.x).toBeCloseTo(0);
  });

  it('senza la forma non tocca niente', () => {
    expect(createBlink(person({ smile: 0 }).root)).toBeNull();
  });
});
