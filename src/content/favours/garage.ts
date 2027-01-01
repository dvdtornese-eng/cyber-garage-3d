import type { FavourDefinition } from '../../contracts';

export default [
  {
    id: 'l-elica-di-gino',
    npcId: 'rocco',
    titleKey: 'favour.gino.title',
    summaryKey: 'favour.gino.summary',
    target: { kind: 'activity', activityId: 'gino-prop' },
  },
  {
    id: 'un-cassetto-di-led',
    npcId: 'ada',
    titleKey: 'favour.leds.title',
    summaryKey: 'favour.leds.summary',
    target: { kind: 'activity', activityId: 'led-drawer' },
  },
  {
    // Nives sta in piazza, ma il suo vaso aspetta sul banco di Elettronica, dove c'è il sensore.
    id: 'il-basilico-ha-sete',
    npcId: 'nives',
    titleKey: 'favour.basil.title',
    summaryKey: 'favour.basil.summary',
    target: { kind: 'activity', activityId: 'basil-water' },
  },
  {
    id: 'lo-zaino-dimenticato',
    npcId: 'teo',
    titleKey: 'favour.bag.title',
    summaryKey: 'favour.bag.summary',
    target: { kind: 'activity', activityId: 'forgotten-bag' },
  },
  {
    id: 'il-divano-occupato',
    npcId: 'lina',
    titleKey: 'favour.turns.title',
    summaryKey: 'favour.turns.summary',
    target: { kind: 'activity', activityId: 'break-turns' },
  },
] satisfies FavourDefinition[];
