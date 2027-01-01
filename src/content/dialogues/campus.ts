import type { Condition, DialogueDefinition } from '../../contracts';
import { NEWS_FLAG } from '../../npc/logic/campus';
import { favourTalk } from '../../npc/logic/favours';
import { projectTalk } from '../../npc/logic/projects';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const ledDone: Condition = { kind: 'activity-completed', activityId: 'led-circuit' };
const boardSeen: Condition = { kind: 'object-explored', objectId: 'electronics-board' };
const met = (id: string) => ({ kind: 'set-flag' as const, flag: `met-${id}`, value: true });

const pixelProject = projectTalk('pixel');
const miroProject = projectTalk('miro');

const pixel: DialogueDefinition = {
  id: 'pixel',
  entries: [
    { nodeId: 'back', when: [flag(NEWS_FLAG), flag('met-pixel')] },
    { nodeId: 'done', when: [ledDone, flag('met-pixel')] },
    { nodeId: 'again', when: [flag('met-pixel')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    {
      id: 'hello',
      speaker: 'pixel',
      animation: 'talk',
      textKey: 'dlg.pixel.hello',
      effects: [met('pixel')],
      choices: [
        { textKey: 'dlg.pixel.ask-where', next: 'where' },
        ...pixelProject.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    },
    {
      id: 'again',
      speaker: 'pixel',
      animation: 'talk',
      textKey: 'dlg.pixel.again',
      choices: [
        { textKey: 'dlg.pixel.ask-where', next: 'where' },
        ...pixelProject.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    },
    {
      id: 'back',
      speaker: 'pixel',
      animation: 'wave',
      textKey: 'dlg.pixel.back',
      effects: [{ kind: 'set-flag', flag: NEWS_FLAG, value: false }],
      choices: [
        ...pixelProject.ask,
        { textKey: 'dlg.pixel.ask-where', next: 'where' },
        { textKey: 'dlg.common.later', next: null },
      ],
    },
    {
      id: 'done',
      speaker: 'pixel',
      animation: 'talk',
      textKey: 'dlg.pixel.done',
      choices: [
        ...pixelProject.ask,
        { textKey: 'dlg.pixel.ask-where', next: 'where' },
        { textKey: 'dlg.common.thanks', next: null },
      ],
    },
    { id: 'where', speaker: 'pixel', animation: 'talk', textKey: 'dlg.pixel.where', next: 'help' },
    {
      id: 'help',
      speaker: 'pixel',
      animation: 'talk',
      textKey: 'dlg.pixel.help',
      choices: [{ textKey: 'dlg.common.go', next: null }],
    },
    ...pixelProject.nodes,
  ],
};

const nivesBasil = favourTalk('nives', 'basil', 'il-basilico-ha-sete', {
  kind: 'activity-completed',
  activityId: 'basil-water',
});

const nives: DialogueDefinition = {
  id: 'nives',
  entries: [
    nivesBasil.entry,
    { nodeId: 'done', when: [ledDone, flag('met-nives')] },
    { nodeId: 'again', when: [flag('met-nives')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    {
      id: 'hello',
      speaker: 'nives',
      animation: 'talk',
      textKey: 'dlg.nives.hello',
      effects: [met('nives')],
      choices: [
        { textKey: 'dlg.nives.ask-sensors', next: 'sensors' },
        ...nivesBasil.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    },
    {
      id: 'again',
      speaker: 'nives',
      animation: 'talk',
      textKey: 'dlg.nives.again',
      choices: [
        { textKey: 'dlg.nives.ask-sensors', next: 'sensors' },
        { textKey: 'dlg.nives.ask-start', next: 'start' },
        ...nivesBasil.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    },
    {
      id: 'done',
      speaker: 'nives',
      animation: 'talk',
      textKey: 'dlg.nives.done',
      choices: [
        { textKey: 'dlg.nives.ask-sensors', next: 'sensors' },
        ...nivesBasil.ask,
        { textKey: 'dlg.common.thanks', next: null },
      ],
    },
    {
      id: 'sensors',
      speaker: 'nives',
      animation: 'talk',
      textKey: 'dlg.nives.sensors',
      choices: [
        { textKey: 'dlg.nives.ask-start', next: 'start' },
        { textKey: 'dlg.common.thanks', next: null },
      ],
    },
    { id: 'start', speaker: 'nives', animation: 'talk', textKey: 'dlg.nives.start' },
    ...nivesBasil.nodes,
  ],
};

const tullioRadio = favourTalk(
  'tullio',
  'radio',
  'una-voce-nel-fruscio',
  { kind: 'minigame-done', minigameId: 'radio-tuner' },
  true,
);

const tullio: DialogueDefinition = {
  id: 'tullio',
  entries: [
    tullioRadio.entry,
    { nodeId: 'done', when: [ledDone, flag('met-tullio')] },
    { nodeId: 'again', when: [flag('met-tullio')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...(['hello', 'again', 'done'] as const).map((id) => ({
      id,
      speaker: 'tullio',
      animation: 'talk' as const,
      textKey: `dlg.tullio.${id}`,
      ...(id === 'hello' ? { effects: [met('tullio')] } : {}),
      choices: [
        { textKey: 'dlg.tullio.ask-tip', next: 'tip' },
        { textKey: 'dlg.tullio.ask-story', next: 'story' },
        ...tullioRadio.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    { id: 'tip', speaker: 'tullio', animation: 'talk', textKey: 'dlg.tullio.tip' },
    { id: 'story', speaker: 'tullio', animation: 'talk', textKey: 'dlg.tullio.story', next: 'story-end' },
    { id: 'story-end', speaker: 'tullio', animation: 'talk', textKey: 'dlg.tullio.story-end' },
    ...tullioRadio.nodes,
  ],
};

const miroHolder = favourTalk('miro', 'holder', 'il-porta-niente', {
  kind: 'activity-completed',
  activityId: 'nothing-holder',
});

const miro: DialogueDefinition = {
  id: 'miro',
  entries: [miroHolder.entry, { nodeId: 'again', when: [flag('met-miro')] }, { nodeId: 'hello' }],
  nodes: [
    ...(['hello', 'again'] as const).map((id) => ({
      id,
      speaker: 'miro',
      animation: 'talk' as const,
      textKey: `dlg.miro.${id}`,
      ...(id === 'hello' ? { effects: [met('miro')] } : {}),
      choices: [
        { textKey: 'dlg.miro.ask-use', next: 'use' },
        ...miroHolder.ask,
        ...miroProject.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    {
      id: 'use',
      speaker: 'miro',
      animation: 'talk',
      textKey: 'dlg.miro.use',
      choices: [
        { textKey: 'dlg.miro.laugh', next: 'laugh' },
        { textKey: 'dlg.common.later', next: null },
      ],
    },
    { id: 'laugh', speaker: 'miro', animation: 'wave', textKey: 'dlg.miro.laugh-back' },
    ...miroProject.nodes,
    ...miroHolder.nodes,
  ],
};

const amalLamp = favourTalk('amal', 'lamp', 'diciotto-disegni', {
  kind: 'activity-completed',
  activityId: 'lamp-choice',
});

const amal: DialogueDefinition = {
  id: 'amal',
  entries: [
    amalLamp.entry,
    { nodeId: 'board', when: [boardSeen, flag('met-amal')] },
    { nodeId: 'again', when: [flag('met-amal')] },
    { nodeId: 'hello' },
  ],
  nodes: [
    ...(['hello', 'again', 'board'] as const).map((id) => ({
      id,
      speaker: 'amal',
      animation: 'talk' as const,
      textKey: `dlg.amal.${id}`,
      ...(id === 'hello' ? { effects: [met('amal')] } : {}),
      choices: [
        { textKey: 'dlg.amal.ask-print', next: 'print' },
        { textKey: 'dlg.amal.ask-miro', next: 'miro' },
        ...amalLamp.ask,
        { textKey: 'dlg.common.later', next: null },
      ],
    })),
    { id: 'print', speaker: 'amal', animation: 'talk', textKey: 'dlg.amal.print' },
    { id: 'miro', speaker: 'amal', animation: 'talk', textKey: 'dlg.amal.miro' },
    ...amalLamp.nodes,
  ],
};

export default [pixel, nives, tullio, miro, amal] satisfies DialogueDefinition[];
