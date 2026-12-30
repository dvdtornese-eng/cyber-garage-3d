import { AnimationClip, AnimationMixer, Group, Object3D, Vector3, VectorKeyframeTrack } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { footBones, gaitScale, gaitSpeed } from '../../src/animation/gait';
import type { GameContext, ModelScope } from '../../src/contracts';

import { WALK_SPEED } from '../../src/npc/logic/routine';
import { createAvatar } from '../../src/player/avatar';
import { loadModel } from './glb';

/**
 * Muove il corpo a `speed` mentre l'animazione va a `scale` e misura di quanto striscia il piede
 * d'appoggio, in proporzione alla strada fatta nello stesso tempo.
 */
function slide(root: Object3D, clip: AnimationClip, speed: number, scale: number): number {
  const feet = footBones(root);
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).setEffectiveTimeScale(scale).play();
  const dt = clip.duration / scale / 120;
  const frames = Array.from({ length: 121 }, () => {
    root.position.z += speed * dt;
    mixer.update(dt);
    root.updateMatrixWorld(true);
    return feet.map((foot) => foot.getWorldPosition(new Vector3()));
  });
  mixer.stopAllAction();
  let slid = 0;
  let travelled = 0;
  for (const foot of [0, 1]) {
    const floor = Math.min(...frames.map((f) => f[foot]!.y));
    for (let i = 1; i < frames.length; i++) {
      const [before, now] = [frames[i - 1]![foot]!, frames[i]![foot]!];
      if (before.y > floor + 0.06 || now.y > floor + 0.06) continue;
      slid += now.z - before.z;
      travelled += speed * dt;
    }
  }
  return Math.abs(slid) / travelled;
}

describe('il passo', () => {
  it('misura la velocità di un appoggio noto', () => {
    const root = new Group();
    for (const name of ['footl', 'footr']) {
      const foot = new Object3D();
      foot.name = name;
      root.add(foot);
    }
    // Ogni piede sta a terra mezzo giro arretrando di 1 m in 0,5 s, poi torna avanti per aria.
    const track = (name: string, z: number[], y: number[]) =>
      new VectorKeyframeTrack(
        `${name}.position`,
        [0, 0.5, 0.75, 1],
        z.flatMap((value, i) => [0, y[i]!, value]),
      );
    const clip = new AnimationClip('walk', 1, [
      track('footl', [0.5, -0.5, 0, 0.5], [0, 0, 0.4, 0]),
      new VectorKeyframeTrack(
        'footr.position',
        [0, 0.25, 0.5, 1],
        [0, 0, -0.5, 0, 0.4, 0, 0, 0, 0.5, 0, 0, -0.5],
      ),
    ]);
    expect(gaitSpeed(root, clip)).toBeCloseTo(2, 0);
  });

  it('riconosce anche i piedi chiamati foot_l e foot_r', () => {
    const root = new Group();
    for (const name of ['foot_l', 'foot_r', 'ball_l']) {
      const bone = new Object3D();
      bone.name = name;
      root.add(bone);
    }
    expect(footBones(root).map((bone) => bone.name)).toEqual(['foot_l', 'foot_r']);
  });

  it('non inventa niente per un modello senza piedi', () => {
    expect(gaitSpeed(new Group(), new AnimationClip('walk', 1, []))).toBe(0);
    expect(gaitScale(1.2, 0)).toBe(1);
  });

  it.each(['avatar-female', 'avatar-male', 'npc-ada', 'npc-nives', 'npc-miro', 'npc-tullio'])(
    'i piedi di %s non scivolano camminando',
    async (name) => {
      const { scene, animations } = await loadModel(name);
      const clip = animations.find((a) => a.name === 'walk')!;
      const natural = gaitSpeed(scene, clip);
      expect(natural).toBeGreaterThan(0.9);
      expect(natural).toBeLessThan(1.9);
      expect(slide(scene, clip, WALK_SPEED, gaitScale(WALK_SPEED, natural))).toBeLessThan(0.12);
    },
  );

  it('il giocatore non scivola né a passo né di corsa', async () => {
    const { scene, animations } = await loadModel('avatar-male');
    for (const [name, speed] of [
      ['walk', 3],
      ['run', 5.5],
    ] as const) {
      const clip = animations.find((a) => a.name === name)!;
      const scale = gaitScale(speed, gaitSpeed(scene, clip));
      expect(slide(scene, clip, speed, scale), name).toBeLessThan(0.15);
    }
  });

  it('sedersi è una dissolvenza, non uno scatto', async () => {
    const { scene, animations } = await loadModel('avatar-male');
    let backpack = scene.getObjectByName('backpack');
    if (!backpack) scene.add((backpack = Object.assign(new Object3D(), { name: 'backpack' })));
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({
          createRadialGradient: () => ({ addColorStop: () => {} }),
          fillRect: () => {},
        }),
      }),
    });
    const colors = { skin: '#c98', hair: '#321', shirt: '#f70', trousers: '#222', shoes: '#111' };
    const game = {
      content: { models: new Map([['avatar-male', {}]]) },
      quality: { shadows: false },
      save: { state: { avatar: { body: 'male', hair: 'short', colors } } },
    } as unknown as GameContext;
    const models = {
      load: async () => ({ root: scene, animations, placeholder: false }),
    } as unknown as ModelScope;
    const avatar = await createAvatar(game, models);
    vi.unstubAllGlobals();

    const hips = (scene.getObjectByName('pelvis') ?? scene.getObjectByName('hips'))!;
    const after = (seconds: number, sitting: boolean) => {
      for (let t = 0; t < seconds - 1e-6; t += 0.025) avatar.animate(0.025, 0, 0, false, sitting);
      scene.updateMatrixWorld(true);
      return hips.getWorldPosition(new Vector3()).y;
    };
    const up = after(0.1, false);
    expect(backpack.visible).toBe(true);
    const halfway = after(0.1, true);
    const seated = after(0.4, true);
    expect(seated).toBeLessThan(up - 0.1);
    expect(halfway).toBeLessThan(up - 0.01);
    expect(halfway).toBeGreaterThan(seated + 0.05);
    expect(backpack.visible).toBe(false);
    after(0.4, false);
    expect(backpack.visible).toBe(true);
  });

  it('atterrando e accovacciandosi usa i movimenti del modello', async () => {
    const { scene, animations } = await loadModel('avatar-male');
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({
          createRadialGradient: () => ({ addColorStop: () => {} }),
          fillRect: () => {},
        }),
      }),
    });
    const colors = { skin: '#c98', hair: '#321', shirt: '#f70', trousers: '#222', shoes: '#111' };
    const game = {
      content: { models: new Map([['avatar-male', {}]]) },
      quality: { shadows: false },
      save: { state: { avatar: { body: 'male', hair: 'short', colors } } },
    } as unknown as GameContext;
    const models = {
      load: async () => ({ root: scene, animations, placeholder: false }),
    } as unknown as ModelScope;
    const avatar = await createAvatar(game, models);
    vi.unstubAllGlobals();

    const hips = (scene.getObjectByName('pelvis') ?? scene.getObjectByName('hips'))!;
    const stance = { crouch: 0, air: 0, dip: 0, takeoff: 0, height: 0 };
    const step = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-6; t += 0.025) {
        avatar.animate(0.025, 0, 0, false, false, stance);
        stance.dip = Math.max(0, stance.dip - 0.1);
      }
      scene.updateMatrixWorld(true);
      return hips.getWorldPosition(new Vector3()).y;
    };
    const up = step(0.1);
    stance.dip = 1;
    expect(step(0.15)).toBeLessThan(up - 0.03);
    expect(step(0.7)).toBeCloseTo(up, 1);
  });
});
