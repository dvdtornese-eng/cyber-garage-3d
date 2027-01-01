import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/room-hangar.glb?url';

export default {
  id: 'room-hangar',
  url,
  kind: 'room',
  credit: {
    author: 'Poly Haven (arredi), stanza originale',
    license: 'CC0-1.0',
    source: 'https://polyhaven.com/models',
  },
  budget: { triangles: 82_000, kilobytes: 3000, textureSize: 512 },
  nodes: ['foglio-colori', 'vertici-colori', 'luci', 'vetro', 'vertici-serramenti-colori'],
} satisfies ModelDefinition;
