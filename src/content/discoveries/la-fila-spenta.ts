import type { DiscoveryDefinition } from '../../contracts';

const theDarkString: DiscoveryDefinition = {
  id: 'la-fila-spenta',
  titleKey: 'disc-string.title',
  clueKey: 'disc-string.clue',
  storyKey: 'disc-string.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'la-lampadina-colpevole' },
};

export default theDarkString;
