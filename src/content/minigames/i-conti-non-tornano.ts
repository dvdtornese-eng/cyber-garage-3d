import type { MinigameDefinition } from '../../contracts';

const accounts: MinigameDefinition = {
  id: 'i-conti-non-tornano',
  titleKey: 'mg-conti.title',
  ruleKey: 'mg-conti.rule',
  placeKey: 'mg-conti.place-name',
  // Il numero è il confronto a cui si è arrivati: 1 = nessuno a vuoto.
  recordKey: 'mg-conti.record',
  levels: 6,
  better: 'low',
};

export default accounts;
