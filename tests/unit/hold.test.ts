import { Bone, Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createHold } from '../../src/player/hold';

/** Un braccio destro appeso, come basta alla presa: spalla, gomito, mano. */
function body() {
  const frame = new Group();
  const root = new Group();
  const [upper, lower, hand] = [new Bone(), new Bone(), new Bone()];
  upper.name = 'upperarm_r';
  lower.name = 'lowerarm_r';
  hand.name = 'hand_r';
  upper.position.set(-0.2, 1.4, 0);
  lower.position.set(0, -0.28, 0.01);
  hand.position.set(0, -0.28, -0.01);
  frame.add(root.add(upper.add(lower.add(hand))));
  return { frame, root, hand };
}

describe('la mano che tiene', () => {
  it('sale davanti al petto e l’oggetto la segue; lasciandolo se ne va', () => {
    const { frame, root, hand } = body();
    const hold = createHold(frame, root);
    const item = new Group();
    hold.set(item);
    for (let i = 0; i < 20; i++) hold.after(0.05, 1);
    frame.updateWorldMatrix(true, true);
    const at = new Vector3().setFromMatrixPosition(hand.matrixWorld);
    expect(at.z).toBeGreaterThan(0.2);
    expect(at.y).toBeGreaterThan(1);
    expect(item.getWorldPosition(new Vector3()).distanceTo(at)).toBeLessThan(0.01);
    hold.set(null);
    expect(item.parent).toBeNull();
  });
});
