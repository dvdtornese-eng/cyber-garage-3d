import {
  type AnimationAction,
  AnimationClip,
  AnimationMixer,
  Group,
  Object3D,
  Vector3,
  VectorKeyframeTrack,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { crossfade, takeOver } from '../../src/animation/crossfade';
import { footBones, gaitScale, gaitSpeed, gaitTrack, soleBones } from '../../src/animation/gait';
import type { GameContext, ModelScope } from '../../src/contracts';

import { WALK_SPEED } from '../../src/npc/logic/routine';
import { MANNERS } from '../../src/npc/bearing';
import { createAvatar } from '../../src/player/avatar';
import { loadModel } from './glb';

/**
 * Muove il corpo a `speed` mentre l'animazione va a `scale` e misura di quanto striscia il piede
 * d'appoggio, in proporzione alla strada fatta nello stesso tempo.
 */
function slide(root: Object3D, clip: AnimationClip, speed: number, scale: number): number {
  const feet = soleBones(root);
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
      if (before.y > floor + 0.015 || now.y > floor + 0.015) continue;
      // In valore assoluto: strisciare avanti e poi indietro non si compensa.
      slid += Math.abs(now.z - before.z);
      travelled += speed * dt;
    }
  }
  return slid / travelled;
}

const PASSAGES = ['sit-down', 'stand-up'];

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
      expect(natural).toBeLessThan(2.3);
      expect(slide(scene, clip, WALK_SPEED, gaitScale(WALK_SPEED, natural))).toBeLessThan(0.25);
    },
  );

  it.each(['byte', 'pixel'])('%s cammina alla velocità delle persone, senza strisciare', async (name) => {
    const { scene, animations } = await loadModel(name);
    const clip = animations.find((a) => a.name === 'walk')!;
    const natural = gaitSpeed(scene, clip);
    expect(natural).toBeGreaterThan(1.05);
    expect(natural).toBeLessThan(1.35);
    expect(slide(scene, clip, WALK_SPEED, gaitScale(WALK_SPEED, natural))).toBeLessThan(0.15);
  });

  it.each(Object.entries(MANNERS))(
    '%s: seguendo la strada il piede a terra resta fermo',
    async (name, manner) => {
      const { scene, animations } = await loadModel(name);
      const clip = animations.find((a) => a.name === 'walk')!;
      const track = gaitTrack(scene, clip)!;
      const feet = soleBones(scene);
      const mixer = new AnimationMixer(scene);
      const action = mixer.clipAction(clip).setEffectiveTimeScale(0).play();
      const dt = 1 / 60;
      const frames = Array.from({ length: 360 }, (_, i) => {
        // Ogni secondo cambia passo: rallentando non si deve strisciare.
        const metres = manner.speed * dt * (i % 120 < 60 ? 1 : 0.4);
        action.time = track(action.time / clip.duration, metres) * clip.duration;
        mixer.update(dt);
        scene.position.z += metres;
        scene.updateMatrixWorld(true);
        return feet.map((foot) => foot.getWorldPosition(new Vector3()));
      });
      const floor = [0, 1].map((f) => Math.min(...frames.map((frame) => frame[f]!.y)));
      const slid: number[] = [];
      for (let i = 1; i < frames.length; i++) {
        const f = frames[i]![0]!.y - floor[0]! < frames[i]![1]!.y - floor[1]! ? 0 : 1;
        const [before, now] = [frames[i - 1]![f]!, frames[i]![f]!];
        if (Math.max(before.y, now.y) > floor[f]! + 0.015) continue;
        slid.push(Math.abs(now.z - before.z) / dt);
      }
      expect(slid.length).toBeGreaterThan(200);
      // Metri al secondo, in media: col passo a tempo erano da 0,16 a 0,27.
      expect(slid.reduce((sum, v) => sum + v, 0) / slid.length).toBeLessThan(0.05);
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
      expect(slide(scene, clip, speed, scale), name).toBeLessThan(0.25);
    }
  });

  it('se il modello ha «sedersi» e «alzarsi», si vedono per tutta la loro durata', async () => {
    const { scene, animations } = await loadModel('avatar-male');
    let backpack = scene.getObjectByName('backpack');
    if (!backpack) scene.add((backpack = Object.assign(new Object3D(), { name: 'backpack' })));
    // Movimenti finti ma riconoscibili: sedersi è fatto con lo stare in piedi, alzarsi con lo stare seduti.
    const as = (name: string, from: string, seconds: number) => {
      const clip = animations.find((candidate) => candidate.name === from)!.clone();
      Object.assign(clip, { name, duration: seconds });
      return clip;
    };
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
      load: async () => ({
        root: scene,
        // Quelli veri del modello, se ci sono, lasciano il posto a quelli finti.
        animations: [
          ...animations.filter((clip) => !PASSAGES.includes(clip.name)),
          as('sit-down', 'idle', 1.2),
          as('stand-up', 'sit', 1),
        ],
        placeholder: false,
      }),
    } as unknown as ModelScope;
    const avatar = await createAvatar(game, models);
    vi.unstubAllGlobals();

    const hips = (scene.getObjectByName('pelvis') ?? scene.getObjectByName('hips'))!;
    const after = (seconds: number, sitting: boolean) => {
      for (let t = 0; t < seconds - 1e-6; t += 0.025) avatar.animate(0.025, 0, 0, false, sitting);
      scene.updateMatrixWorld(true);
      return hips.getWorldPosition(new Vector3()).y;
    };
    const up = after(0.5, false);
    expect(avatar.riseSeconds).toBeCloseTo(1);
    // Finché dura «sedersi» comanda lui (qui è lo stare in piedi), poi si è seduti.
    expect(after(0.6, true)).toBeCloseTo(up, 1);
    const down = after(1.2, true);
    expect(down).toBeLessThan(up - 0.2);
    expect(after(0.5, false)).toBeCloseTo(down, 1);
    expect(after(1, false)).toBeCloseTo(up, 1);
    avatar.dispose();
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
      // Senza i movimenti per sedersi e alzarsi: si vede la dissolvenza di chi non li ha.
      load: async () => ({
        root: scene,
        animations: animations.filter((clip) => !PASSAGES.includes(clip.name)),
        placeholder: false,
      }),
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

  it('coi movimenti veri ci si siede per gradi, si resta seduti e si torna in piedi', async () => {
    for (const body of ['male', 'female']) {
      const { scene, animations } = await loadModel(`avatar-${body}`);
      expect(animations.map((clip) => clip.name)).toEqual(expect.arrayContaining(PASSAGES));
      vi.stubGlobal('document', {
        createElement: () => ({
          getContext: () => ({
            createRadialGradient: () => ({ addColorStop: () => {} }),
            fillRect: () => {},
          }),
        }),
      });
      const colors = { skin: '#c98', hair: '#321', shirt: '#f70', trousers: '#222', shoes: '#111' };
      const avatar = await createAvatar(
        {
          content: { models: new Map([[`avatar-${body}`, {}]]) },
          quality: { shadows: false },
          save: { state: { avatar: { body, hair: 'short', colors } } },
        } as unknown as GameContext,
        { load: async () => ({ root: scene, animations, placeholder: false }) } as unknown as ModelScope,
      );
      vi.unstubAllGlobals();

      const hips = (scene.getObjectByName('pelvis') ?? scene.getObjectByName('hips'))!;
      const after = (seconds: number, sitting: boolean) => {
        for (let t = 0; t < seconds - 1e-6; t += 0.025) avatar.animate(0.025, 0, 0, false, sitting);
        scene.updateMatrixWorld(true);
        return hips.getWorldPosition(new Vector3()).y;
      };
      const up = after(0.5, false);
      const halfway = after(0.5, true);
      const seated = after(1.5, true);
      expect(seated).toBeLessThan(up - 0.2);
      expect(halfway).toBeLessThan(up - 0.01);
      expect(halfway).toBeGreaterThan(seated + 0.05);
      expect(after(avatar.riseSeconds + 0.5, false)).toBeCloseTo(up, 1);
    }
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

  it('fra passo e corsa le gambe continuano ad aprirsi, senza incrociarsi a metà', async () => {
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

    // A metà fra le due andature, per qualche secondo: la massima apertura fra i piedi resta ampia.
    const feet = footBones(scene);
    const gaps: number[] = [];
    for (let i = 0; i < 240; i++) {
      avatar.animate(1 / 60, 1, 3.85, false, false);
      scene.updateMatrixWorld(true);
      const [left, right] = feet.map((foot) => scene.worldToLocal(foot.getWorldPosition(new Vector3())).z);
      gaps.push(left! - right!);
    }
    for (let from = 0; from < 240; from += 60) {
      const second = gaps.slice(from, from + 60);
      expect(Math.max(...second)).toBeGreaterThan(0.45);
      expect(Math.min(...second)).toBeLessThan(-0.45);
    }
  });

  it('cambiare idea a metà di un passaggio non fa scattare la posa, né affiorare quella di partenza', () => {
    const mixer = new AnimationMixer(new Group());
    const actions = ['idle', 'walk', 'sit'].map((name) => mixer.clipAction(new AnimationClip(name, 1, [])));
    const [idle, walk, sit] = actions;
    const weightOf = (a: AnimationAction) => (a.isScheduled() ? a.getEffectiveWeight() : 0);
    const run = (playing: AnimationAction, seconds: number) => {
      takeOver(playing, false);
      for (let t = 0; t < seconds - 1e-9; t += 0.05) {
        const before = actions.map(weightOf);
        crossfade(actions, playing, 0.05, 0.25);
        actions.forEach((a, i) => expect(Math.abs(weightOf(a) - before[i]!)).toBeLessThan(0.21));
        expect(actions.reduce((sum, a) => sum + weightOf(a), 0)).toBeCloseTo(1, 5);
      }
    };
    takeOver(idle!, true);
    run(walk!, 0.1);
    // Tre movimenti insieme: si ferma, si siede e riparte prima che i passaggi siano finiti.
    run(idle!, 0.05);
    run(sit!, 0.1);
    run(walk!, 0.5);
    expect(walk!.getEffectiveWeight()).toBe(1);
    expect(idle!.isScheduled()).toBe(false);
    expect(sit!.isScheduled()).toBe(false);
  });
});
