import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import campus from '../../src/content/conversations/campus';
import garage from '../../src/content/conversations/garage';
import {
  ANYONE,
  LINE_PAUSE,
  advanceTalk,
  isSpeaking,
  lineSeconds,
  pickConversation,
  script,
  speakerOf,
  startTalk,
  type ConversationDefinition,
} from '../../src/npc/logic/conversation';
import { BARK_GAP } from '../../src/npc/logic/social';
import { createTalks, PAIR_REST } from '../../src/npc/talk';

const all: readonly ConversationDefinition[] = [...campus, ...garage];
const always = () => true;

describe('la scelta della conversazione', () => {
  const own = script('own', ['ada', 'rocco'], 4);
  const other = script('other', ['rocco', 'ada'], 4);
  const general = script('general', ANYONE, 4);
  const story = {
    ...script('story', ['ada', 'rocco'], 4),
    when: [{ kind: 'flag' as const, flag: 'x', value: true }],
  };

  it('prima quella scritta per la coppia, in qualunque ordine, altrimenti quella per tutti', () => {
    expect(pickConversation([general, own], 'rocco', 'ada', 0, always)).toBe(own);
    expect(pickConversation([general, own], 'ada', 'teo', 0, always)).toBe(general);
    expect(pickConversation([own], 'ada', 'teo', 0, always)).toBeNull();
  });

  it('le fa girare e mette davanti quelle del punto della storia, quando valgono', () => {
    expect(pickConversation([own, other], 'ada', 'rocco', 1, always)).toBe(other);
    expect(pickConversation([own, story], 'ada', 'rocco', 0, always)).toBe(story);
    expect(pickConversation([own, story], 'ada', 'rocco', 0, (when) => !when)).toBe(own);
  });
});

describe('i turni', () => {
  it('una battuta alla volta, col suo tempo e una pausa, poi finisce', () => {
    const talk = startTalk(script('t', ANYONE, 2), 'ada', 'teo');
    const length = () => 3;
    expect(advanceTalk(talk, 0, length)).toBe('line');
    expect([speakerOf(talk), isSpeaking(talk)]).toEqual(['ada', true]);
    expect(advanceTalk(talk, 3, length)).toBeNull();
    // In pausa non parla nessuno.
    expect(isSpeaking(talk)).toBe(false);
    expect(advanceTalk(talk, LINE_PAUSE / 2, length)).toBeNull();
    expect(advanceTalk(talk, LINE_PAUSE, length)).toBe('line');
    expect(speakerOf(talk)).toBe('teo');
    expect(advanceTalk(talk, 3, length)).toBeNull();
    expect(advanceTalk(talk, 1, length)).toBe('done');
  });

  it('il tempo di lettura: 60 ms a carattere, mai meno di 3 secondi', () => {
    expect(lineSeconds('breve')).toBe(3);
    expect(lineSeconds('x'.repeat(100))).toBe(6);
  });
});

describe('la conversazione sulla scena', () => {
  const play = () => {
    const barks: string[] = [];
    const talks = createTalks({
      events: {
        emit: (_type: string, event: { npcId: string }) => barks.push(event.npcId),
        on: () => () => {},
      },
      text: (key: string) => content.texts.get(key)!,
      meets: always,
    } as never);
    return { talks, barks };
  };

  it('alterna chi parla e non riparte subito con gli stessi due', () => {
    const { talks, barks } = play();
    expect(talks.start('amal', 'miro', 0)).toBe(true);
    expect(talks.start('pixel', 'nives', 0)).toBe(false);
    expect(talks.partnerOf('amal')).toBe('miro');
    let now = 0;
    while (talks.pair) talks.update(0.1, (now += 0.1), null);
    expect(barks.length).toBeGreaterThanOrEqual(4);
    barks.slice(1).forEach((who, i) => expect(who).not.toBe(barks[i]));
    expect(talks.start('miro', 'amal', now + 1)).toBe(false);
    expect(talks.start('miro', 'amal', now + PAIR_REST + 1)).toBe(true);
  });

  it('si ferma se uno dei due parla con il giocatore', () => {
    const { talks, barks } = play();
    talks.start('ada', 'rocco', 0);
    expect(talks.update(0.1, 0.1, 'teo')).toBeNull();
    expect(talks.update(0.1, 0.2, 'rocco')).toBe('done');
    expect(talks.pair).toBeNull();
    expect(talks.speaks('ada')).toBe(false);
    expect(barks).toHaveLength(1);
  });
});

describe('le conversazioni scritte', () => {
  it('sono almeno dieci fra coppie diverse, ognuna di 4–6 battute alternate', () => {
    const pairs = new Set(
      all.filter((c) => c.members !== ANYONE).map((c) => [...c.members].sort().join('+')),
    );
    expect(pairs.size).toBeGreaterThanOrEqual(10);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const { id, members, lines } of all) {
      expect(lines.length, id).toBeGreaterThanOrEqual(4);
      expect(lines.length, id).toBeLessThanOrEqual(6);
      lines.forEach((line, i) => expect(line.speaker, id).toBe(members[i % 2]));
    }
  });

  it('i membri esistono, e chi non ha una conversazione sua ne ha una buona per tutti', () => {
    for (const { id, members } of all)
      if (members !== ANYONE)
        for (const npc of members) expect(content.npcs.has(npc), `${id}: ${npc}`).toBe(true);
    expect(pickConversation(all, 'byte', 'teo', 0, always)?.members).toBe(ANYONE);
  });

  it('ogni battuta ha il suo testo, abbastanza breve da non lasciare spazio ad altri fumetti', () => {
    for (const { lines } of all)
      for (const { textKey } of lines) {
        const text = content.texts.get(textKey);
        expect(text, textKey).toBeDefined();
        // Finché dura la conversazione nessuno saluta: battuta e pausa stanno sotto la distanza fra fumetti.
        expect(lineSeconds(text!) + LINE_PAUSE, textKey).toBeLessThanOrEqual(BARK_GAP);
      }
  });
});
