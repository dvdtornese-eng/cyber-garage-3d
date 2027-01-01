import type { MinigameDefinition } from '../../contracts';

const oneLine: MinigameDefinition = {
  id: 'una-linea-sola',
  titleKey: 'mg-line.title',
  ruleKey: 'mg-line.rule',
  placeKey: 'mg-line.place',
  recordKey: 'mg-line.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'il-giro-del-robot' }],
};

export default oneLine;
