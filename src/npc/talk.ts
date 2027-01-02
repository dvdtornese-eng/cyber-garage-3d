/**
 * La conversazione in corso sulla scena, una alla volta: manda il fumetto di chi parla e dice chi parla
 * e chi ascolta. La bocca si muove già con il movimento 'talk' dei modelli.
 */

import type { GameContext, Id } from '../contracts';
import campus from '../content/conversations/campus';
import garage from '../content/conversations/garage';
import sotto from '../content/conversations/sotto';
import {
  advanceTalk,
  isSpeaking,
  lineSeconds,
  pickConversation,
  speakerOf,
  startTalk,
  type Talk,
} from './logic/conversation';

/** Prima che gli stessi due ricomincino, in secondi. */
export const PAIR_REST = 60;

const ALL = [...campus, ...garage, ...sotto];

export function createTalks(game: Pick<GameContext, 'events' | 'text' | 'meets'>) {
  let talk: Talk | null = null;
  /** Per ogni coppia: quante volte ha parlato e quando ha smesso. */
  const pairs = new Map<string, { turns: number; endedAt: number }>();
  const length = (textKey: string) => lineSeconds(game.text(textKey));
  const historyOf = (a: Id, b: Id) => {
    const key = a < b ? `${a}+${b}` : `${b}+${a}`;
    let history = pairs.get(key);
    if (!history) pairs.set(key, (history = { turns: 0, endedAt: -PAIR_REST }));
    return history;
  };

  function stop(now: number): void {
    if (!talk) return;
    historyOf(...talk.pair).endedAt = now;
    talk = null;
  }

  function say(): void {
    const { textKey } = talk!.conversation.lines[talk!.index]!;
    game.events.emit('npc:bark', { npcId: speakerOf(talk!), textKey });
  }

  return {
    /** I due della conversazione in corso, o null. */
    get pair(): readonly [Id, Id] | null {
      return talk?.pair ?? null;
    },
    /** Con chi sta parlando `id`, o null. */
    partnerOf(id: Id): Id | null {
      if (!talk) return null;
      // Senza spacchettare la coppia: si chiede a ogni fotogramma.
      return id === talk.pair[0] ? talk.pair[1] : id === talk.pair[1] ? talk.pair[0] : null;
    },
    speaks: (id: Id): boolean => talk !== null && isSpeaking(talk) && speakerOf(talk) === id,
    /** Comincia subito con la prima battuta. Falso: già occupati, o quei due hanno appena parlato. */
    start(a: Id, b: Id, now: number): boolean {
      if (talk) return false;
      const history = historyOf(a, b);
      if (now - history.endedAt < PAIR_REST) return false;
      const conversation = pickConversation(ALL, a, b, history.turns, (when) => game.meets(when));
      if (!conversation) return false;
      history.turns++;
      talk = startTalk(conversation, a, b);
      if (advanceTalk(talk, 0, length) === 'line') say();
      return true;
    },
    /** `busy`: chi sta parlando con il giocatore. Vero se in questo passo è partita una battuta o è finita. */
    update(delta: number, now: number, busy: Id | null): 'line' | 'done' | null {
      if (!talk) return null;
      if (busy !== null && talk.pair.includes(busy)) {
        stop(now);
        return 'done';
      }
      const event = advanceTalk(talk, delta, length);
      if (event === 'line') say();
      else if (event === 'done') stop(now);
      return event;
    },
    stop,
  };
}

export type Talks = ReturnType<typeof createTalks>;
