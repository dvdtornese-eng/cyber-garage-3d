import type { MinigameDefinition } from '../../contracts';

const changeGear: MinigameDefinition = {
  id: 'cambia-marcia',
  titleKey: 'mg-gear.title',
  ruleKey: 'mg-gear.rule',
  placeKey: 'mg-gear.place',
  recordKey: 'mg-gear.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-catena-caduta' }],
};

export default changeGear;
