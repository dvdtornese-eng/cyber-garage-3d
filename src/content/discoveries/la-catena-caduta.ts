import type { DiscoveryDefinition } from '../../contracts';

const fallenChain: DiscoveryDefinition = {
  id: 'la-catena-caduta',
  titleKey: 'disc-chain.title',
  clueKey: 'disc-chain.clue',
  storyKey: 'disc-chain.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'cambia-marcia' },
};

export default fallenChain;
