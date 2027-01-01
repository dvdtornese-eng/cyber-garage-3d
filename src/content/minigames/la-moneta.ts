import type { MinigameDefinition } from '../../contracts';

// Più righe e corsie, poi più monete: la prima prepara la strada a quella dopo.
export default {
  id: 'la-moneta',
  titleKey: 'mg.coin.title',
  ruleKey: 'mg.coin.rule',
  placeKey: 'mg.coin.place',
  recordKey: 'mg.coin.record',
  levels: 6,
  better: 'low',
  requires: [{ kind: 'discovered', discoveryId: 'la-moneta-incastrata' }],
} satisfies MinigameDefinition;
