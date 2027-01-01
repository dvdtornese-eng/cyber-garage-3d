import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/room-robotics.glb?url';

export default {
  id: 'room-robotics',
  url,
  kind: 'room',
  credit: {
    author: 'Poly Haven (arredi), stanza originale',
    license: 'CC0-1.0',
    source: 'https://polyhaven.com/models',
  },
  budget: { triangles: 92_000, kilobytes: 2000, textureSize: 512 },
  nodes: ['foglio-colori', 'vertici-colori', 'luci', 'vetro'],
} satisfies ModelDefinition;
