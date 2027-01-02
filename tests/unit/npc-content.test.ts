import { describe, expect, it } from 'vitest';
import {
  activitiesAt,
  newSave,
  meetsAll,
  type AreaDefinition,
  type DialogueDefinition,
  type NpcDefinition,
  roomAt,
} from '../../src/contracts';
// Le prove degli sblocchi usano le regole vere, anche con lo sblocco acceso.
import { lockedContent as content } from '../../src/content';
import campus from '../../src/content/areas/campus';
const garage = content.areas.get('garage')!;
import campusNpcs from '../../src/content/npcs/campus';
import garageNpcs from '../../src/content/npcs/garage';
import { PROJECTS, STAGES, campusFlags } from '../../src/npc/logic/campus';
import { advance, createWalker, plannerFor } from '../../src/npc/logic/routine';
import { createNavigator } from '../../src/navigation';
import { distanceTo } from '../../src/navigation/geometry';

const places: [AreaDefinition, NpcDefinition[]][] = [
  [campus, campusNpcs],
  [garage, garageNpcs],
];
const npcs = places.flatMap(([, list]) => list);

const dialogues = npcs.map((npc) => content.dialogues.get(npc.dialogueId!)!);

describe('i personaggi', () => {
  it('il banco propone l’attività di un favore solo dopo il sì', () => {
    for (const favour of content.favours.values()) {
      if (favour.target.kind !== 'activity') continue;
      const { activityId } = favour.target;
      const { stationId } = content.activities.get(activityId)!;
      const save = newSave();
      const offered = () => activitiesAt(stationId!, save, content).some((a) => a.id === activityId);
      // L’elica di Gino ha una postazione sua, che compare con il favore.
      if (stationId === 'gino') continue;
      expect(offered(), favour.id).toBe(false);
      save.favours.push(favour.id);
      expect(offered(), favour.id).toBe(true);
    }
  });

  it('hanno un saluto', () => {
    for (const npc of npcs) expect(content.texts.has(`npc.${npc.id}.hello.1`), npc.id).toBe(true);
  });

  it('per tutta la giornata girano fra muri e arredi senza attraversarli', () => {
    for (const [{ id }, list] of places) {
      const area = content.areas.get(id)!;
      for (const npc of list) {
        const plan = plannerFor(createNavigator(area));
        const seats = npc.routine.flatMap((step, i) => {
          const before = npc.routine.at(i - 1)!;
          return step.kind === 'stay' && step.animation === 'sit'
            ? [before.kind === 'walk' ? before.to : npc.start.position]
            : [];
        });
        const walker = createWalker(npc, plan);
        const day = npc.routine.reduce((sum, step) => sum + (step.kind === 'stay' ? step.seconds : 25), 0);
        for (let t = 0; t < day; t += 0.1) {
          advance(walker, npc.routine, 0.1, plan);
          const { x, z } = walker;
          // Alzandosi e sedendosi si passa per forza nel proprio posto.
          if (seats.some((seat) => Math.hypot(x - seat[0], z - seat[2]) < 1.3)) continue;
          const hit = area.colliders.find((c) => distanceTo(c, { x, z }) < 0.3);
          expect(hit, `${npc.id} in ${x.toFixed(1)},${z.toFixed(1)}`).toBeUndefined();
        }
      }
    }
  });

  it('passano da una stanza all’altra', () => {
    const area = content.areas.get('garage')!;
    for (const npc of garageNpcs) {
      const rooms = new Set(
        [npc.start.position, ...npc.routine.flatMap((s) => (s.kind === 'walk' ? [s.to] : []))].map(
          ([x, , z]) => roomAt(area.rooms, x, z)?.id,
        ),
      );
      expect(rooms.size, npc.id).toBeGreaterThan(1);
      expect(rooms.has(undefined), npc.id).toBe(false);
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
  const start = dialogue.entries.find((e) => meetsAll(e.when, save, content))!.nodeId;
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    const id = queue.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = dialogue.nodes.find((n) => n.id === id)!;
    const next = node.choices
      ? node.choices.filter((c) => meetsAll(c.when, save, content)).map((c) => c.next)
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
        times: completed ? 1 : 0,
        firstAt: null,
        lastAt: null,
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
    // Gli esercizi delle altre stanze, fatti uno dopo l'altro.
    const inOrder = [
      ...['led-circuit', 'robot-arm', 'network-safety', 'print-3d', 'drone-build'],
      ...['second-brain', 'concept-map', 'vibe-coding'],
    ];
    for (let done = 1; done <= inOrder.length; done++) {
      const save = newSave();
      for (const id of inOrder.slice(0, done))
        save.activities[id] = { ...progress([], true).activities['led-circuit']! };
      saves.push(meeting(save));
    }
    // Con i favori accettati, prima e dopo averli fatti.
    const asked = meeting(newSave());
    asked.favours.push(...content.favours.keys());
    const helped = structuredClone(asked);
    for (const { target } of content.favours.values())
      if (target.kind === 'activity')
        helped.activities[target.activityId] = { ...progress([], true).activities['led-circuit']! };
    saves.push(asked, helped);
    // La radio si può sintonizzare anche prima che Tullio la chieda.
    const tuned = meeting(newSave());
    tuned.minigames['radio-tuner'] = { reached: 1, best: [], plays: 1 };
    const tunedAsked = structuredClone(tuned);
    tunedAsked.favours.push(...content.favours.keys());
    saves.push(tuned, tunedAsked);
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
