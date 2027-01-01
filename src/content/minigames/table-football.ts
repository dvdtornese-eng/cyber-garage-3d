import type { MinigameDefinition } from '../../contracts';

// Un livello per avversario, dal più distratto a chi usa le sponde.
export default {
  id: 'table-football',
  titleKey: 'mg.football.title',
  ruleKey: 'mg.football.rule',
  placeKey: 'mg.football.place',
  recordKey: 'mg.football.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-pallina-sparita' }],
} satisfies MinigameDefinition;
