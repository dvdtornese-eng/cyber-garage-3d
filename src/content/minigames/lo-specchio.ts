import type { MinigameDefinition } from '../../contracts';

// Griglia più grande, due colori, specchio coricato, mezzo giro, disegno a memoria.
export default {
  id: 'lo-specchio',
  titleKey: 'mg.specchio.title',
  ruleKey: 'mg.specchio.rule',
  placeKey: 'mg.specchio.place',
  recordKey: 'mg.specchio.record',
  levels: 6,
  better: 'low',
} satisfies MinigameDefinition;
