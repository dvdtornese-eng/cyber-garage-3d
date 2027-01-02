import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/sotto-nodo.glb?url';

export default {
  id: 'sotto-nodo',
  url,
  kind: 'room',
  credit: { author: 'Stanza originale', license: 'CC0-1.0', source: 'scripts/stanze/sotto_nodo.py' },
  budget: { triangles: 26_000, kilobytes: 320, textureSize: 512 },
  nodes: [
    'foglio-colori',
    'luci',
    'vertici-colori',
    'vertici-mobile-anta-destra-colori',
    'vertici-mobile-anta-sinistra-colori',
  ],
} satisfies ModelDefinition;
