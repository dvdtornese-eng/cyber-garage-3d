import type { AreaDefinition } from '../../contracts';

export default {
  id: 'campus',
  nameKey: 'area.campus',
  bounds: { min: [-30, -30], max: [30, 30] },
  spawns: {
    default: { position: [0, 0, 14], heading: Math.PI },
    'from-garage': { position: [0, 0, -14], heading: 0 },
  },
  colliders: [],
  interactables: [
    {
      id: 'garage-door',
      labelKey: 'station.garage-door',
      position: [0, 0, -17],
      radius: 3,
      labelHeight: 2.6,
      availability: 'ready',
      actions: [{ labelKey: 'action.enter', kind: 'travel', areaId: 'garage', spawnId: 'default' }],
    },
  ],
  npcIds: [],
} satisfies AreaDefinition;
