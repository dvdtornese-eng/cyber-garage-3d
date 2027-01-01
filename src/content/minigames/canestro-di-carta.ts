import type { MinigameDefinition } from '../../contracts';

// La distanza cresce, poi arrivano l'aria del ventilatore e il cestino sul carrello.
export default {
  id: 'canestro-di-carta',
  titleKey: 'mg.basket.title',
  ruleKey: 'mg.basket.rule',
  placeKey: 'mg.basket.place',
  recordKey: 'mg.basket.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-palla-di-carta' }],
} satisfies MinigameDefinition;
