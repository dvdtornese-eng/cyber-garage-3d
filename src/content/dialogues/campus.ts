import type { Condition } from '../../contracts';
import { NEWS_FLAG } from '../../npc/logic/campus';
import { favourTalk } from '../../npc/logic/favours';
import { projectTalk } from '../../npc/logic/projects';
import { answer, conversation } from './topics';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const ledDone: Condition = { kind: 'activity-completed', activityId: 'led-circuit' };
const boardSeen: Condition = { kind: 'object-explored', objectId: 'electronics-board' };
const met = (id: string) => [{ kind: 'set-flag' as const, flag: `met-${id}`, value: true }];

const pixel = conversation({
  id: 'pixel',
  entries: [
    { nodeId: 'back', when: [flag(NEWS_FLAG), flag('met-pixel')] },
    { nodeId: 'done', when: [ledDone, flag('met-pixel')] },
    { nodeId: 'again', when: [flag('met-pixel')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'back', 'done'],
  effects: { hello: met('pixel'), back: [{ kind: 'set-flag', flag: NEWS_FLAG, value: false }] },
  waves: ['back'],
  where: [{ node: 'where' }],
  hint: [{ node: 'help' }],
  play: { minigameId: 'soft-landing' },
  project: projectTalk('pixel'),
});

const nives = conversation({
  id: 'nives',
  go: {
    'basil-yes': { activityId: 'basil-water', to: 'led' },
    'basil-where': { activityId: 'basil-water', to: 'led' },
  },
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-nives')] },
    { nodeId: 'again', when: [flag('met-nives')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'done'],
  effects: { hello: met('nives') },
  where: [{ node: 'start' }],
  hint: [{ node: 'hint' }],
  asks: [{ textKey: 'dlg.nives.ask-sensors', next: 'sensors' }],
  nodes: [answer('nives', 'sensors', 'dlg.nives.sensors')],
  favour: favourTalk('nives', 'basil', 'il-basilico-ha-sete', {
    kind: 'activity-completed',
    activityId: 'basil-water',
  }),
});

const tullio = conversation({
  id: 'tullio',
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-tullio')] },
    { nodeId: 'again', when: [flag('met-tullio')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'done'],
  effects: { hello: met('tullio') },
  where: [{ node: 'where' }],
  hint: [{ node: 'tip' }],
  play: { minigameId: 'radio-tuner' },
  asks: [{ textKey: 'dlg.tullio.ask-story', next: 'story' }],
  nodes: [
    answer('tullio', 'story', 'dlg.tullio.story', { next: 'story-end' }),
    answer('tullio', 'story-end', 'dlg.tullio.story-end'),
  ],
  favour: favourTalk(
    'tullio',
    'radio',
    'una-voce-nel-fruscio',
    { kind: 'minigame-done', minigameId: 'radio-tuner' },
    true,
  ),
});

const miro = conversation({
  id: 'miro',
  go: {
    'holder-yes': { activityId: 'nothing-holder', to: 'led' },
    'holder-where': { activityId: 'nothing-holder', to: 'led' },
  },
  entries: [{ nodeId: 'again', when: [flag('met-miro')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('miro') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [{ textKey: 'dlg.miro.ask-use', next: 'use' }],
  nodes: [
    answer('miro', 'use', 'dlg.miro.use', { choices: [{ textKey: 'dlg.miro.laugh', next: 'laugh' }] }),
    answer('miro', 'laugh', 'dlg.miro.laugh-back', { animation: 'wave' }),
  ],
  favour: favourTalk('miro', 'holder', 'il-porta-niente', {
    kind: 'activity-completed',
    activityId: 'nothing-holder',
  }),
  project: projectTalk('miro'),
});

const amal = conversation({
  id: 'amal',
  go: {
    'lamp-yes': { activityId: 'lamp-choice', to: 'lamp' },
    'lamp-where': { activityId: 'lamp-choice', to: 'lamp' },
  },
  entries: [
    { nodeId: 'board', when: [boardSeen, flag('met-amal')] },
    { nodeId: 'again', when: [flag('met-amal')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'board'],
  effects: { hello: met('amal') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [
    { textKey: 'dlg.amal.ask-print', next: 'print' },
    { textKey: 'dlg.amal.ask-miro', next: 'miro' },
  ],
  nodes: [answer('amal', 'print', 'dlg.amal.print'), answer('amal', 'miro', 'dlg.amal.miro')],
  favour: favourTalk('amal', 'lamp', 'diciotto-disegni', {
    kind: 'activity-completed',
    activityId: 'lamp-choice',
  }),
});

export default [pixel, nives, tullio, miro, amal];
