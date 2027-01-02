import type { DiscoveryDefinition } from '../../contracts';

const theLentPot: DiscoveryDefinition = {
  id: 'il-vaso-in-prestito',
  titleKey: 'disc-pot.title',
  clueKey: 'disc-pot.clue',
  storyKey: 'disc-pot.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'la-goccia-giusta' },
};

export default theLentPot;
