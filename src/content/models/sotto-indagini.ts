import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/sotto-indagini.glb?url';

export default {
  id: 'sotto-indagini',
  url,
  kind: 'room',
  credit: { author: 'Stanza originale', license: 'CC0-1.0', source: 'scripts/stanze/sotto_indagini.py' },
  budget: { triangles: 26_000, kilobytes: 320, textureSize: 512 },
  nodes: [
    'foglio-colori',
    'luci',
    'vertici-colori',
    'vertici-mobile-foto-bacheca-colori',
    'vertici-mobile-foto-tavolo-colori',
  ],
} satisfies ModelDefinition;
