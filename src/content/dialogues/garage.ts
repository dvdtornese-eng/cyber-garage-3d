import type { Condition, DialogueChoice, DialogueDefinition } from '../../contracts';
import { favourTalk } from '../../npc/logic/favours';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const ledStarted: Condition = { kind: 'activity-started', activityId: 'led-circuit' };
const ledDone: Condition = { kind: 'activity-completed', activityId: 'led-circuit' };
const armDone: Condition = { kind: 'activity-completed', activityId: 'robot-arm' };
const netDone: Condition = { kind: 'activity-completed', activityId: 'network-safety' };
const brainDone: Condition = { kind: 'activity-completed', activityId: 'second-brain' };
const mapDone: Condition = { kind: 'activity-completed', activityId: 'concept-map' };
const codeDone: Condition = { kind: 'activity-completed', activityId: 'vibe-coding' };
const printDone: Condition = { kind: 'activity-completed', activityId: 'print-3d' };
const droneDone: Condition = { kind: 'activity-completed', activityId: 'drone-build' };
const not = (condition: Condition): Condition => ({ kind: 'not', condition });
const offered = (favourId: string): Condition => ({ kind: 'favour-offered', favourId });
const ginoDone: Condition = { kind: 'activity-completed', activityId: 'gino-prop' };
const ballFound: Condition = { kind: 'discovered', discoveryId: 'la-pallina-sparita' };
const placed: Condition = { kind: 'module-completed', activityId: 'led-circuit', moduleId: 'posizionare' };
const boardSeen: Condition = { kind: 'object-explored', objectId: 'electronics-board' };
const met = (id: string) => ({ kind: 'set-flag' as const, flag: `met-${id}`, value: true });

const askModes: DialogueChoice = { textKey: 'dlg.byte.ask-modes', next: 'modes' };
const askWhere: DialogueChoice = { textKey: 'dlg.byte.ask-where', next: 'tour' };
const later: DialogueChoice = { textKey: 'dlg.common.later', next: null };

const byte: DialogueDefinition = {
  id: 'byte',
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-byte')] },
    { nodeId: 'resume', when: [ledStarted, flag('met-byte')] },
    { nodeId: 'again', when: [flag('met-byte')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    {
      id: 'hello',
      speaker: 'byte',
      animation: 'wave',
      textKey: 'dlg.byte.hello',
      effects: [met('byte')],
      choices: [{ textKey: 'dlg.byte.ask-here', next: 'tour' }, askModes, later],
    },
    {
      id: 'again',
      speaker: 'byte',
      animation: 'talk',
      textKey: 'dlg.byte.again',
      choices: [askWhere, askModes, later],
    },
    {
      id: 'tour',
      speaker: 'byte',
      animation: 'talk',
      textKey: 'dlg.byte.tour',
      choices: [askModes, { textKey: 'dlg.common.go', next: null }],
    },
    { id: 'modes', speaker: 'byte', animation: 'talk', textKey: 'dlg.byte.modes', next: 'calm' },
    {
      id: 'calm',
      speaker: 'byte',
      animation: 'talk',
      textKey: 'dlg.byte.calm',
      choices: [{ textKey: 'dlg.common.go', next: null }],
    },
    {
      id: 'resume',
      speaker: 'byte',
      animation: 'talk',
      textKey: 'dlg.byte.resume',
      choices: [askModes, { textKey: 'dlg.common.go', next: null }],
    },
    {
      id: 'done',
      speaker: 'byte',
      animation: 'wave',
      textKey: 'dlg.byte.done',
      choices: [
        { textKey: 'dlg.byte.ask-redo', next: 'redo' },
        { textKey: 'dlg.byte.ask-learned', next: 'learned' },
        { textKey: 'dlg.common.thanks', next: null },
      ],
    },
    { id: 'redo', speaker: 'byte', animation: 'talk', textKey: 'dlg.byte.redo' },
    { id: 'learned', speaker: 'byte', animation: 'talk', textKey: 'dlg.byte.learned' },
  ],
};

const adaLeds = favourTalk('ada', 'leds', 'un-cassetto-di-led', {
  kind: 'activity-completed',
  activityId: 'led-drawer',
});

const ada: DialogueDefinition = {
  id: 'ada',
  entries: [
    adaLeds.entry,
    { nodeId: 'done', when: [ledDone, flag('met-ada')] },
    { nodeId: 'wires', when: [placed, flag('met-ada')] },
    { nodeId: 'board', when: [boardSeen, flag('met-ada')] },
    { nodeId: 'again', when: [flag('met-ada')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...(['hello', 'again', 'board', 'wires', 'done'] as const).map((id) => ({
      id,
      speaker: 'ada',
      animation: 'talk' as const,
      textKey: `dlg.ada.${id}`,
      ...(id === 'hello' ? { effects: [met('ada')] } : {}),
      choices: [
        { textKey: 'dlg.ada.ask-led', next: 'led' },
        { textKey: 'dlg.ada.ask-board', next: 'board-tip' },
        ...adaLeds.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    { id: 'led', speaker: 'ada', animation: 'talk', textKey: 'dlg.ada.led' },
    { id: 'board-tip', speaker: 'ada', animation: 'talk', textKey: 'dlg.ada.board-tip' },
    ...adaLeds.nodes,
  ],
};

/** Una battuta per ogni punto della storia, con le stesse domande sotto. */
const states = (
  speaker: string,
  ids: readonly string[],
  choices: DialogueChoice[],
): DialogueDefinition['nodes'] =>
  ids.map((id) => ({ id, speaker, animation: 'talk' as const, textKey: `dlg.${speaker}.${id}`, choices }));

/** Risposte di una sola battuta. */
const answers = (speaker: string, ids: readonly string[]): DialogueDefinition['nodes'] =>
  ids.map((id) => ({ id, speaker, animation: 'talk' as const, textKey: `dlg.${speaker}.${id}` }));

const bye: DialogueChoice = { textKey: 'dlg.common.later', next: null };

const rocco: DialogueDefinition = {
  id: 'rocco',
  entries: [
    {
      nodeId: 'gino-thanks',
      when: [offered('l-elica-di-gino'), ginoDone, flag('met-rocco'), not(flag('gino-thanked'))],
    },
    { nodeId: 'done', when: [armDone, flag('met-rocco')] },
    { nodeId: 'open', when: [ledDone, flag('met-rocco')] },
    { nodeId: 'again', when: [flag('met-rocco')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...states(
      'rocco',
      ['hello', 'again', 'open', 'done'],
      [
        { textKey: 'dlg.rocco.ask-door', next: 'door', when: [not(ledDone)] },
        { textKey: 'dlg.rocco.ask-arm', next: 'arm', when: [ledDone] },
        { textKey: 'dlg.rocco.ask-fly', next: 'fly' },
        { textKey: 'dlg.rocco.ask-bench', next: 'bench' },
        { textKey: 'dlg.rocco.ask-help', next: 'gino-ask', when: [not(offered('l-elica-di-gino'))] },
        {
          textKey: 'dlg.rocco.ask-gino',
          next: 'gino-where',
          when: [offered('l-elica-di-gino'), not(ginoDone)],
        },
        bye,
      ],
    ).map((node) => (node.id === 'hello' ? { ...node, effects: [met('rocco')] } : node)),
    ...answers('rocco', ['door', 'arm', 'fly', 'bench', 'gino-where']),
    {
      id: 'gino-ask',
      speaker: 'rocco',
      animation: 'talk',
      textKey: 'dlg.rocco.gino-ask',
      choices: [{ textKey: 'dlg.rocco.yes', next: 'gino-yes' }, later],
    },
    {
      id: 'gino-yes',
      speaker: 'rocco',
      animation: 'wave',
      textKey: 'dlg.rocco.gino-yes',
      effects: [{ kind: 'offer', favourId: 'l-elica-di-gino' }],
    },
    {
      id: 'gino-thanks',
      speaker: 'rocco',
      animation: 'wave',
      textKey: 'dlg.rocco.gino-thanks',
      effects: [{ kind: 'set-flag', flag: 'gino-thanked', value: true }],
    },
  ],
};

/** Amal nello studio: accompagna i tre esercizi nel loro ordine. */
const amalStudio: DialogueDefinition = {
  id: 'amal-studio',
  entries: [
    { nodeId: 'all', when: [brainDone, mapDone, codeDone, flag('met-amal')] },
    { nodeId: 'code', when: [brainDone, mapDone, flag('met-amal')] },
    { nodeId: 'map', when: [brainDone, flag('met-amal')] },
    { nodeId: 'again', when: [flag('met-amal')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...states(
      'amal-studio',
      ['hello', 'again', 'map', 'code', 'all'],
      [
        { textKey: 'dlg.amal-studio.ask-here', next: 'here' },
        { textKey: 'dlg.amal-studio.ask-tip', next: 'tip-brain', when: [not(brainDone)] },
        { textKey: 'dlg.amal-studio.ask-tip', next: 'tip-map', when: [brainDone, not(mapDone)] },
        { textKey: 'dlg.amal-studio.ask-tip', next: 'tip-code', when: [mapDone, not(codeDone)] },
        { textKey: 'dlg.amal-studio.ask-redo', next: 'redo', when: [codeDone] },
        { textKey: 'dlg.amal-studio.ask-door', next: 'door', when: [not(ledDone)] },
        bye,
      ],
    ).map((node) => (node.id === 'hello' ? { ...node, effects: [met('amal')] } : node)),
    ...answers('amal-studio', ['here', 'tip-brain', 'tip-map', 'tip-code', 'redo', 'door']),
  ],
};

/** Miro fra le reti: finché è chiusa dice come si apre. */
const miroNet: DialogueDefinition = {
  id: 'miro-rete',
  entries: [
    { nodeId: 'done', when: [netDone, flag('met-miro')] },
    { nodeId: 'open', when: [armDone, flag('met-miro')] },
    { nodeId: 'again', when: [flag('met-miro')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...states(
      'miro-rete',
      ['hello', 'again', 'open', 'done'],
      [
        { textKey: 'dlg.miro-rete.ask-here', next: 'here' },
        { textKey: 'dlg.miro-rete.ask-door', next: 'door', when: [not(armDone)] },
        { textKey: 'dlg.miro-rete.ask-tip', next: 'tip', when: [armDone] },
        bye,
      ],
    ).map((node) => (node.id === 'hello' ? { ...node, effects: [met('miro')] } : node)),
    ...answers('miro-rete', ['here', 'door', 'tip']),
  ],
};

/** Studenti dell'area pausa: due chiacchiere brevi, con un consiglio utile sulle attività. */
const student = (id: string, topic: string): DialogueDefinition => ({
  id,
  entries: [
    { nodeId: 'done', when: [ledDone, flag(`met-${id}`)] },
    { nodeId: 'again', when: [flag(`met-${id}`)] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...(['hello', 'again', 'done'] as const).map((node) => ({
      id: node,
      speaker: id,
      animation: 'talk' as const,
      textKey: `dlg.${id}.${node}`,
      ...(node === 'hello' ? { effects: [met(id)] } : {}),
      choices: [
        { textKey: `dlg.${id}.ask-${topic}`, next: topic },
        { textKey: 'dlg.student.ask-stuck', next: 'stuck' },
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    { id: topic, speaker: id, animation: 'talk', textKey: `dlg.${id}.${topic}` },
    { id: 'stuck', speaker: id, animation: 'talk', textKey: `dlg.${id}.stuck` },
  ],
});

const teoBag = favourTalk('teo', 'bag', 'lo-zaino-dimenticato', {
  kind: 'activity-completed',
  activityId: 'forgotten-bag',
});

const linaTurns = favourTalk('lina', 'turns', 'il-divano-occupato', {
  kind: 'activity-completed',
  activityId: 'break-turns',
});

/** Aggiunge il discorso di un favore a chi ha già il suo: la richiesta sta fra le scelte di ogni saluto. */
function withFavour(
  dialogue: DialogueDefinition,
  favour: ReturnType<typeof favourTalk>,
  greetings: readonly string[],
): DialogueDefinition {
  return {
    ...dialogue,
    entries: [favour.entry, ...dialogue.entries],
    nodes: [
      ...dialogue.nodes.map((node) =>
        greetings.includes(node.id) && node.choices
          ? { ...node, choices: [...favour.ask, ...node.choices] }
          : node,
      ),
      ...favour.nodes,
    ],
  };
}

/** Teo è di casa in Stampa 3D: prima un consiglio, poi i complimenti. */
const teo: DialogueDefinition = {
  id: 'teo',
  entries: [
    { nodeId: 'printed', when: [printDone, flag('met-teo')] },
    { nodeId: 'done', when: [ledDone, flag('met-teo')] },
    { nodeId: 'again', when: [flag('met-teo')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...states(
      'teo',
      ['hello', 'again', 'done', 'printed'],
      [
        { textKey: 'dlg.teo.ask-print', next: 'print' },
        { textKey: 'dlg.teo.ask-tip', next: 'tip', when: [ledDone, not(printDone)] },
        { textKey: 'dlg.student.ask-stuck', next: 'stuck' },
        bye,
      ],
    ).map((node) => (node.id === 'hello' ? { ...node, effects: [met('teo')] } : node)),
    ...answers('teo', ['print', 'tip', 'stuck']),
  ],
};

/** Lina sa dov'è finita la pallina del calcio balilla. */
function ballTalk(dialogue: DialogueDefinition): DialogueDefinition {
  const ask: DialogueChoice = { textKey: 'dlg.lina.ask-ball', next: 'ball', when: [not(ballFound)] };
  return {
    ...dialogue,
    nodes: [
      ...dialogue.nodes.map((node) => (node.choices ? { ...node, choices: [ask, ...node.choices] } : node)),
      { id: 'ball', speaker: 'lina', animation: 'talk', textKey: 'dlg.lina.ball' },
    ],
  };
}

/** Tullio ai droni: finché la stanza è chiusa dice come si apre. */
const tullioDrones: DialogueDefinition = {
  id: 'tullio-droni',
  entries: [
    { nodeId: 'done', when: [droneDone, flag('met-tullio')] },
    { nodeId: 'open', when: [netDone, flag('met-tullio')] },
    { nodeId: 'again', when: [flag('met-tullio')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...states(
      'tullio-droni',
      ['hello', 'again', 'open', 'done'],
      [
        { textKey: 'dlg.tullio-droni.ask-here', next: 'here' },
        { textKey: 'dlg.tullio-droni.ask-door', next: 'door', when: [not(netDone)] },
        { textKey: 'dlg.tullio-droni.ask-tip', next: 'tip', when: [netDone, not(droneDone)] },
        bye,
      ],
    ).map((node) => (node.id === 'hello' ? { ...node, effects: [met('tullio')] } : node)),
    ...answers('tullio-droni', ['here', 'door', 'tip']),
  ],
};

export default [
  byte,
  ada,
  rocco,
  amalStudio,
  miroNet,
  withFavour(ballTalk(student('lina', 'notes')), linaTurns, ['hello', 'again', 'done']),
  withFavour(teo, teoBag, ['hello', 'again', 'done', 'printed']),
  tullioDrones,
] satisfies DialogueDefinition[];
