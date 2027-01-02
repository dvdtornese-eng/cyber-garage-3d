import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/sotto-energia.glb?url';

export default {
  id: 'sotto-energia',
  url,
  kind: 'room',
  credit: { author: 'Stanza originale', license: 'CC0-1.0', source: 'scripts/stanze/sotto_energia.py' },
  budget: { triangles: 26_000, kilobytes: 320, textureSize: 512 },
  nodes: [
    'foglio-colori',
    'luci',
    'vertici-colori',
    'vertici-mobile-luci-quartiere-colori',
    'vertici-mobile-pannelli-colori',
    'vertici-mobile-volano-colori',
  ],
} satisfies ModelDefinition;
