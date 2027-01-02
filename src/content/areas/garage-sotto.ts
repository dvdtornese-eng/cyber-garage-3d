import type { AreaDefinition } from '../../contracts';

/**
 * Il piano sotto il Garage: sei stanze intorno a un atrio, ci si arriva in ascensore. È un'area a parte: quando si scende,
 * il piano di sopra si libera. Il resto arriva dalle stanze in `src/content/rooms/garage-sotto-*.ts`.
 */
export default {
  id: 'garage-sotto',
  nameKey: 'area.garage-sotto',
  bounds: { min: [0, 0], max: [0, 0] },
  // Appena usciti dall'ascensore, con il Pozzo davanti.
  spawns: { default: { position: [0, 0, 3.6], heading: Math.PI } },
  colliders: [],
  interactables: [],
  npcIds: [],
} satisfies AreaDefinition;
