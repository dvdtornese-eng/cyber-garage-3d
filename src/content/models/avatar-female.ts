import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/avatar-female.glb?url';

export default {
  id: 'avatar-female',
  url,
  kind: 'character',
  credit: {
    author: 'Corpo MakeHuman e movimenti Mesh2Motion (CC0), vestiti e capelli originali',
    license: 'CC0-1.0',
    source: 'https://github.com/Mesh2Motion/mesh2motion-app',
  },
  budget: { triangles: 14000, kilobytes: 900, textureSize: 1024 },
  nodes: ['backpack', 'hair-curly', 'hair-long', 'hair-medium', 'hair-ponytail', 'hair-short'],
  animations: [
    'idle',
    'walk',
    'run',
    'talk',
    'wave',
    'work',
    'sit',
    'interact',
    'cheer',
    'jump-start',
    'jump-air',
    'jump-land',
    'crouch-idle',
    'crouch-walk',
    'crouch-down',
    'crouch-up',
    'surprised',
    'sit-down',
    'stand-up',
    'turn-left',
    'turn-right',
  ],
} satisfies ModelDefinition;
