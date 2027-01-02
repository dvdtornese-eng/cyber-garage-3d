import type { MinigameDefinition } from '../../contracts';

const rings: MinigameDefinition = {
  id: 'anelli-in-volo',
  titleKey: 'mg-rings.title',
  ruleKey: 'mg-rings.rule',
  placeKey: 'mg-rings.place',
  recordKey: 'mg-rings.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'l-anello-acceso' }],
};

export default rings;
