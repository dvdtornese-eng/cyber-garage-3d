// La forma di ogni conversazione: un saluto, le domande (uguali per tutti) e una risposta breve per ciascuna.
// Da ogni risposta si torna alle domande o si saluta. I testi sono `dlg.<id>.<battuta>`.

import type {
  Condition,
  DialogueChoice,
  DialogueDefinition,
  DialogueEffect,
  DialogueNode,
  CharacterAnimation,
  Id,
  TextKey,
} from '../../contracts';

const HUB = 'hub';
const back: DialogueChoice = { textKey: 'dlg.common.back', next: HUB };
const bye: DialogueChoice = { textKey: 'dlg.common.later', next: null };

/** Una risposta a «Dove vado?» o «Dammi un indizio»: cambia con il punto della storia. */
export interface Variant {
  node: Id;
  when?: readonly Condition[];
}

/** Un'attività a cui si arriva parlando: quale, e il posto (`dlg.common.ask-<to>` e `go-<to>`). */
export interface Trip {
  activityId: Id;
  to: string;
}

export interface Person {
  /** Id del dialogo: dà il nome ai testi. */
  id: Id;
  /** Chi parla, se diverso dall'id del dialogo. */
  speaker?: Id;
  entries: DialogueDefinition['entries'];
  /** Le battute di saluto: portano le stesse domande di `hub`. */
  greetings: readonly Id[];
  /** Effetti e gesti dei saluti che ne hanno. */
  effects?: Readonly<Record<Id, readonly DialogueEffect[]>>;
  waves?: readonly Id[];
  /** Di queste, per ogni punto della storia ne vale una sola. */
  where: readonly Variant[];
  hint: readonly Variant[];
  /** Il gioco a cui porta «Giochiamo», se ne ha uno. */
  play?: { minigameId: Id; when?: readonly Condition[] };
  /** Domande solo sue, con le loro battute. */
  asks?: readonly DialogueChoice[];
  nodes?: readonly DialogueNode[];
  /** Da queste battute ci si fa portare a un'attività. */
  go?: Readonly<Record<Id, Trip>>;
  favour?: { entry: DialogueDefinition['entries'][number]; ask: DialogueChoice[]; nodes: DialogueNode[] };
  project?: { ask: DialogueChoice[]; nodes: DialogueNode[] };
}

export function conversation(person: Person): DialogueDefinition {
  const speaker = person.speaker ?? person.id;
  const say = (id: Id, animation: CharacterAnimation = 'talk', rest: Partial<DialogueNode> = {}) => ({
    id,
    speaker,
    animation,
    textKey: `dlg.${person.id}.${id}` as TextKey,
    ...rest,
  });
  const ask = (textKey: TextKey, node: Id, when?: readonly Condition[]): DialogueChoice => ({
    textKey,
    next: node,
    ...(when ? { when } : {}),
  });
  const { play, favour, project, go = {} } = person;
  // Prima ciò che fa giocare o fare un favore, poi le domande di sempre e il saluto: al massimo sette risposte.
  // Le domande solo di questa persona stanno sotto «Che cosa si fa qui?».
  const questions: DialogueChoice[] = [
    ...(play ? [ask('dlg.common.play', 'play', play.when)] : []),
    ...(favour?.ask ?? []),
    ...(project?.ask ?? []),
    ask('dlg.common.here', 'here'),
    ...person.where.map((variant) => ask('dlg.common.where', variant.node, variant.when)),
    ...person.hint.map((variant) => ask('dlg.common.hint', variant.node, variant.when)),
    ask('dlg.common.who', 'who'),
    bye,
  ];
  const answers: DialogueNode[] = [
    say('who'),
    say('here', 'talk', { choices: [...(person.asks ?? [])] }),
    ...[...person.where, ...person.hint].map(({ node }) => say(node)),
    ...(person.nodes ?? []),
    ...(favour?.nodes ?? []),
    ...(project?.nodes ?? []),
  ];
  return {
    id: person.id,
    entries: favour ? [favour.entry, ...person.entries] : person.entries,
    nodes: [
      ...[...person.greetings, HUB].map((id) =>
        say(id, person.waves?.includes(id) ? 'wave' : 'talk', {
          ...(person.effects?.[id] ? { effects: person.effects[id] } : {}),
          choices: questions,
        }),
      ),
      ...answers.map((node) => closed(withTrip(node, go[node.id]))),
      // L'attività si apre a dialogo finito: come per il gioco, qui si può solo andare.
      ...[...new Map(Object.values(go).map((trip) => [trip.activityId, trip])).values()].map((trip) =>
        say(`go-${trip.activityId}`, 'wave', {
          textKey: `dlg.common.go-${trip.to}`,
          effects: [{ kind: 'activity', activityId: trip.activityId }],
          choices: [{ textKey: 'dlg.common.go', next: null }],
        }),
      ),
      // Il gioco si apre a dialogo finito: qui si può solo andare.
      ...(play
        ? [
            say('play', 'wave', {
              effects: [{ kind: 'play', minigameId: play.minigameId }],
              choices: [{ textKey: 'dlg.common.go', next: null }],
            }),
          ]
        : []),
    ],
  };
}

/** Aggiunge «Portami…» alle risposte di una battuta: chiedere non apre niente, si parte solo dicendo sì. */
function withTrip(node: DialogueNode, trip: Trip | undefined): DialogueNode {
  if (!trip) return node;
  const choice = { textKey: `dlg.common.ask-${trip.to}`, next: `go-${trip.activityId}` };
  return { ...node, choices: [...(node.choices ?? []), choice] };
}

/** Ogni risposta offre di tornare alle domande o salutare; le battute concatenate tirano dritto. */
function closed(node: DialogueNode): DialogueNode {
  if (node.next) return node;
  const own = (node.choices ?? []).filter((choice) => choice.next !== null);
  return { ...node, choices: [...own, back, bye] };
}

/** Una battuta in più, per le domande solo di un personaggio. */
export const answer = (
  speaker: Id,
  id: Id,
  textKey: TextKey,
  rest: Partial<DialogueNode> = {},
): DialogueNode => ({
  id,
  speaker,
  animation: 'talk',
  textKey,
  ...rest,
});

// Il file sta fra i dialoghi, che si raccolgono tutti: di suo non ne ha.
export default [] satisfies DialogueDefinition[];
