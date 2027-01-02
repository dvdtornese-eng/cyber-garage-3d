// Chi si gira verso il giocatore fa i passi: le suole a terra non strisciano in tondo.
import { Group, Scene, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { meetsAll, newSave, type GameContext, type ModelScope } from '../../src/contracts';
import { lockedContent as content } from '../../src/content';
import system from '../../src/npc';
import { loadModel } from './glb';

const DT = 1 / 30;

const models: ModelScope = {
  load: async (id) => {
    if (id !== 'npc-ada') return { root: new Group(), animations: [], placeholder: true };
    const { scene, animations } = await loadModel(id);
    return { root: scene as Group, animations, placeholder: false };
  },
  dispose() {},
};

describe('girarsi sul posto', () => {
  it('Ada si volta del tutto verso chi le parla senza strisciare i piedi', async () => {
    const listeners = new Map<string, ((event: never) => void)[]>();
    const save = newSave();
    const player = [-5.7, 0, 25] as [number, number, number];
    const game = {
      content,
      quality: { maxNpcs: 8 },
      mode: 'world',
      events: {
        on(type: string, listener: (event: never) => void) {
          listeners.set(type, [...(listeners.get(type) ?? []), listener]);
          return () => {};
        },
        emit(type: string, event: unknown) {
          for (const listener of listeners.get(type) ?? []) listener(event as never);
        },
      },
      save: { state: save, update: (change: (draft: typeof save) => void) => change(save) },
      meets: (conditions: Parameters<typeof meetsAll>[0]) => meetsAll(conditions, save, content),
      provideAnchor: () => () => {},
      text: (key: string) => key,
      locate: () => player,
    };
    const npc = system(game as unknown as GameContext);
    const scene = new Scene();
    const garage = content.areas.get('garage')!;
    await npc.areaEntered!({ scene }, { ...garage, npcIds: ['ada'] }, garage.spawns.default, models);
    const ada = scene.getObjectByName('npc-ada')!;
    const feet = ['ball_l', 'ball_r'].map((name) => ada.getObjectByName(name) as Object3D);
    for (let i = 0; i < 30; i++) npc.update!(DT);

    // Finora il giocatore era lontano: adesso le arriva alle spalle.
    player[2] = -13.4;
    const from = ada.rotation.y;
    game.events.emit('experience:opened', { target: { kind: 'talk', npcId: 'ada' } });
    const frames: Vector3[][] = [];
    for (let i = 0; i < 90; i++) {
      npc.update!(DT);
      scene.updateMatrixWorld(true);
      frames.push(feet.map((foot) => new Vector3().setFromMatrixPosition(foot.matrixWorld)));
    }
    const turned = Math.abs(Math.atan2(Math.sin(ada.rotation.y - from), Math.cos(ada.rotation.y - from)));
    expect(turned).toBeGreaterThan(2.5);

    let slid = 0;
    for (const foot of [0, 1]) {
      const floor = Math.min(...frames.map((frame) => frame[foot]!.y));
      for (let i = 1; i < frames.length; i++) {
        const [a, b] = [frames[i - 1]![foot]!, frames[i]![foot]!];
        if (a.y - floor < 0.015 && b.y - floor < 0.015) slid += Math.hypot(b.x - a.x, b.z - a.z);
      }
    }
    expect(slid).toBeLessThan(0.08);
  });
});
