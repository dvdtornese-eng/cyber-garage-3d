import { describe, expect, it } from 'vitest';
import { meetsAll, newSave, type SaveState } from '../../src/contracts';
import { content } from '../../src/content';
import texts from '../../src/content/texts/it/dialoghi';

const dialogues = [...content.dialogues.values()];

const done = (...ids: string[]): SaveState => {
  const save = newSave();
  for (const id of ids)
    save.activities[id] = {
      activityVersion: 1,
      simulationVersion: 1,
      completed: true,
      times: 1,
      firstAt: null,
      lastAt: null,
      completedModules: [],
      completionMode: {},
      current: null,
      checkpoint: null,
    };
  return save;
};
/** Tutto fatto: ogni attività con tutti i suoi moduli, ogni oggetto guardato, ogni favore, scoperta e gioco. */
const everything = (): SaveState => {
  const save = done(...content.activities.keys());
  for (const [id, activity] of content.activities)
    save.activities[id]!.completedModules = activity.modules.map((module) => module.id);
  save.exploredObjects = [...content.objects.keys()];
  save.favours = [...content.favours.keys()];
  save.discoveries = Object.fromEntries([...content.discoveries.keys()].map((id) => [id, 1]));
  save.minigames = Object.fromEntries(
    [...content.minigames.keys()].map((id) => [id, { reached: 99, best: [], plays: 1 }]),
  );
  return save;
};
const order = ['led-circuit', 'robot-arm', 'network-safety', 'print-3d', 'drone-build'];
const studio = ['second-brain', 'concept-map', 'vibe-coding'];
const saves = [
  ...order.map((_, i) => done(...order.slice(0, i))),
  ...studio.map((_, i) => done(...order, ...studio.slice(0, i + 1))),
  everything(),
];

describe('le domande dei dialoghi', () => {
  it('in ogni momento c’è una sola «Dove vado?» e un solo «Dammi un indizio»', () => {
    for (const dialogue of dialogues) {
      const hub = dialogue.nodes.find((node) => node.id === 'hub')!;
      for (const save of saves) {
        const shown = hub.choices!.filter((choice) => meetsAll(choice.when, save, content));
        for (const key of ['who', 'here', 'where', 'hint'])
          expect(
            shown.filter((c) => c.textKey === `dlg.common.${key}`),
            `${dialogue.id} ${key}`,
          ).toHaveLength(1);
        expect(shown.at(-1)?.next).toBeNull();
      }
    }
  });

  it('mai più di sette risposte insieme, per nessuna persona, in nessun punto del dialogo', () => {
    for (const dialogue of dialogues)
      for (const node of dialogue.nodes)
        for (const save of saves) {
          const shown = (node.choices ?? []).filter((choice) => meetsAll(choice.when, save, content));
          expect(shown.length, `${dialogue.id}/${node.id}`).toBeLessThanOrEqual(7);
        }
  });

  it('da ogni risposta si torna alle domande o si saluta, e «Giochiamo» porta a un gioco', () => {
    for (const dialogue of dialogues)
      for (const node of dialogue.nodes) {
        if (node.next) continue;
        const targets = node.choices!.map((choice) => choice.next);
        expect(targets, `${dialogue.id}/${node.id}`).toContain(null);
        if (node.id === 'play') expect(node.effects?.map((e) => e.kind)).toEqual(['play']);
        else if (node.id.startsWith('go-')) {
          expect(node.effects).toEqual([{ kind: 'activity', activityId: node.id.slice(3) }]);
          expect(content.activities.has(node.id.slice(3)), node.id).toBe(true);
        } else if (!targets.includes('who')) expect(targets, `${dialogue.id}/${node.id}`).toContain('hub');
      }
  });

  it('un’attività si apre solo dopo «Portami…», mai chiedendo soltanto', () => {
    for (const dialogue of dialogues)
      for (const node of dialogue.nodes)
        if (node.effects?.some((effect) => effect.kind === 'activity')) expect(node.id).toMatch(/^go-/);
  });

  it('le battute sono brevi, le risposte brevissime, e nessun testo resta orfano', () => {
    const used = new Set<string>();
    for (const dialogue of dialogues)
      for (const node of dialogue.nodes) {
        used.add(node.textKey);
        expect(content.texts.get(node.textKey)!.length, node.textKey).toBeLessThanOrEqual(160);
        for (const { textKey } of node.choices ?? []) {
          used.add(textKey);
          expect(content.texts.get(textKey)!.length, textKey).toBeLessThan(40);
        }
      }
    expect(Object.keys(texts).filter((key) => !used.has(key))).toEqual([]);
  });
});
