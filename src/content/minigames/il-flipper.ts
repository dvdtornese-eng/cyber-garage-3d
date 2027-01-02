import type { MinigameDefinition } from '../../contracts';

const flipper: MinigameDefinition = {
  id: 'il-flipper',
  titleKey: 'mg-flip.title',
  ruleKey: 'mg-flip.rule',
  placeKey: 'mg-flip.place',
  recordKey: 'mg-flip.record',
  levels: 6,
  better: 'low',
};

export default flipper;
