import type { MinigameDefinition } from '../../contracts';

// Due famiglie, poi tre, poi quattro; poi sbagli contati, trabocchetti, famiglie nascoste nella scrittura.
export default {
  id: 'quattro-famiglie',
  titleKey: 'mg.famiglie.title',
  ruleKey: 'mg.famiglie.rule',
  placeKey: 'mg.famiglie.place',
  // Il numero sono i gruppi provati: quante le famiglie, se non si sbaglia.
  recordKey: 'mg.famiglie.record',
  levels: 6,
  better: 'low',
} satisfies MinigameDefinition;
