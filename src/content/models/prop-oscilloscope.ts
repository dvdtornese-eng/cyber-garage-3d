import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/prop-oscilloscope.glb?url';

export default {
  id: 'prop-oscilloscope',
  url,
  kind: 'prop',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 3000, kilobytes: 250, textureSize: 512 },
} satisfies ModelDefinition;
