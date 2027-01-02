import type { AreaDefinition } from '../../contracts';

/** Confini, ostacoli, postazioni e personaggi arrivano dalle stanze in `src/content/rooms/garage-*.ts`. */
export default {
  id: 'garage',
  nameKey: 'area.garage',
  bounds: { min: [0, 0], max: [0, 0] },
  spawns: {
    default: { position: [0, 0, 3.6], heading: Math.PI },
    // Davanti alle porte dell'ascensore, sulla parete ovest dell'Officina.
    ascensore: { position: [-8, 0, 5.2], heading: Math.PI / 2 },
  },
  colliders: [],
  interactables: [],
  npcIds: [],
} satisfies AreaDefinition;
