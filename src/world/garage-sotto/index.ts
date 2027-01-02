// Il piano sotto il Garage: le stesse stanze di sopra, senza finestre. Ogni stanza si carica da sola: basta il file dei
// dati in `src/content/rooms/garage-sotto-*.ts` e il modello `sotto-<id>` con il suo foglio della luce.

import { garageArea, type Doorway } from '../garage';
import type { RoomFactory } from '../garage/kit';
import plainRoom from './room';

const files = import.meta.glob<RoomFactory>('./rooms/*/index.ts', { import: 'default' });

/** I varchi dell'atrio verso le sei stanze, dalla pianta. */
export const DOORWAYS: readonly Doorway[] = [
  { room: 'nodo', side: 'west', at: -3.7, width: 2.2 },
  { room: 'nodo', side: 'west', at: 3.7, width: 2.2 },
  { room: 'nodo', side: 'east', at: -3.7, width: 2.2 },
  { room: 'nodo', side: 'east', at: 3.7, width: 2.2 },
  { room: 'nodo', side: 'north', at: -2.6, width: 2.2 },
  { room: 'nodo', side: 'north', at: 2.6, width: 2.2 },
];

export default garageArea({ files, windows: false, plain: plainRoom, doorways: DOORWAYS });
