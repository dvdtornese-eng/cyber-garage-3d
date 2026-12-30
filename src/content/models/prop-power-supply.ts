import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/prop-power-supply.glb?url';

export default {
  id: 'prop-power-supply',
  url,
  kind: 'prop',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 2000, kilobytes: 200, textureSize: 512 },
} satisfies ModelDefinition;
