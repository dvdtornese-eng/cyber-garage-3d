import { describe, expect, it } from 'vitest';
import { newSave, type GameContext, type GameEvents, type Vec3 } from '../../src/contracts';
import { content } from '../../src/content';
import { createVoiceSystem } from '../../src/voce';
import { chooseVoice, NEUTRAL, pickItalianVoice, PROFILES, VOICE_CHOICES } from '../../src/voce/profiles';

const voice = (lang: string, localService: boolean, name = lang) =>
  ({ lang, localService, name, default: false }) as SpeechSynthesisVoice;

describe('scelta della voce', () => {
  it('solo italiana e locale', () => {
    expect(pickItalianVoice([voice('it-IT', false), voice('en-US', true)])).toBeNull();
    expect(pickItalianVoice([])).toBeNull();
    expect(pickItalianVoice([voice('it-CH', true), voice('it-IT', true)])?.lang).toBe('it-IT');
    expect(pickItalianVoice([voice('it_IT', true)])?.lang).toBe('it_IT');
  });
});

describe('voce di ogni persona', () => {
  const pool = [
    'Alice',
    'Federica',
    'Grandma',
    'Grandpa',
    'Reed',
    'Sandy',
    'Eddy',
    'Shelley',
    'Rocko',
    'Flo',
    'Luca',
  ].map((name) => voice('it-IT', true, name));
  // Le persone diverse, senza gli alias che condividono la voce di chi già c'è.
  const people = ['pixel', 'nives', 'tullio', 'miro', 'amal', 'byte', 'ada', 'rocco', 'lina', 'teo'];

  it('ogni persona ha la sua voce, e con la sua voce il tono è quello naturale', () => {
    const names = people.map((id) => chooseVoice(id, pool)!.voice.name);
    expect(new Set(names).size).toBe(people.length);
    expect(chooseVoice('pixel', pool)).toEqual({ voice: pool[1], tone: NEUTRAL });
  });

  it('senza la sua voce ripiega sulla voce di base, con il suo tono', () => {
    const base = [voice('it-IT', true, 'Alice')];
    expect(chooseVoice('byte', base)).toEqual({ voice: base[0], tone: PROFILES.byte });
    expect(chooseVoice('byte', [])).toBeNull();
  });

  it('il nome con la variante tra parentesi conta come il nome', () => {
    const named = [voice('it-IT', true, 'Eddy (Italiano)')];
    expect(chooseVoice('byte', named)?.voice.name).toBe('Eddy (Italiano)');
  });

  it('tutte le persone con un tono hanno una scelta di voce', () => {
    expect(Object.keys(VOICE_CHOICES).sort()).toEqual(Object.keys(PROFILES).sort());
  });
});

function setup() {
  const listeners = new Map<string, ((event: never) => void)[]>();
  const save = newSave();
  const where = { npc: [1, 0, 0] as Vec3 };
  const game = {
    content,
    save: { state: save },
    text: (key: string) => key,
    locate: (target: { kind: string }) => (target.kind === 'player' ? [0, 0, 0] : where.npc),
    events: {
      on(type: string, listener: (event: never) => void) {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
        return () => {};
      },
    },
  } as unknown as GameContext;
  const state = { voices: [] as SpeechSynthesisVoice[], activated: true, cancels: 0 };
  const spoken: SpeechSynthesisUtterance[] = [];
  const changed: (() => void)[] = [];
  const hidden: (() => void)[] = [];
  const doc = { hidden: false, addEventListener: (_: string, run: () => void) => hidden.push(run) };
  createVoiceSystem(game, {
    synth: {
      getVoices: () => state.voices,
      speak: (utterance) => spoken.push(utterance),
      cancel: () => state.cancels++,
      addEventListener: (_: string, run: unknown) => changed.push(run as () => void),
    },
    createUtterance: (text) => ({ text }) as SpeechSynthesisUtterance,
    document: doc as unknown as Document,
    activated: () => state.activated,
  });
  const emit = <K extends keyof GameEvents>(type: K, event: GameEvents[K]) =>
    listeners.get(type)?.forEach((run) => run(event as never));
  const bark = () => emit('npc:bark', { npcId: 'ada', textKey: 'saluto' });
  const arrive = () => {
    state.voices = [voice('it-IT', true)];
    changed.forEach((run) => run());
  };
  return { save, where, state, spoken, doc, hidden, emit, bark, arrive };
}

describe('sistema della voce', () => {
  it('aspetta voci, gesto, vicinanza, scheda in vista e impostazione accesa', () => {
    const game = setup();
    game.bark();
    game.arrive();
    game.state.activated = false;
    game.bark();
    game.state.activated = true;
    game.where.npc = [20, 0, 0];
    game.bark();
    game.where.npc = [1, 0, 0];
    game.doc.hidden = true;
    game.bark();
    game.doc.hidden = false;
    (game.save.settings as { voice?: boolean }).voice = false;
    game.bark();
    expect(game.spoken).toHaveLength(0);
    delete (game.save.settings as { voice?: boolean }).voice;
    game.bark();
    expect(game.spoken).toHaveLength(1);
    expect(game.spoken[0]).toMatchObject({ text: 'saluto', lang: 'it-IT', volume: 1 });
  });

  it('legge il dialogo, non il giocatore, e le chiacchiere non lo interrompono', () => {
    const game = setup();
    game.arrive();
    const dialogue = [...content.dialogues.values()][0]!;
    const node = dialogue.nodes.find((item) => item.speaker !== 'player')!;
    game.emit('dialogue:line', { npcId: 'ada', dialogueId: dialogue.id, nodeId: node.id });
    game.bark();
    expect(game.spoken.map((item) => item.text)).toEqual([node.textKey]);
    const cancels = game.state.cancels;
    game.emit('dialogue:ended', { npcId: 'ada', dialogueId: dialogue.id });
    expect(game.state.cancels).toBe(cancels + 1);
    game.bark();
    expect(game.spoken).toHaveLength(2);
  });

  it('a scheda nascosta tace', () => {
    const game = setup();
    game.doc.hidden = true;
    game.hidden.forEach((run) => run());
    expect(game.state.cancels).toBe(1);
  });
});
