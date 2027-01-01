import type { FavourDefinition } from '../../contracts';

export default [
  {
    id: 'una-voce-nel-fruscio',
    npcId: 'tullio',
    titleKey: 'favour.radio.title',
    summaryKey: 'favour.radio.summary',
    target: { kind: 'play', minigameId: 'radio-tuner' },
  },
  {
    id: 'il-porta-niente',
    npcId: 'miro',
    titleKey: 'favour.holder.title',
    summaryKey: 'favour.holder.summary',
    target: { kind: 'activity', activityId: 'nothing-holder' },
  },
  {
    id: 'diciotto-disegni',
    npcId: 'amal',
    titleKey: 'favour.lamp.title',
    summaryKey: 'favour.lamp.summary',
    target: { kind: 'activity', activityId: 'lamp-choice' },
  },
] satisfies FavourDefinition[];
