/** Conversazioni fra due persone, a turni: quale si fa, quale battuta tocca adesso e per quanto. */

import type { Condition, Id, TextKey } from '../../contracts';

export interface ConversationLine {
  speaker: Id;
  textKey: TextKey;
}

export interface ConversationDefinition {
  id: Id;
  /** Le due persone, in qualunque ordine. `ANYONE`: va bene per qualsiasi coppia, senza legami con il posto. */
  members: readonly [Id, Id];
  /** Battute alternate. */
  lines: readonly ConversationLine[];
  when?: readonly Condition[];
}

/** I due segnaposto delle conversazioni buone per tutti. */
export const ANYONE: readonly [Id, Id] = ['first', 'second'];
/** Quanto resta una battuta: 60 ms a carattere, mai meno di 3 secondi; poi una pausa. */
const SECONDS_PER_LETTER = 0.06;
const SHORTEST = 3;
export const LINE_PAUSE = 0.6;

export const lineSeconds = (text: string): number => Math.max(SHORTEST, text.length * SECONDS_PER_LETTER);

const isPair = ({ members: [x, y] }: ConversationDefinition, a: Id, b: Id): boolean =>
  (x === a && y === b) || (x === b && y === a);

/**
 * La conversazione per questa coppia: una scritta per loro, altrimenti una buona per tutti.
 * Fra quelle con le condizioni soddisfatte, chi ne ha di sue passa davanti; `turn` le fa girare.
 */
export function pickConversation(
  all: readonly ConversationDefinition[],
  a: Id,
  b: Id,
  turn: number,
  meets: (when: ConversationDefinition['when']) => boolean,
): ConversationDefinition | null {
  const open = all.filter((item) => meets(item.when));
  let found = open.filter((item) => isPair(item, a, b));
  if (found.length === 0) found = open.filter((item) => isPair(item, ...ANYONE));
  const story = found.filter((item) => item.when?.length);
  if (story.length > 0) found = story;
  return found[turn % found.length] ?? null;
}

export interface Talk {
  conversation: ConversationDefinition;
  /** Chi si è incontrato: nelle conversazioni buone per tutti, il primo e il secondo. */
  pair: readonly [Id, Id];
  /** La battuta in corso; -1 prima di cominciare. */
  index: number;
  /** Quanto manca alla fine della battuta e poi della pausa. */
  left: number;
  pause: number;
}

export const startTalk = (conversation: ConversationDefinition, a: Id, b: Id): Talk => ({
  conversation,
  pair: [a, b],
  index: -1,
  left: 0,
  pause: 0,
});

/** Chi dice la battuta in corso, anche durante la pausa che la segue. */
export function speakerOf({ conversation, pair, index }: Talk): Id {
  const { speaker } = conversation.lines[Math.max(0, index)]!;
  const placeholder = ANYONE.indexOf(speaker);
  return placeholder < 0 ? speaker : pair[placeholder]!;
}

/** Vero finché la battuta si sta dicendo: in pausa non parla nessuno. */
export const isSpeaking = (talk: Talk): boolean => talk.left > 0;

/**
 * Porta avanti la conversazione. 'line': comincia una battuta nuova (`length` dice quanto dura);
 * 'done': è finita; altrimenti null.
 */
export function advanceTalk(
  talk: Talk,
  delta: number,
  length: (textKey: TextKey) => number,
): 'line' | 'done' | null {
  if (talk.left > 0) {
    talk.left -= delta;
    return null;
  }
  if (talk.pause > 0) {
    talk.pause -= delta;
    if (talk.pause > 0) return null;
  }
  const line = talk.conversation.lines[talk.index + 1];
  if (!line) return 'done';
  talk.index++;
  talk.left = length(line.textKey);
  talk.pause = LINE_PAUSE;
  return 'line';
}

/** Una conversazione scritta: le battute `conv.<id>.<n>`, a turno a partire dal primo dei due. */
export const script = (id: Id, members: readonly [Id, Id], count: number): ConversationDefinition => ({
  id,
  members,
  lines: Array.from({ length: count }, (_, i) => ({
    speaker: members[i % 2]!,
    textKey: `conv.${id}.${i + 1}`,
  })),
});
