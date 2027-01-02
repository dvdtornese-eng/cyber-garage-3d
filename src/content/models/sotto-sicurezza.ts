import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/sotto-sicurezza.glb?url';

export default {
  id: 'sotto-sicurezza',
  url,
  kind: 'room',
  credit: { author: 'Stanza originale', license: 'CC0-1.0', source: 'scripts/stanze/sotto_sicurezza.py' },
  budget: { triangles: 26_000, kilobytes: 320, textureSize: 512 },
  nodes: [
    'foglio-colori',
    'luci',
    'vertici-colori',
    'vertici-mobile-plastico-colori',
    'vertici-mobile-tornello-colori',
  ],
} satisfies ModelDefinition;
