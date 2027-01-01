import type { MinigameDefinition } from '../../contracts';

const theLightMaze: MinigameDefinition = {
  id: 'il-labirinto-di-luce',
  titleKey: 'mg-maze.title',
  ruleKey: 'mg-maze.rule',
  placeKey: 'mg-maze.place',
  recordKey: 'mg-maze.record',
  levels: 6,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'la-pista-al-neon' }],
};

export default theLightMaze;
