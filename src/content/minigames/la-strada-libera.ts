import type { MinigameDefinition } from '../../contracts';

// Più righe, poi capsule urgenti e tubi rotti.
export default {
  id: 'la-strada-libera',
  titleKey: 'mg.strada.title',
  ruleKey: 'mg.strada.rule',
  placeKey: 'mg.strada.place',
  recordKey: 'mg.strada.record',
  levels: 6,
  better: 'high',
} satisfies MinigameDefinition;
