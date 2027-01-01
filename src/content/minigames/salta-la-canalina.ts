import type { MinigameDefinition } from '../../contracts';

const jumpTheDrain: MinigameDefinition = {
  id: 'salta-la-canalina',
  titleKey: 'mg-drain.title',
  ruleKey: 'mg-drain.rule',
  placeKey: 'mg-drain.place',
  recordKey: 'mg-drain.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-canalina' }],
};

export default jumpTheDrain;
