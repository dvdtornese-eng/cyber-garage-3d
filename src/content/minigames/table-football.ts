import type { MinigameDefinition } from '../../minigames/types';

/** Sei avversari: la tabella della scheda, tarata con la prova delle cento partite. */
const footballTable: MinigameDefinition = {
  id: 'table-football',
  titleKey: 'mg.football.title',
  ruleKey: 'mg.football.rule',
  engineId: 'table-football',
  levels: [
    { name: 'mg.football.lina', reaction: 0.42, speed: 0.45, error: 0.06, style: 'distracted' },
    { name: 'mg.football.teo', reaction: 0.36, speed: 0.55, error: 0.05, style: 'eager' },
    { name: 'mg.football.nives', reaction: 0.32, speed: 0.6, error: 0.04, style: 'wall' },
    { name: 'mg.football.rocco', reaction: 0.28, speed: 0.7, error: 0.035, style: 'predictable' },
    { name: 'mg.football.ada', reaction: 0.24, speed: 0.75, error: 0.025, style: 'patient' },
    { name: 'mg.football.tullio', reaction: 0.2, speed: 0.85, error: 0.02, style: 'banks' },
  ],
};

export default footballTable;
