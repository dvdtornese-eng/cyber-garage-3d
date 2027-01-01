import type { MinigameDefinition } from '../../minigames/types';

const sequence: MinigameDefinition = {
  id: 'sequenza-byte',
  titleKey: 'mg.sequence.title',
  ruleKey: 'mg.sequence.rule',
  engineId: 'sequenza-byte',
  levels: [
    { length: 3, pads: 4, beat: 0.75 },
    { length: 4, pads: 4, beat: 0.7 },
    { length: 5, pads: 4, beat: 0.6 },
    { length: 6, pads: 5, beat: 0.6 },
    { length: 7, pads: 6, beat: 0.55 },
    { length: 8, pads: 6, beat: 0.5 },
  ],
};

export default sequence;
