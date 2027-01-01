import type { DiscoveryDefinition } from '../../contracts';

const theRound: DiscoveryDefinition = {
  id: 'il-giro-del-robot',
  titleKey: 'disc-route.title',
  clueKey: 'disc-route.clue',
  storyKey: 'disc-route.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'una-linea-sola' },
};

export default theRound;
