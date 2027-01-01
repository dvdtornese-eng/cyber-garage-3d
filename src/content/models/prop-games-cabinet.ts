import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/prop-games-cabinet.glb?url';

export default {
  id: 'prop-games-cabinet',
  url,
  kind: 'prop',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 3000, kilobytes: 150, textureSize: 512 },
  nodes: ['mobile', 'schermo', 'tasti', 'manopola', 'tasto-grande'],
} satisfies ModelDefinition;
