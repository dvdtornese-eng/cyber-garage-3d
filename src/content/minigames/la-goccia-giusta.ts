import type { MinigameDefinition } from '../../contracts';

const drip: MinigameDefinition = {
  id: 'la-goccia-giusta',
  titleKey: 'mg-drip.title',
  ruleKey: 'mg-drip.rule',
  placeKey: 'mg-drip.place',
  recordKey: 'mg-drip.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'il-vaso-in-prestito' }],
};

export default drip;
