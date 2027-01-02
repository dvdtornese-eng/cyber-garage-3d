import type { MinigameDefinition } from '../../contracts';

// Prima un attacco alla volta, poi di più, con mosse e trucchi nuovi da tutte e due le parti.
export default {
  id: 'tieni-acceso-il-garage',
  titleKey: 'mg.quadro.title',
  ruleKey: 'mg.quadro.rule',
  placeKey: 'mg.quadro.place',
  recordKey: 'mg.quadro.record',
  levels: 6,
  better: 'high',
} satisfies MinigameDefinition;
