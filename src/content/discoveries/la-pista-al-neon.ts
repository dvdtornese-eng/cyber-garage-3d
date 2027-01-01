import type { DiscoveryDefinition } from '../../contracts';

const theNeonTrack: DiscoveryDefinition = {
  id: 'la-pista-al-neon',
  titleKey: 'disc-neon.title',
  clueKey: 'disc-neon.clue',
  storyKey: 'disc-neon.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'il-labirinto-di-luce' },
};

export default theNeonTrack;
