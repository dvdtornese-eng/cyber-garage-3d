import type { ExplorableObject, Vec3 } from '../../contracts';

// Spostamenti della vista esplosa, in metri. I nodi del modello hanno lo stesso nome delle parti.
const PARTS: Record<string, { explode: Vec3; related: string[] }> = {
  base: { explode: [0, 0, 0], related: ['processor'] },
  processor: {
    explode: [0, 0.084, 0],
    related: ['base', 'regulator', 'memory', 'pins', 'data-port', 'clock', 'status-light', 'button'],
  },
  memory: { explode: [0.036, 0.056, 0], related: ['regulator', 'processor'] },
  pins: { explode: [0, 0.04, 0.036], related: ['processor'] },
  power: { explode: [-0.032, 0.052, -0.032], related: ['regulator'] },
  regulator: { explode: [-0.012, 0.1, -0.02], related: ['power', 'processor', 'memory'] },
  'data-port': { explode: [-0.048, 0.06, 0.008], related: ['processor'] },
  clock: { explode: [0.004, 0.116, -0.04], related: ['processor'] },
  'status-light': { explode: [0.032, 0.084, -0.024], related: ['processor'] },
  button: { explode: [0.036, 0.06, 0.024], related: ['processor'] },
};

export default {
  id: 'electronics-board',
  version: 1,
  nameKey: 'board.name',
  introKey: 'board.intro',
  model: { kind: 'code', builder: 'electronics-board' },
  parts: Object.entries(PARTS).map(([id, { explode, related }]) => ({
    id,
    node: id,
    ...(id === 'base' ? {} : { parentId: 'base' }),
    nameKey: `board.${id}.name`,
    functionKey: `board.${id}.function`,
    relationKey: `board.${id}.relation`,
    curiosityKey: `board.${id}.curiosity`,
    explode,
    relatedPartIds: related,
  })),
  flows: [
    {
      id: 'energy',
      nameKey: 'board.flow.energy',
      kind: 'energy',
      partIds: ['power', 'regulator', 'processor'],
    },
    {
      id: 'signals',
      nameKey: 'board.flow.signals',
      kind: 'signal',
      partIds: ['data-port', 'processor', 'pins'],
    },
  ],
} satisfies ExplorableObject;
