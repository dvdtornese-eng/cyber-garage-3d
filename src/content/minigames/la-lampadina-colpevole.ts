import type { MinigameDefinition } from '../../contracts';

const theGuiltyBulb: MinigameDefinition = {
  id: 'la-lampadina-colpevole',
  titleKey: 'mg-bulb.title',
  ruleKey: 'mg-bulb.rule',
  placeKey: 'mg-bulb.place',
  recordKey: 'mg-bulb.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-fila-spenta' }],
};

export default theGuiltyBulb;
