// Lo svolgimento di una conversazione, senza interfaccia: battute scritte, condizioni ed effetti.

import {
  meetsAll,
  type Catalogue,
  type DialogueChoice,
  type DialogueDefinition,
  type DialogueEffect,
  type DialogueNode,
  type EventBus,
  type Id,
  type SaveSession,
} from '../contracts';

export interface Line {
  node: DialogueNode;
  /** 'choices': si risponde; 'next': si va avanti; 'end': era l'ultima battuta. */
  step: 'choices' | 'next' | 'end';
  /** Le risposte possibili adesso; vuoto se `step` non è 'choices'. */
  choices: readonly DialogueChoice[];
}

export interface Conversation {
  /** La battuta in vista; null a dialogo finito. */
  readonly line: Line | null;
  /** Sceglie una risposta e restituisce la battuta seguente, o null se il dialogo è finito. */
  choose(index: number): Line | null;
  /** Va avanti quando non ci sono risposte. */
  advance(): Line | null;
  /** Chiude. Si può chiamare più volte: 'dialogue:ended' parte una volta sola. */
  end(): void;
}

export function startConversation(setup: {
  npcId: Id;
  dialogue: DialogueDefinition;
  save: Pick<SaveSession, 'state' | 'update'>;
  events: Pick<EventBus, 'emit'>;
  content: Catalogue;
  /** Gli effetti che non sono segni del salvataggio: favori, scoperte, minigiochi. */
  perform?(effect: Exclude<DialogueEffect, { kind: 'set-flag' }>): void;
}): Conversation {
  const { npcId, dialogue, save, events, content } = setup;
  const nodes = new Map(dialogue.nodes.map((node) => [node.id, node]));
  let line: Line | null = null;
  let ended = false;

  const end = () => {
    if (ended) return;
    ended = true;
    line = null;
    events.emit('dialogue:ended', { npcId, dialogueId: dialogue.id });
  };

  const show = (nodeId: Id): Line | null => {
    const node = nodes.get(nodeId);
    if (!node) {
      end();
      return null;
    }
    for (const effect of node.effects ?? [])
      if (effect.kind === 'set-flag')
        save.update((draft) => {
          draft.world.flags[effect.flag] = effect.value;
        });
      else setup.perform?.(effect);
    // Le risposte si scelgono dopo gli effetti della battuta.
    const choices = (node.choices ?? []).filter((choice) => meetsAll(choice.when, save.state, content));
    line = { node, choices, step: choices.length > 0 ? 'choices' : node.next ? 'next' : 'end' };
    events.emit('dialogue:line', { npcId, dialogueId: dialogue.id, nodeId: node.id });
    events.emit('sound', { cue: 'dialogue-line' });
    return line;
  };

  const entry = dialogue.entries.find((item) => meetsAll(item.when, save.state, content));
  if (!entry || !nodes.has(entry.nodeId)) throw new Error(`Il dialogo «${dialogue.id}» non ha un inizio`);
  show(entry.nodeId);

  return {
    get line() {
      return line;
    },
    choose(index) {
      const choice = line?.choices[index];
      if (!choice) return line;
      if (choice.next !== null) return show(choice.next);
      end();
      return null;
    },
    advance() {
      if (!line || line.step === 'choices') return line;
      if (line.step === 'next' && line.node.next) return show(line.node.next);
      end();
      return null;
    },
    end,
  };
}
