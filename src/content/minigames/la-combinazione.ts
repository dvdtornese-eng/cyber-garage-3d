import type { MinigameDefinition } from '../../contracts';

// Più segni, poi più rulli: ogni passo moltiplica le combinazioni.
export default {
  id: 'la-combinazione',
  titleKey: 'mg.combo.title',
  ruleKey: 'mg.combo.rule',
  placeKey: 'mg.combo.place',
  recordKey: 'mg.combo.record',
  levels: 6,
  better: 'low',
} satisfies MinigameDefinition;
