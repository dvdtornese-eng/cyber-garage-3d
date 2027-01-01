import type { DiscoveryDefinition } from '../../contracts';
import { BENCH_X, BENCH_Z } from '../rooms/garage-hangar';

export default [
  {
    id: 'l-oscilloscopio-saluta',
    titleKey: 'discovery.scope.title',
    clueKey: 'discovery.scope.clue',
    storyKey: 'discovery.scope.story',
    trigger: { kind: 'found' },
  },
  {
    id: 'la-firma-nascosta',
    titleKey: 'discovery.signature.title',
    clueKey: 'discovery.signature.clue',
    storyKey: 'discovery.signature.story',
    // Accovacciati davanti al banco della Stampa 3D, in Officina.
    trigger: {
      kind: 'stay',
      areaId: 'garage',
      position: [BENCH_X.printing, 0, BENCH_Z + 0.9],
      radius: 0.7,
      posture: 'crouch',
      seconds: 1.5,
    },
  },
  {
    id: 'la-pallina-sparita',
    titleKey: 'discovery.ball.title',
    clueKey: 'discovery.ball.clue',
    storyKey: 'discovery.ball.story',
    trigger: { kind: 'found' },
    opens: { kind: 'play', minigameId: 'table-football' },
  },
  {
    id: 'la-palla-di-carta',
    titleKey: 'discovery.paper.title',
    clueKey: 'discovery.paper.clue',
    storyKey: 'discovery.paper.story',
    trigger: { kind: 'found' },
    opens: { kind: 'play', minigameId: 'canestro-di-carta' },
  },
] satisfies DiscoveryDefinition[];
