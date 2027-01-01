import type { DiscoveryDefinition } from '../../contracts';

const aroundTheTable: DiscoveryDefinition = {
  id: 'il-giro-del-tavolo',
  titleKey: 'disc-table.title',
  clueKey: 'disc-table.clue',
  storyKey: 'disc-table.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'l-ombra-giusta' },
};

export default aroundTheTable;
