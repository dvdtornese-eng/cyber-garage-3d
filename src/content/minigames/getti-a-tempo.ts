import type { MinigameDefinition } from '../../contracts';

const jetsInTime: MinigameDefinition = {
  id: 'getti-a-tempo',
  titleKey: 'mg-jets.title',
  ruleKey: 'mg-jets.rule',
  placeKey: 'mg-jets.place',
  recordKey: 'mg-jets.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-fontana-chiede' }],
};

export default jetsInTime;
