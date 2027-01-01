import type { MinigameDefinition } from '../../contracts';

const sway: MinigameDefinition = {
  id: 'non-farlo-dondolare',
  titleKey: 'mg-sway.title',
  ruleKey: 'mg-sway.rule',
  placeKey: 'mg-sway.place',
  recordKey: 'mg-sway.record',
  levels: 6,
  better: 'low',
  requires: [{ kind: 'activity-completed', activityId: 'robot-arm' }],
};

export default sway;
