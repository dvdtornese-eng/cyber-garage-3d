import type { FavourDefinition } from '../../contracts';

export default [
  {
    id: 'l-elica-di-gino',
    npcId: 'rocco',
    titleKey: 'favour.gino.title',
    summaryKey: 'favour.gino.summary',
    target: { kind: 'activity', activityId: 'gino-prop' },
  },
] satisfies FavourDefinition[];
