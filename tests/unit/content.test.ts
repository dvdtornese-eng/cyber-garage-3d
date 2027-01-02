import { describe, expect, it } from 'vitest';
import type { ActivityDefinition, AreaDefinition, GameContent, Simulation } from '../../src/contracts';
import { byId, content, mergeTexts } from '../../src/content';
import { validateContent } from '../../src/content/validate';
import { example } from '../fixtures/example';

const change = <K extends keyof GameContent>(key: K, id: string, patch: object): GameContent => {
  const map = new Map(example[key] as ReadonlyMap<string, object>);
  map.set(id, { ...map.get(id), ...patch });
  return { ...example, [key]: map };
};
const activity = example.activities.get('light-the-lamp') as ActivityDefinition;
const area = example.areas.get('room') as AreaDefinition;

describe('contenuti del gioco', () => {
  it('sono tutti validi', () => {
    expect(validateContent(content)).toEqual([]);
  });
});

describe('controllo dei contenuti', () => {
  it("accetta l'esempio", () => {
    expect(validateContent(example)).toEqual([]);
  });

  it.each<[string, GameContent, RegExp]>([
    ['testo mancante', change('objects', 'lamp', { nameKey: 'nope' }), /testo «nope» non esiste/],
    ['riferimento mancante', change('npcs', 'guide', { modelId: 'nope' }), /modello «nope» non esiste/],
    [
      'parola vietata',
      { ...example, texts: new Map([...example.texts, ['x', 'Le tue missioni']]) },
      /testo\/x/,
    ],
    [
      'arrivo fuori',
      change('areas', 'room', { spawns: { default: { position: [9, 0, 0], heading: 0 } } }),
      /fuori/,
    ],
    ['traguardo senza condizioni', change('achievements', 'first-light', { when: [] }), /non dice quando/],
    [
      'traguardo impossibile',
      change('achievements', 'first-light', { when: [{ kind: 'minigame-done', minigameId: 'nope' }] }),
      /minigioco «nope» non esiste/,
    ],
    ['attività vuota', change('activities', activity.id, { modules: [] }), /non ha moduli/],
    [
      'postazione senza azioni',
      change('areas', 'room', { interactables: [{ ...area.interactables[0], actions: [] }] }),
      /non fa nulla/,
    ],
    [
      'modello pesante',
      change('models', 'person', { budget: { triangles: 1e6, kilobytes: 1, textureSize: 1 } }),
      /oltre/,
    ],
    [
      'fonte mancante',
      change('models', 'person', { credit: { author: 'x', license: 'CC0-1.0' } }),
      /manca la pagina di origine/,
    ],
  ])('segnala: %s', (_name, broken, message) => {
    expect(validateContent(broken).join('\n')).toMatch(message);
  });

  it("segnala una dimostrazione che non raggiunge l'obiettivo", () => {
    const lamp = example.simulations.get('lamp') as Simulation;
    const broken = { ...lamp, check: () => ({ reached: false, feedbackKeys: [] }) };
    expect(validateContent({ ...example, simulations: new Map([['lamp', broken]]) }).join()).toMatch(
      /non raggiunge/,
    );
  });

  it('segnala una simulazione non deterministica', () => {
    const lamp = example.simulations.get('lamp') as Simulation;
    let calls = 0;
    const random = { ...lamp, initial: () => ({ battery: false, on: false, seed: calls++ }) };
    expect(validateContent({ ...example, simulations: new Map([['lamp', random]]) }).join()).toMatch(
      /diversi/,
    );
  });

  it('rifiuta i doppioni', () => {
    expect(() => byId({ a: { id: 'x' }, b: [{ id: 'x' }] })).toThrow(/doppio/);
    expect(() => mergeTexts({ a: { k: '1' }, b: { k: '2' } })).toThrow(/doppio/);
  });
});
