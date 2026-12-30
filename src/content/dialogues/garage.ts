import type { Condition, DialogueChoice, DialogueDefinition } from '../../contracts';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const ledStarted: Condition = { kind: 'activity-started', activityId: 'led-circuit' };
const ledDone: Condition = { kind: 'activity-completed', activityId: 'led-circuit' };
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

const ada: DialogueDefinition = {
  id: 'ada',
  entries: [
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
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    { id: 'led', speaker: 'ada', animation: 'talk', textKey: 'dlg.ada.led' },
    { id: 'board-tip', speaker: 'ada', animation: 'talk', textKey: 'dlg.ada.board-tip' },
  ],
};

const rocco: DialogueDefinition = {
  id: 'rocco',
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-rocco')] },
    { nodeId: 'again', when: [flag('met-rocco')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...(['hello', 'again', 'done'] as const).map((id) => ({
      id,
      speaker: 'rocco',
      animation: 'talk' as const,
      textKey: `dlg.rocco.${id}`,
      ...(id === 'hello' ? { effects: [met('rocco')] } : {}),
      choices: [
        { textKey: 'dlg.rocco.ask-fly', next: 'fly' },
        { textKey: 'dlg.rocco.ask-bench', next: 'bench' },
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    { id: 'fly', speaker: 'rocco', animation: 'talk', textKey: 'dlg.rocco.fly' },
    { id: 'bench', speaker: 'rocco', animation: 'talk', textKey: 'dlg.rocco.bench' },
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

export default [
  byte,
  ada,
  rocco,
  student('lina', 'notes'),
  student('teo', 'print'),
] satisfies DialogueDefinition[];
