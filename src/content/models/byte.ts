import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/byte.glb?url';

export default {
  id: 'byte',
  url,
  kind: 'mascot',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 11000, kilobytes: 600, textureSize: 1024 },
  animations: ['idle', 'wave', 'talk', 'walk', 'cheer', 'work'],
} satisfies ModelDefinition;
