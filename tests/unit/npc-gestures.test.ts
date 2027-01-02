import { Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  GESTURES,
  GESTURE_EASE,
  createGesturer,
  poseAt,
  restingPose,
  type GesturePose,
} from '../../src/animation/gesture';
import campus, { POSTS as CAMPUS_POSTS } from '../../src/content/npcs/campus';
import garage, { POSTS as GARAGE_POSTS } from '../../src/content/npcs/garage';
import { RISE, advance, createWalker } from '../../src/npc/logic/routine';
import type { ModelDefinition, NpcDefinition, RoutineStep } from '../../src/contracts';

const channels = (pose: GesturePose): number[] => [
  ...Object.values(pose.left),
  ...Object.values(pose.right),
  pose.nod,
  pose.look,
  pose.tilt,
  pose.lean,
  pose.antenna,
];

/** Di sola testa o schiena: si vedono bene anche se si muovono poco. */
const SMALL = new Set(['straighten', 'tilt', 'interest']);

describe('gesti di chi lavora', () => {
  it.each(GESTURES)('%s si muove, senza scatti e senza contorsioni', (name) => {
    const pose = restingPose();
    let before = channels(poseAt(name, 0, pose));
    const low = [...before];
    const high = [...before];
    for (let frame = 1; frame <= 60 * 24; frame++) {
      const now = channels(poseAt(name, frame / 60, pose));
      now.forEach((value, i) => {
        // L'antenna freme in fretta, tutto il resto va piano.
        expect(Math.abs(value - before[i]!)).toBeLessThan(i === now.length - 1 ? 0.15 : 0.12);
        expect(Math.abs(value)).toBeLessThan(2.2);
        low[i] = Math.min(low[i]!, value);
        high[i] = Math.max(high[i]!, value);
      });
      before = now;
    }
    expect(Math.max(...high.map((value, i) => value - low[i]!))).toBeGreaterThan(
      SMALL.has(name) ? 0.15 : 0.3,
    );
  });

  /** Due braccia di due ossa e una testa: quanto basta per vedere che si muovono e tornano. */
  function body() {
    const root = new Object3D();
    const bones = ['head', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r'].map((name) => {
      const bone = new Object3D();
      bone.name = name;
      bone.position.set(0, 1, 0);
      return bone;
    });
    root.add(bones[0]!, bones[1]!, bones[3]!);
    bones[1]!.add(bones[2]!);
    bones[3]!.add(bones[4]!);
    return { root, bones };
  }
  const turned = (bones: Object3D[]) =>
    bones.reduce((sum, bone) => sum + bone.quaternion.angleTo(new Quaternion()), 0);

  it('si somma al movimento, si toglie e non si accumula', () => {
    const { root, bones } = body();
    const can = new Object3D();
    const gesturer = createGesturer(root, can)!;
    for (let frame = 0; frame < 120; frame++) {
      gesturer.restore();
      expect(turned(bones)).toBeCloseTo(0, 5);
      gesturer.apply(1 / 30, 'pilot');
    }
    expect(turned(bones)).toBeGreaterThan(1);
    expect(can.visible).toBe(false);
    // Lasciato il gesto, dopo poco non resta niente.
    for (let frame = 0; frame <= GESTURE_EASE * 30 + 1; frame++) {
      gesturer.restore();
      gesturer.apply(1 / 30, null);
    }
    expect(turned(bones)).toBeCloseTo(0, 5);
    gesturer.restore();
    gesturer.apply(1, 'sip');
    expect(can.visible).toBe(true);
  });

  it('alza il braccio in avanti rispetto al corpo, da qualunque parte sia girato', () => {
    for (const heading of [0, Math.PI / 2, Math.PI]) {
      const { root, bones } = body();
      root.rotation.y = heading;
      const hand = new Object3D();
      hand.position.set(0, -1, 0);
      bones[4]!.add(hand);
      root.updateMatrixWorld(true);
      const before = hand.getWorldPosition(new Vector3());
      createGesturer(root)!.apply(1, 'pilot');
      root.updateMatrixWorld(true);
      const moved = hand.getWorldPosition(new Vector3()).sub(before);
      expect(moved.dot(new Vector3(Math.sin(heading), 0, Math.cos(heading)))).toBeGreaterThan(0.3);
    }
  });
});

describe('posti di lavoro', () => {
  const posts = [...CAMPUS_POSTS, ...GARAGE_POSTS];
  const people = new Map<string, NpcDefinition>([...campus, ...garage].map((npc) => [npc.id, npc]));
  const models = import.meta.glob<ModelDefinition>('../../src/content/models/*.ts', {
    eager: true,
    import: 'default',
  });
  const clips = Object.values(models).flatMap((model) => model.animations ?? []);

  it('stanno dove la persona si ferma davvero, con un movimento che esiste', () => {
    for (const { npc, at, clip } of posts) {
      const { start, routine } = people.get(npc)!;
      const goals = routine.flatMap((step) => (step.kind === 'walk' ? [step.to] : []));
      const near = [start.position, ...goals].some(([x, , z]) => Math.hypot(x - at[0], z - at[2]) < 0.05);
      expect(near, `${npc} non passa da ${at.join(' ')}`).toBe(true);
      if (clip) expect(clips).toContain(clip);
    }
  });

  it('chi lavora ha sempre un gesto da fare: nessuno resta con le mani ferme', () => {
    for (const { id, start, routine } of people.values()) {
      let [x, , z] = start.position;
      // Il primo giro serve a sapere dove si è alla prima sosta.
      for (const step of [...routine, ...routine]) {
        if (step.kind === 'walk') [x, , z] = step.to;
        else if (step.animation === 'work')
          expect(
            posts.some((post) => post.npc === id && Math.hypot(x - post.at[0], z - post.at[2]) < 0.35),
            `${id} lavora senza gesto in ${x} ${z}`,
          ).toBe(true);
      }
    }
  });
});

describe('alzarsi', () => {
  const routine: RoutineStep[] = [
    { kind: 'stay', seconds: 2, animation: 'sit' },
    { kind: 'walk', to: [3, 0, 0] },
  ];

  it('chi era seduto si alza sul posto e solo dopo parte', () => {
    const walker = createWalker({ start: { position: [0, 0, 0], heading: 0 }, routine });
    advance(walker, routine, 2 + RISE / 2);
    expect(walker).toMatchObject({ animation: 'idle', x: 0 });
    advance(walker, routine, RISE / 2 + 0.5);
    expect(walker.animation).toBe('walk');
    expect(walker.x).toBeGreaterThan(0.4);
  });
});
