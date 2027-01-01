import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/room-printing.glb?url';

export default {
  id: 'room-printing',
  url,
  kind: 'room',
  credit: {
    author: 'Poly Haven (arredi), stanza originale',
    license: 'CC0-1.0',
    source: 'https://polyhaven.com/models',
  },
  budget: { triangles: 72_000, kilobytes: 2000, textureSize: 512 },
  nodes: ['foglio-colori', 'vertici-colori', 'luci', 'vetro'],
} satisfies ModelDefinition;
