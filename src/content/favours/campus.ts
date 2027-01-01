import type { FavourDefinition } from '../../contracts';

export default [
  {
    id: 'una-voce-nel-fruscio',
    npcId: 'tullio',
    titleKey: 'favour.radio.title',
    summaryKey: 'favour.radio.summary',
    target: { kind: 'play', minigameId: 'radio-tuner' },
  },
] satisfies FavourDefinition[];
