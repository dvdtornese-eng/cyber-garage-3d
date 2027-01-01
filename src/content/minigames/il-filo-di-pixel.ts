import type { MinigameDefinition } from '../../contracts';

const thePixelLine: MinigameDefinition = {
  id: 'il-filo-di-pixel',
  titleKey: 'mg-filo.title',
  ruleKey: 'mg-filo.rule',
  placeKey: 'mg-filo.place',
  recordKey: 'mg-filo.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'il-quaderno-di-pixel' }],
};

export default thePixelLine;
