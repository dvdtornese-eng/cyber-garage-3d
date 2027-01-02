import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/room-break.glb?url';

export default {
  id: 'room-break',
  url,
  kind: 'room',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 90_000, kilobytes: 2800, textureSize: 512 },
  nodes: ['foglio-colori', 'vertici-colori', 'luci', 'vetro'],
} satisfies ModelDefinition;
