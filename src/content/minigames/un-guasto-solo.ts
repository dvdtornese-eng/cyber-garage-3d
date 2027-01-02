import type { MinigameDefinition } from '../../contracts';

const oneFault: MinigameDefinition = {
  id: 'un-guasto-solo',
  titleKey: 'mg-fault.title',
  ruleKey: 'mg-fault.rule',
  placeKey: 'mg-fault.place',
  recordKey: 'mg-fault.record',
  levels: 6,
  better: 'low',
  requires: [{ kind: 'discovered', discoveryId: 'l-oscilloscopio-saluta' }],
};

export default oneFault;
