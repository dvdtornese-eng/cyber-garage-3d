// Le conversazioni di Vera ed Elio, con il favore che ciascuno chiede (favourTalk).
import type { Condition } from '../../contracts';
import { favourTalk } from '../../npc/logic/favours';
import { answer, conversation } from './topics';

const flag = (name: string): Condition => ({ kind: 'flag', flag: name });
const met = (id: string) => [{ kind: 'set-flag' as const, flag: `met-${id}`, value: true }];
const completata = (activityId: string): Condition => ({ kind: 'activity-completed', activityId });

// Le battute stanno nei testi del piano di sotto; il favore si chiede con favourTalk.
const vera = conversation({
  id: 'vera',
  entries: [{ nodeId: 'again', when: [flag('met-vera')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('vera') },
  waves: ['hello'],
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  favour: favourTalk('vera', 'lucchetto', 'il-lucchetto-di-nessuno', completata('il-lucchetto-di-nessuno')),
  asks: [
    { textKey: 'dlg.vera.ask-walls', next: 'walls' },
    { textKey: 'dlg.vera.ask-nets', next: 'nets' },
    { textKey: 'dlg.vera.ask-password', next: 'password' },
  ],
  nodes: [
    answer('vera', 'walls', 'dlg.vera.walls'),
    answer('vera', 'nets', 'dlg.vera.nets'),
    answer('vera', 'password', 'dlg.vera.password'),
  ],
});

const elio = conversation({
  id: 'elio',
  entries: [{ nodeId: 'again', when: [flag('met-elio')] }, { nodeId: 'hello' }],
  greetings: ['hello', 'again'],
  effects: { hello: met('elio') },
  waves: ['hello'],
  where: [{ node: 'where' }],
  hint: [{ node: 'hint' }],
  favour: favourTalk('elio', 'cassetto', 'il-cassetto-sbagliato', completata('il-cassetto-sbagliato')),
  asks: [
    { textKey: 'dlg.elio.ask-drawers', next: 'drawers' },
    { textKey: 'dlg.elio.ask-culprit', next: 'culprit' },
    { textKey: 'dlg.elio.ask-deleted', next: 'deleted' },
  ],
  nodes: [
    answer('elio', 'drawers', 'dlg.elio.drawers'),
    answer('elio', 'culprit', 'dlg.elio.culprit'),
    answer('elio', 'deleted', 'dlg.elio.deleted'),
  ],
});

export default [vera, elio];
