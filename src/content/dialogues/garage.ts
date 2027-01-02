import type { Condition, DialogueChoice } from '../../contracts';
import { favourTalk } from '../../npc/logic/favours';
import { answer, conversation } from './topics';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const completed = (activityId: string): Condition => ({ kind: 'activity-completed', activityId });
const ledStarted: Condition = { kind: 'activity-started', activityId: 'led-circuit' };
const ledDone = completed('led-circuit');
const armDone = completed('robot-arm');
const netDone = completed('network-safety');
const brainDone = completed('second-brain');
const mapDone = completed('concept-map');
const codeDone = completed('vibe-coding');
const printDone = completed('print-3d');
const droneDone = completed('drone-build');
const not = (condition: Condition): Condition => ({ kind: 'not', condition });
const offered = (favourId: string): Condition => ({ kind: 'favour-offered', favourId });
const ginoDone = completed('gino-prop');
const ballFound: Condition = { kind: 'discovered', discoveryId: 'la-pallina-sparita' };
const placed: Condition = { kind: 'module-completed', activityId: 'led-circuit', moduleId: 'posizionare' };
const boardSeen: Condition = { kind: 'object-explored', objectId: 'electronics-board' };
const met = (id: string) => [{ kind: 'set-flag' as const, flag: `met-${id}`, value: true }];

const byte = conversation({
  id: 'byte',
  go: {
    tour: { activityId: 'led-circuit', to: 'led' },
    hint: { activityId: 'led-circuit', to: 'led' },
    'hint-resume': { activityId: 'led-circuit', to: 'led' },
  },
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-byte')] },
    { nodeId: 'resume', when: [ledStarted, flag('met-byte')] },
    { nodeId: 'again', when: [flag('met-byte')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'resume', 'done'],
  effects: { hello: met('byte') },
  waves: ['hello', 'done'],
  where: [
    { node: 'tour', when: [not(ledDone)] },
    { node: 'where-done', when: [ledDone] },
  ],
  hint: [
    { node: 'hint', when: [not(ledStarted)] },
    { node: 'hint-resume', when: [ledStarted, not(ledDone)] },
    { node: 'hint-done', when: [ledDone] },
  ],
  play: { minigameId: 'byte-sequence' },
  asks: [
    { textKey: 'dlg.byte.ask-modes', next: 'modes' },
    { textKey: 'dlg.byte.ask-redo', next: 'redo', when: [ledDone] },
    { textKey: 'dlg.byte.ask-learned', next: 'learned', when: [ledDone] },
  ],
  nodes: [
    answer('byte', 'modes', 'dlg.byte.modes', { next: 'calm' }),
    answer('byte', 'calm', 'dlg.byte.calm'),
    answer('byte', 'redo', 'dlg.byte.redo'),
    answer('byte', 'learned', 'dlg.byte.learned'),
  ],
});

const ada = conversation({
  id: 'ada',
  go: {
    where: { activityId: 'led-circuit', to: 'led' },
    'leds-yes': { activityId: 'led-drawer', to: 'led' },
    'leds-where': { activityId: 'led-drawer', to: 'led' },
  },
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-ada')] },
    { nodeId: 'wires', when: [placed, flag('met-ada')] },
    { nodeId: 'board', when: [boardSeen, flag('met-ada')] },
    { nodeId: 'again', when: [flag('met-ada')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'board', 'wires', 'done'],
  effects: { hello: met('ada') },
  where: [
    { node: 'where', when: [not(ledDone)] },
    { node: 'where-done', when: [ledDone] },
  ],
  hint: [
    { node: 'hint', when: [not(placed), not(ledDone)] },
    { node: 'hint-wires', when: [placed, not(ledDone)] },
    { node: 'hint-done', when: [ledDone] },
  ],
  play: { minigameId: 'untangle' },
  asks: [
    { textKey: 'dlg.ada.ask-led', next: 'led' },
    { textKey: 'dlg.ada.ask-board', next: 'board-tip' },
  ],
  nodes: [answer('ada', 'led', 'dlg.ada.led'), answer('ada', 'board-tip', 'dlg.ada.board-tip')],
  favour: favourTalk('ada', 'leds', 'un-cassetto-di-led', completed('led-drawer')),
});

const ginoAsks: DialogueChoice[] = [
  { textKey: 'dlg.rocco.ask-help', next: 'gino-ask', when: [not(offered('l-elica-di-gino'))] },
  { textKey: 'dlg.rocco.ask-gino', next: 'gino-where', when: [offered('l-elica-di-gino'), not(ginoDone)] },
];

const rocco = conversation({
  id: 'rocco',
  go: {
    'where-arm': { activityId: 'robot-arm', to: 'arm' },
    'gino-yes': { activityId: 'gino-prop', to: 'gino' },
    'gino-where': { activityId: 'gino-prop', to: 'gino' },
  },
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
  greetings: ['hello', 'again', 'open', 'done'],
  effects: { hello: met('rocco') },
  where: [
    { node: 'door', when: [not(ledDone)] },
    { node: 'where-arm', when: [ledDone, not(armDone)] },
    { node: 'where-done', when: [armDone] },
  ],
  hint: [
    { node: 'hint', when: [not(ledDone), not(armDone)] },
    { node: 'arm', when: [ledDone, not(armDone)] },
    { node: 'hint-done', when: [armDone] },
  ],
  play: { minigameId: 'non-farlo-dondolare', when: [armDone] },
  asks: [
    { textKey: 'dlg.rocco.ask-fly', next: 'fly' },
    { textKey: 'dlg.rocco.ask-bench', next: 'bench' },
    ...ginoAsks,
  ],
  nodes: [
    answer('rocco', 'fly', 'dlg.rocco.fly'),
    answer('rocco', 'bench', 'dlg.rocco.bench'),
    answer('rocco', 'gino-where', 'dlg.rocco.gino-where'),
    answer('rocco', 'gino-ask', 'dlg.rocco.gino-ask', {
      choices: [{ textKey: 'dlg.rocco.yes', next: 'gino-yes' }],
    }),
    answer('rocco', 'gino-yes', 'dlg.rocco.gino-yes', {
      animation: 'wave',
      effects: [{ kind: 'offer', favourId: 'l-elica-di-gino' }],
    }),
    answer('rocco', 'gino-thanks', 'dlg.rocco.gino-thanks', {
      animation: 'wave',
      effects: [{ kind: 'set-flag', flag: 'gino-thanked', value: true }],
    }),
  ],
});

/** Amal nello studio: accompagna i tre esercizi nel loro ordine. */
const amalStudio = conversation({
  id: 'amal-studio',
  go: {
    'tip-brain': { activityId: 'second-brain', to: 'brain' },
    'tip-map': { activityId: 'concept-map', to: 'map' },
    'tip-code': { activityId: 'vibe-coding', to: 'code' },
  },
  entries: [
    { nodeId: 'all', when: [brainDone, mapDone, codeDone, flag('met-amal')] },
    { nodeId: 'code', when: [brainDone, mapDone, flag('met-amal')] },
    { nodeId: 'map', when: [brainDone, flag('met-amal')] },
    { nodeId: 'again', when: [flag('met-amal')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'map', 'code', 'all'],
  effects: { hello: met('amal') },
  where: [{ node: 'where' }],
  hint: [
    { node: 'tip-brain', when: [not(brainDone)] },
    { node: 'tip-map', when: [brainDone, not(mapDone)] },
    { node: 'tip-code', when: [brainDone, mapDone, not(codeDone)] },
    { node: 'hint-done', when: [brainDone, mapDone, codeDone] },
  ],
  asks: [
    { textKey: 'dlg.amal-studio.ask-redo', next: 'redo', when: [codeDone] },
    { textKey: 'dlg.amal-studio.ask-door', next: 'door', when: [not(ledDone)] },
  ],
  nodes: [
    answer('amal-studio', 'redo', 'dlg.amal-studio.redo'),
    answer('amal-studio', 'door', 'dlg.amal-studio.door'),
  ],
});

/** Miro fra le reti: finché è chiusa dice come si apre. */
const miroNet = conversation({
  id: 'miro-rete',
  go: {
    'where-open': { activityId: 'network-safety', to: 'net' },
  },
  entries: [
    { nodeId: 'done', when: [netDone, flag('met-miro')] },
    { nodeId: 'open', when: [armDone, flag('met-miro')] },
    { nodeId: 'again', when: [flag('met-miro')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'open', 'done'],
  effects: { hello: met('miro') },
  where: [
    { node: 'door', when: [not(armDone), not(netDone)] },
    { node: 'where-open', when: [armDone, not(netDone)] },
    { node: 'where-done', when: [netDone] },
  ],
  hint: [
    { node: 'hint-locked', when: [not(armDone)] },
    { node: 'tip', when: [armDone] },
  ],
  play: { minigameId: 'chi-ha-bussato', when: [armDone] },
});

const teoBag = favourTalk('teo', 'bag', 'lo-zaino-dimenticato', completed('forgotten-bag'));

/** Teo è di casa in Stampa 3D: prima un consiglio, poi i complimenti. */
const teo = conversation({
  id: 'teo',
  go: {
    'where-print': { activityId: 'print-3d', to: 'print' },
    'bag-yes': { activityId: 'forgotten-bag', to: 'bag' },
    'bag-where': { activityId: 'forgotten-bag', to: 'bag' },
  },
  entries: [
    { nodeId: 'printed', when: [printDone, flag('met-teo')] },
    { nodeId: 'done', when: [ledDone, flag('met-teo')] },
    { nodeId: 'again', when: [flag('met-teo')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'done', 'printed'],
  effects: { hello: met('teo') },
  where: [
    { node: 'where', when: [not(ledDone), not(printDone)] },
    { node: 'where-print', when: [ledDone, not(printDone)] },
    { node: 'where-done', when: [printDone] },
  ],
  hint: [
    { node: 'hint', when: [not(ledDone), not(printDone)] },
    { node: 'tip', when: [ledDone, not(printDone)] },
    { node: 'hint-done', when: [printDone] },
  ],
  play: { minigameId: 'strato-su-strato', when: [ledDone] },
  asks: [
    { textKey: 'dlg.teo.ask-print', next: 'print' },
    { textKey: 'dlg.student.ask-stuck', next: 'stuck' },
  ],
  nodes: [answer('teo', 'print', 'dlg.teo.print'), answer('teo', 'stuck', 'dlg.teo.stuck')],
  favour: teoBag,
});

/** Lina sa dov'è finita la pallina del calcio balilla. */
const lina = conversation({
  id: 'lina',
  go: {
    'turns-yes': { activityId: 'break-turns', to: 'turns' },
    'turns-where': { activityId: 'break-turns', to: 'turns' },
  },
  entries: [
    { nodeId: 'done', when: [ledDone, flag('met-lina')] },
    { nodeId: 'again', when: [flag('met-lina')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'done'],
  effects: { hello: met('lina') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [
    { textKey: 'dlg.lina.ask-ball', next: 'ball', when: [not(ballFound)] },
    { textKey: 'dlg.lina.ask-notes', next: 'notes' },
    { textKey: 'dlg.student.ask-stuck', next: 'stuck' },
  ],
  nodes: [
    answer('lina', 'ball', 'dlg.lina.ball'),
    answer('lina', 'notes', 'dlg.lina.notes'),
    answer('lina', 'stuck', 'dlg.lina.stuck'),
  ],
  favour: favourTalk('lina', 'turns', 'il-divano-occupato', completed('break-turns')),
});

/** Tullio ai droni: finché la stanza è chiusa dice come si apre. */
const tullioDrones = conversation({
  id: 'tullio-droni',
  go: {
    'where-open': { activityId: 'drone-build', to: 'drone' },
  },
  entries: [
    { nodeId: 'done', when: [droneDone, flag('met-tullio')] },
    { nodeId: 'open', when: [netDone, flag('met-tullio')] },
    { nodeId: 'again', when: [flag('met-tullio')] },
    { nodeId: 'hello' },
  ],
  greetings: ['hello', 'again', 'open', 'done'],
  effects: { hello: met('tullio') },
  where: [
    { node: 'door', when: [not(netDone), not(droneDone)] },
    { node: 'where-open', when: [netDone, not(droneDone)] },
    { node: 'where-done', when: [droneDone] },
  ],
  hint: [
    { node: 'hint-locked', when: [not(netDone), not(droneDone)] },
    { node: 'tip', when: [netDone, not(droneDone)] },
    { node: 'hint-done', when: [droneDone] },
  ],
});

export default [byte, ada, rocco, amalStudio, miroNet, lina, teo, tullioDrones];
