import type { MinigameDefinition } from '../../contracts';

const signal: MinigameDefinition = {
  id: 'caccia-al-segnale',
  titleKey: 'mg-signal.title',
  ruleKey: 'mg-signal.rule',
  placeKey: 'mg-signal.place',
  recordKey: 'mg-signal.record',
  levels: 6,
  better: 'low',
  walk: true,
};

export default signal;
