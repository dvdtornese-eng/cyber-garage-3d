import type { DiscoveryDefinition } from '../../contracts';

const theLitRing: DiscoveryDefinition = {
  id: 'l-anello-acceso',
  titleKey: 'disc-ring.title',
  clueKey: 'disc-ring.clue',
  storyKey: 'disc-ring.story',
  trigger: { kind: 'when', conditions: [{ kind: 'activity-completed', activityId: 'drone-build' }] },
  opens: { kind: 'play', minigameId: 'anelli-in-volo' },
};

export default theLitRing;
