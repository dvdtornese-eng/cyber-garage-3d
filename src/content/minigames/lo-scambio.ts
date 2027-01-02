import type { MinigameDefinition } from '../../contracts';

// Uno scambio a bascula, poi due, i nastri che si riuniscono, quattro casse e lo scambio che non scatta.
export default {
  id: 'lo-scambio',
  titleKey: 'mg.scambio.title',
  ruleKey: 'mg.scambio.rule',
  placeKey: 'mg.scambio.place',
  recordKey: 'mg.scambio.record',
  levels: 6,
  better: 'low',
} satisfies MinigameDefinition;
