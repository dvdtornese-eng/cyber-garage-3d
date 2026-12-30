import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/byte.glb?url';

export default {
  id: 'byte',
  url,
  kind: 'mascot',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 4000, kilobytes: 150, textureSize: 512 },
  animations: ['idle', 'wave', 'talk', 'walk', 'cheer', 'work'],
} satisfies ModelDefinition;
