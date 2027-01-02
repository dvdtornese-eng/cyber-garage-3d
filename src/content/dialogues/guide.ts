import type { Condition } from '../../contracts';
import { answer, conversation } from './topics';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const met = (id: string) => [{ kind: 'set-flag' as const, flag: `met-${id}`, value: true }];

// Le guide dei corsi del piano sotto. Carattere e frasi da esperienza/stanze-nuove.md; il Progetto le rilegge.
const irene = conversation({
  id: 'irene',
  entries: [{ nodeId: 'again', when: [flag('met-irene')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('irene') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [
    { textKey: 'dlg.irene.ask-cold', next: 'cold' },
    { textKey: 'dlg.irene.ask-nonna', next: 'nonna' },
  ],
  nodes: [answer('irene', 'cold', 'dlg.irene.cold'), answer('irene', 'nonna', 'dlg.irene.nonna')],
});

const tullio = conversation({
  id: 'tullio-radio',
  entries: [{ nodeId: 'again', when: [flag('met-tullio-radio')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('tullio-radio') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [
    { textKey: 'dlg.tullio-radio.ask-wave', next: 'wave' },
    { textKey: 'dlg.tullio-radio.ask-noise', next: 'noise' },
  ],
  nodes: [
    answer('tullio-radio', 'wave', 'dlg.tullio-radio.wave'),
    answer('tullio-radio', 'noise', 'dlg.tullio-radio.noise'),
  ],
});

const nives = conversation({
  id: 'nives-energia',
  entries: [{ nodeId: 'again', when: [flag('met-nives-energia')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('nives-energia') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [
    { textKey: 'dlg.nives-energia.ask-source', next: 'source' },
    { textKey: 'dlg.nives-energia.ask-grid', next: 'grid' },
  ],
  nodes: [
    answer('nives-energia', 'source', 'dlg.nives-energia.source'),
    answer('nives-energia', 'grid', 'dlg.nives-energia.grid'),
  ],
});

const amal = conversation({
  id: 'amal-virtuale',
  entries: [{ nodeId: 'again', when: [flag('met-amal-virtuale')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('amal-virtuale') },
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  asks: [
    { textKey: 'dlg.amal-virtuale.ask-white', next: 'white' },
    { textKey: 'dlg.amal-virtuale.ask-head', next: 'head' },
  ],
  nodes: [
    answer('amal-virtuale', 'white', 'dlg.amal-virtuale.white'),
    answer('amal-virtuale', 'head', 'dlg.amal-virtuale.head'),
  ],
});

export default [irene, tullio, nives, amal];
