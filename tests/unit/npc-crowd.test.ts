import { describe, expect, it } from 'vitest';
import { AnimationClip, BoxGeometry, Group, Mesh, Scene } from 'three';
import {
  CHARACTER_ANIMATIONS,
  meetsAll,
  newSave,
  type AreaDefinition,
  type GameContext,
  type ModelScope,
  type Vec3,
} from '../../src/contracts';
import { content } from '../../src/content';
import system from '../../src/npc';
import { createNavigator } from '../../src/navigation';
import { keepApart } from '../../src/player/logic/collision';

/** Due ingombri (0,28 m di raggio) si toccano a 0,56 m: più vicini di così si passano dentro. */
const TOUCH = 0.56;

const models: ModelScope = {
  load: async () => {
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(0.5, 1.7, 0.4).translate(0, 0.85, 0)));
    const animations = CHARACTER_ANIMATIONS.map((name) => new AnimationClip(name, 1, []));
    return { root, animations, placeholder: true };
  },
  dispose() {},
};

/** Il mondo con tutte le porte aperte e il giocatore dove si vuole. */
function world(area: AreaDefinition) {
  const listeners = new Map<string, ((event: never) => void)[]>();
  const save = newSave();
  let anchor: (id: string) => Vec3 | null = () => null;
  const game = {
    content,
    quality: { maxNpcs: 20 },
    mode: 'world',
    walking: false,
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
    meets: (conditions: Parameters<typeof meetsAll>[0]) => (void conditions, true),
    provideAnchor(_kind: string, locate: typeof anchor) {
      anchor = locate;
      return () => {};
    },
    player: [0, 0, 500] as Vec3,
    text: (key: string) => key,
    locate(): Vec3 {
      return this.player;
    },
  };
  const npcSystem = system(game as unknown as GameContext);
  const scene = new Scene();
  return {
    scene,
    game,
    npcSystem,
    enter: () => npcSystem.areaEntered!({ scene }, area, area.spawns.default, models),
    at: (id: string): [number, number] => {
      const [x, , z] = anchor(id)!;
      return [x, z];
    },
  };
}

const apart = (a: readonly [number, number], b: readonly [number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

describe.each(['campus', 'garage'])('in %s nessuno passa dentro un altro', (areaId) => {
  const area = content.areas.get(areaId)!;

  it('per mezz’ora di gioco: distanze rispettate, niente arredi attraversati, nessuno incastrato', async () => {
    const t = world(area);
    await t.enter();
    const ids = area.npcIds;
    // Solo dove si cammina: per sedersi e lavorare si entra apposta nei mobili.
    const open = createNavigator(area, { radius: 0.15 });
    const posts = ids.flatMap((id) => {
      const npc = content.npcs.get(id)!;
      return [npc.start.position, ...npc.routine.flatMap((s) => (s.kind === 'walk' ? [s.to] : []))];
    });
    let closest = Infinity;
    let pair = '';
    let inside = 0;
    let sharpest = 0;
    const yaws = t.scene.children.map((child) => child.rotation.y);
    const still = new Map(ids.map((id) => [id, { at: t.at(id), since: 0, longest: 0 }]));
    for (let frame = 0; frame < 36_000; frame++) {
      t.npcSystem.update!(0.05);
      t.scene.children.forEach((child, i) => {
        const turned = child.rotation.y - (yaws[i] ?? child.rotation.y);
        sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))));
        yaws[i] = child.rotation.y;
      });
      const now = ids.map((id) => t.at(id));
      now.forEach((a, i) => {
        for (let j = i + 1; j < now.length; j++)
          if (apart(a, now[j]!) < closest) {
            closest = apart(a, now[j]!);
            pair = `${ids[i]} e ${ids[j]} a ${frame / 20} s`;
          }
        const seen = still.get(ids[i]!)!;
        if (apart(a, seen.at) > 0.5) {
          seen.at = a;
          seen.since = frame;
        }
        seen.longest = Math.max(seen.longest, (frame - seen.since) / 20);
        if (!open.isFree({ x: a[0], z: a[1] }) && posts.every(([x, , z]) => apart(a, [x, z]) > 1.2)) inside++;
      });
    }
    expect(closest, pair).toBeGreaterThanOrEqual(TOUCH);
    // Chi è lontano si aggiorna più di rado: anche così nessuno si gira di colpo.
    expect(sharpest, 'svolta in un solo aggiornamento, in radianti').toBeLessThan(1.4);
    expect(inside, 'fotogrammi dentro un arredo, lontano da ogni posto').toBe(0);
    // Le soste più lunghe della routine stanno sotto il minuto: chi resta fermo di più è incastrato.
    const routines = ids.filter((id) => content.npcs.get(id)!.routine.some((s) => s.kind === 'walk'));
    for (const id of routines) expect(still.get(id)!.longest, `${id} fermo`).toBeLessThan(90);
  }, 120_000);
});

describe('il giocatore e le persone', () => {
  it('chi cammina contro una persona ferma le scivola accanto senza entrarci', () => {
    const person: Vec3 = [0, 1.9, 0];
    const point = { x: -2, z: 0.1 };
    let closest = Infinity;
    for (let frame = 0; frame < 200; frame++) {
      point.x += 3 * 0.05;
      keepApart(point, [person, null]);
      closest = Math.min(closest, Math.hypot(point.x, point.z));
    }
    expect(closest).toBeGreaterThan(TOUCH);
    expect(point.x).toBeGreaterThan(2);
  });

  it('chi è fermo e si sente spinto fa posto, poi torna dov’era', async () => {
    const t = world(content.areas.get('garage')!);
    await t.enter();
    t.npcSystem.update!(0.05);
    const [x, z] = t.at('amal-studio');
    // Il giocatore le si mette addosso, da sud.
    t.game.player = [x, 0, z + 0.65];
    for (let i = 0; i < 120; i++) t.npcSystem.update!(0.05);
    expect(apart(t.at('amal-studio'), [x, z + 0.65])).toBeGreaterThan(0.9);
    t.game.player = [0, 0, 500];
    for (let i = 0; i < 100; i++) t.npcSystem.update!(0.05);
    expect(apart(t.at('amal-studio'), [x, z])).toBeLessThan(0.05);
  });

  it('il segno di chi ha un favore non resta davanti a un gioco o a un dialogo', async () => {
    const t = world(content.areas.get('garage')!);
    await t.enter();
    const shown = () => {
      t.npcSystem.update!(0.05);
      let count = 0;
      t.scene.traverse((node) => {
        if (node.name === 'favour-mark' && node.visible) count++;
      });
      return count;
    };
    expect(shown()).toBeGreaterThan(0);
    t.game.mode = 'experience';
    expect(shown()).toBe(0);
    t.game.mode = 'world';
    t.game.walking = true;
    expect(shown()).toBe(0);
  });
});
