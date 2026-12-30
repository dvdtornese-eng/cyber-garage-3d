import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/pixel.glb?url';

export default {
  id: 'pixel',
  url,
  kind: 'mascot',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 6500, kilobytes: 200, textureSize: 512 },
  animations: ['idle', 'wave', 'talk', 'walk', 'cheer', 'work'],
} satisfies ModelDefinition;
