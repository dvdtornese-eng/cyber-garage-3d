import type { DiscoveryDefinition } from '../../contracts';
import { BENCH_X, BENCH_Z } from '../rooms/garage-hangar';
import robotics, { CHARGERS } from '../rooms/garage-robotics';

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
  {
    id: 'la-moneta-incastrata',
    titleKey: 'discovery.coin.title',
    clueKey: 'discovery.coin.clue',
    storyKey: 'discovery.coin.story',
    trigger: { kind: 'found' },
    opens: { kind: 'play', minigameId: 'la-moneta' },
  },
  {
    id: 'il-robottino-carico',
    titleKey: 'discovery.charger.title',
    clueKey: 'discovery.charger.clue',
    storyKey: 'discovery.charger.story',
    // Fermi davanti alla piazzola finché la batteria è piena.
    trigger: {
      kind: 'stay',
      areaId: 'garage',
      position: [robotics.center[0] + CHARGERS.x[1], 0, robotics.center[1] + CHARGERS.z - 0.95],
      radius: 0.7,
      seconds: 5,
    },
  },
  {
    id: 'le-luci-dei-server',
    titleKey: 'discovery.lights.title',
    clueKey: 'discovery.lights.clue',
    storyKey: 'discovery.lights.story',
    trigger: { kind: 'found' },
  },
  {
    id: 'le-cuffie-dello-studio',
    titleKey: 'discovery.headphones.title',
    clueKey: 'discovery.headphones.clue',
    storyKey: 'discovery.headphones.story',
    trigger: { kind: 'found' },
  },
  {
    id: 'il-pulsante-rosso',
    titleKey: 'discovery.stop.title',
    clueKey: 'discovery.stop.clue',
    storyKey: 'discovery.stop.story',
    trigger: { kind: 'found' },
  },
] satisfies DiscoveryDefinition[];
