// Il discorso di un favore, uguale per tutti: la richiesta, il sì, il promemoria e il grazie.

import type { Condition, DialogueChoice, DialogueDefinition, DialogueNode, Id } from '../../contracts';

const not = (condition: Condition): Condition => ({ kind: 'not', condition });
const flag = (name: string): Condition => ({ kind: 'flag', flag: name });

/**
 * Per chi parla (`speaker`) e un nome breve del favore (`key`): i testi sono `dlg.<speaker>.ask-help`, `yes`,
 * `<key>-ask`, `<key>-yes`, `ask-<key>`, `<key>-where` e `<key>-thanks`.
 * `early`: la cosa si può fare anche prima che la chiedano; allora c'è anche `<key>-already`.
 */
export function favourTalk(speaker: Id, key: string, favourId: Id, done: Condition, early = false) {
  const offered: Condition = { kind: 'favour-offered', favourId };
  const thanked = `${key}-thanked`;
  const say = (id: string, animation: 'talk' | 'wave', rest: Partial<DialogueNode> = {}): DialogueNode => ({
    id: `${key}-${id}`,
    speaker,
    animation,
    textKey: `dlg.${speaker}.${key}-${id}`,
    ...rest,
  });
  return {
    /** Va prima delle altre entrate: il grazie si dice una volta, appena si torna. */
    entry: {
      nodeId: `${key}-thanks`,
      when: [offered, done, flag(`met-${speaker}`), not(flag(thanked))],
    } satisfies DialogueDefinition['entries'][number],
    ask: [
      {
        textKey: `dlg.${speaker}.ask-help`,
        next: `${key}-ask`,
        when: early ? [not(offered), not(done)] : [not(offered)],
      },
      ...(early
        ? [{ textKey: `dlg.${speaker}.ask-help`, next: `${key}-already`, when: [not(offered), done] }]
        : []),
      { textKey: `dlg.${speaker}.ask-${key}`, next: `${key}-where`, when: [offered, not(done)] },
    ] satisfies DialogueChoice[],
    nodes: [
      say('ask', 'talk', {
        choices: [
          { textKey: `dlg.${speaker}.yes`, next: `${key}-yes` },
          { textKey: 'dlg.common.later', next: null },
        ],
      }),
      say('yes', 'wave', { effects: [{ kind: 'offer', favourId }] }),
      say('where', 'talk'),
      say('thanks', 'wave', { effects: [{ kind: 'set-flag', flag: thanked, value: true }] }),
      ...(early
        ? [
            say('already', 'wave', {
              effects: [
                { kind: 'offer', favourId },
                { kind: 'set-flag', flag: thanked, value: true },
              ],
            }),
          ]
        : []),
    ],
  };
}
