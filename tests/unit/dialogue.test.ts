import { describe, expect, it } from 'vitest';
import { newSave, type DialogueDefinition, type SaveState } from '../../src/contracts';
import { startConversation } from '../../src/dialogue/runtime';
import { example } from '../fixtures/example';

const hello = example.dialogues.get('guide-hello') as DialogueDefinition;

function start(dialogue = hello, state: SaveState = newSave()) {
  const events: Array<[string, unknown]> = [];
  const conversation = startConversation({
    npcId: 'guide',
    dialogue,
    content: example,
    save: { state, update: (change) => change(state) },
    events: { emit: (type, event) => void events.push([type, event]) },
  });
  const names = () => events.map(([type]) => type);
  return { conversation, events, names, state };
}

describe('conversazione', () => {
  it('parte dall’inizio, applica gli effetti e annuncia la battuta', () => {
    const { conversation, events, state } = start();
    expect(conversation.line?.node.id).toBe('hello');
    expect(conversation.line?.step).toBe('choices');
    expect(state.world.flags['met-guide']).toBe(true);
    expect(events).toEqual([
      ['dialogue:line', { npcId: 'guide', dialogueId: 'guide-hello', nodeId: 'hello' }],
      ['sound', { cue: 'dialogue-line' }],
    ]);
  });

  it('la volta dopo parte dalla voce con le condizioni soddisfatte', () => {
    const state = newSave();
    state.world.flags['met-guide'] = true;
    const { conversation } = start(hello, state);
    expect(conversation.line?.node.id).toBe('again');
    expect(conversation.line?.step).toBe('end');
  });

  it('una risposta porta avanti; l’ultima battuta chiude', () => {
    const { conversation, names } = start();
    expect(conversation.choose(0)?.node.id).toBe('again');
    expect(conversation.advance()).toBeNull();
    expect(names().filter((name) => name === 'dialogue:ended')).toHaveLength(1);
    conversation.end();
    expect(conversation.advance()).toBeNull();
    expect(names().filter((name) => name === 'dialogue:ended')).toHaveLength(1);
  });

  it('la risposta con next null chiude subito', () => {
    const { conversation, names } = start();
    expect(conversation.choose(1)).toBeNull();
    expect(conversation.line).toBeNull();
    expect(names().at(-1)).toBe('dialogue:ended');
  });

  it('ignora una risposta che non c’è e non salta le risposte', () => {
    const { conversation, names } = start();
    const line = conversation.line;
    expect(conversation.choose(7)).toBe(line);
    expect(conversation.advance()).toBe(line);
    expect(names()).not.toContain('dialogue:ended');
  });

  it('mostra solo le risposte le cui condizioni valgono, dopo gli effetti', () => {
    const dialogue: DialogueDefinition = {
      id: 'filtered',
      entries: [{ nodeId: 'a' }],
      nodes: [
        {
          id: 'a',
          speaker: 'guide',
          textKey: 'guide.hello',
          effects: [{ kind: 'set-flag', flag: 'seen', value: true }],
          choices: [
            { textKey: 'no', next: null, when: [{ kind: 'flag', flag: 'other' }] },
            { textKey: 'yes', next: 'b', when: [{ kind: 'flag', flag: 'seen' }] },
          ],
        },
        { id: 'b', speaker: 'player', textKey: 'guide.ask', next: 'c' },
        { id: 'c', speaker: 'guide', textKey: 'guide.bye' },
      ],
    };
    const { conversation } = start(dialogue);
    expect(conversation.line?.choices.map((choice) => choice.textKey)).toEqual(['yes']);
    expect(conversation.choose(0)?.step).toBe('next');
    expect(conversation.advance()?.node.id).toBe('c');
  });

  it('un dialogo senza inizio si segnala', () => {
    expect(() => start({ id: 'empty', entries: [], nodes: [] })).toThrow(/non ha un inizio/);
  });
});
