import type { MinigameDefinition } from '../../contracts';

const seeds: MinigameDefinition = {
  id: 'semi-nel-vento',
  titleKey: 'mg-seeds.title',
  ruleKey: 'mg-seeds.rule',
  placeKey: 'mg-seeds.place',
  recordKey: 'mg-seeds.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'sotto-il-grande-albero' }],
};

export default seeds;
