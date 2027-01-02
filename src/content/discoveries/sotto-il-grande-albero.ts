import type { DiscoveryDefinition } from '../../contracts';
import { layout } from '../areas/campus';

const [x, z] = layout.secrets.bigTree;

const underTheTree: DiscoveryDefinition = {
  id: 'sotto-il-grande-albero',
  titleKey: 'disc-seeds.title',
  clueKey: 'disc-seeds.clue',
  storyKey: 'disc-seeds.story',
  // Fermi sotto la chioma: chi passa soltanto non fa in tempo.
  trigger: { kind: 'stay', areaId: 'campus', position: [x, 0, z], radius: 2, seconds: 4 },
  opens: { kind: 'play', minigameId: 'semi-nel-vento' },
};

export default underTheTree;
