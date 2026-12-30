import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/avatar-female.glb?url';

export default {
  id: 'avatar-female',
  url,
  kind: 'character',
  credit: {
    author: 'Kay Lousberg (animazioni KayKit), modello originale',
    license: 'CC0-1.0',
    source: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
  },
  budget: { triangles: 7000, kilobytes: 350, textureSize: 512 },
  nodes: ['backpack', 'hair-curly', 'hair-long', 'hair-medium', 'hair-ponytail', 'hair-short'],
  animations: ['cheer', 'idle', 'interact', 'run', 'sit', 'walk', 'wave', 'talk', 'work'],
} satisfies ModelDefinition;
