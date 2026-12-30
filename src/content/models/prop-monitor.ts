import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/prop-monitor.glb?url';

export default {
  id: 'prop-monitor',
  url,
  kind: 'prop',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 1500, kilobytes: 150, textureSize: 512 },
} satisfies ModelDefinition;
