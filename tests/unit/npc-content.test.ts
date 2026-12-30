import { describe, expect, it } from 'vitest';
import {
  CHARACTER_ANIMATIONS,
  newSave,
  meetsAll,
  type ActivityDefinition,
  type AreaDefinition,
  type Collider,
  type DialogueDefinition,
  type GameContent,
  type ModelDefinition,
  type NpcDefinition,
  type Vec3,
} from '../../src/contracts';
import { content } from '../../src/content';
import campus from '../../src/content/areas/campus';
import garage from '../../src/content/areas/garage';
import campusNpcs from '../../src/content/npcs/campus';
import garageNpcs from '../../src/content/npcs/garage';
import { validateContent } from '../../src/content/validate';
import { PROJECTS, STAGES, campusFlags } from '../../src/npc/logic/campus';

const places: [AreaDefinition, NpcDefinition[]][] = [
  [campus, campusNpcs],
  [garage, garageNpcs],
];
const npcs = places.flatMap(([, list]) => list);

/** Arredi fissi delle due scene, da evitare anche dove l'area non li dichiara come ostacoli. */
const FURNITURE: Record<string, Collider[]> = {
  campus: [
    { kind: 'circle', center: [-9, -6], radius: 3 },
    { kind: 'circle', center: [10, 2], radius: 3.2 },
  ],
  garage: [
    ...[-6, -2, 2, 6].map((x): Collider => ({ kind: 'box', center: [x, -4], size: [2.4, 1.1] })),
    { kind: 'box', center: [0, 1], size: [3, 1.4] },
  ],
};
const dialogues = npcs.map((npc) => content.dialogues.get(npc.dialogueId!)!);

/** I contenuti degli altri lavori che i personaggi citano: qui bastano i loro nomi. */
const stubbed = (): GameContent => {
  const models = new Map(content.models);
  for (const npc of npcs)
    if (!models.has(npc.modelId))
      models.set(npc.modelId, {
        id: npc.modelId,
        url: 'x.glb',
        kind: 'mascot',
        credit: { author: 'original', license: 'original' },
        budget: { triangles: 1, kilobytes: 1, textureSize: 1 },
        animations: [...CHARACTER_ANIMATIONS],
      } satisfies ModelDefinition);
  const activities = new Map(content.activities);
  if (!activities.has('led-circuit'))
    activities.set('led-circuit', {
      id: 'led-circuit',
      modules: ['conoscere', 'posizionare', 'collegare'].map((id) => ({ id, steps: [] })),
    } as unknown as ActivityDefinition);
  const objects = new Map(content.objects);
  if (!objects.has('electronics-board'))
    objects.set('electronics-board', {
      id: 'electronics-board',
      parts: [],
      model: { kind: 'code', builder: 'x' },
    } as never);
  return { ...content, models, activities, objects };
};

describe('i personaggi', () => {
  it('hanno riferimenti, testi e dialoghi a posto', () => {
    const problems = validateContent(stubbed()).filter((p) => /^(npcs|dialogues|testo)/.test(p));
    expect(problems).toEqual([]);
    for (const npc of npcs) expect(content.texts.has(`npc.${npc.id}.hello.1`), npc.id).toBe(true);
  });

  it('camminano dentro la loro area, senza attraversare gli ostacoli', () => {
    for (const [area, list] of places)
      for (const npc of list) {
        const walks = npc.routine.filter((s) => s.kind === 'walk').map((s) => s.to);
        const route: Vec3[] = [npc.start.position, ...walks];
        route.slice(1).forEach((to, i) => {
          const from = route[i]!;
          for (let t = 0; t <= 1; t += 0.02) {
            const x = from[0] + (to[0] - from[0]) * t;
            const z = from[2] + (to[2] - from[2]) * t;
            const where = `${npc.id} in ${x.toFixed(1)},${z.toFixed(1)}`;
            expect(x > area.bounds.min[0] && x < area.bounds.max[0], where).toBe(true);
            expect(z > area.bounds.min[1] && z < area.bounds.max[1], where).toBe(true);
            for (const c of [...area.colliders, ...(FURNITURE[area.id] ?? [])]) {
              const inside =
                c.kind === 'circle'
                  ? Math.hypot(x - c.center[0], z - c.center[1]) < c.radius + 0.3
                  : Math.abs(x - c.center[0]) < c.size[0] / 2 + 0.3 &&
                    Math.abs(z - c.center[1]) < c.size[1] / 2 + 0.3;
              expect(inside, where).toBe(false);
            }
          }
        });
      }
  });

  it('il giro si chiude dove riparte', () => {
    for (const npc of npcs) {
      const last = npc.routine.filter((s) => s.kind === 'walk').at(-1);
      if (last) expect(last.to, npc.id).toEqual(npc.start.position);
    }
  });
});

/** Tutte le battute raggiungibili partendo dall'inizio scelto per questo salvataggio. */
function walk(dialogue: DialogueDefinition, save = newSave()): string[] {
  const start = dialogue.entries.find((e) => meetsAll(e.when, save))!.nodeId;
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    const id = queue.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = dialogue.nodes.find((n) => n.id === id)!;
    const next = node.choices
      ? node.choices.filter((c) => meetsAll(c.when, save)).map((c) => c.next)
      : [node.next];
    for (const n of next) if (n) queue.push(n);
  }
  return [...seen];
}

describe('i dialoghi', () => {
  it('ogni battuta si può ascoltare in qualche momento della partita', () => {
    const saves = [newSave()];
    for (let steps = 0; steps < PROJECTS.length * STAGES; steps++) {
      const save = newSave();
      Object.assign(save.world.flags, campusFlags({ visits: 2, steps, seen: 0 }));
      saves.push(save);
      const met = structuredClone(save);
      for (const npc of npcs) met.world.flags[`met-${npc.id}`] = true;
      saves.push(met);
    }
    const meeting = (save: ReturnType<typeof newSave>) => {
      for (const npc of npcs) save.world.flags[`met-${npc.id}`] = true;
      return save;
    };
    saves.push(meeting(newSave()));
    const progress = (completedModules: string[], completed: boolean) => {
      const save = newSave();
      save.activities['led-circuit'] = {
        activityVersion: 1,
        simulationVersion: 1,
        completed,
        completedModules,
        completionMode: {},
        current: null,
        checkpoint: null,
      };
      return save;
    };
    saves.push(progress([], false), progress(['conoscere', 'posizionare'], false), progress([], true));
    saves.push(
      meeting(progress([], false)),
      meeting(progress(['conoscere', 'posizionare'], false)),
      meeting(progress([], true)),
    );
    const explored = newSave();
    explored.exploredObjects.push('electronics-board');
    saves.push(explored, meeting(structuredClone(explored)));
    const news = meeting(newSave());
    news.world.flags['campus-news'] = true;
    saves.push(news);

    for (const dialogue of dialogues) {
      const heard = new Set(saves.flatMap((save) => walk(dialogue, save)));
      expect(
        dialogue.nodes.map((n) => n.id).filter((id) => !heard.has(id)),
        dialogue.id,
      ).toEqual([]);
    }
  });

  it('BYTE presenta le tre modalità di aiuto', () => {
    const text = content.texts.get('dlg.byte.modes')!;
    for (const mode of ['Provo da solo', 'Mostrami come si fa', 'Completalo per me'])
      expect(text).toContain(mode);
  });
});
