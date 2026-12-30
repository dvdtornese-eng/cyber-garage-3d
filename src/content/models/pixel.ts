import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/pixel.glb?url';

export default {
  id: 'pixel',
  url,
  kind: 'mascot',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 12000, kilobytes: 650, textureSize: 1024 },
  animations: ['idle', 'wave', 'talk', 'walk', 'cheer', 'work'],
} satisfies ModelDefinition;
