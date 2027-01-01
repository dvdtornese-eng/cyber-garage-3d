// L'esperienza «minigioco»: trova i giochi dalle cartelle e li monta nel guscio comune.

import type { ExperienceFactory } from '../contracts';
import { createShell } from './shell/shell';
import type { ShellFactory } from './shell/types';

const games = import.meta.glob<ShellFactory>('./*/index.ts', { eager: true, import: 'default' });

const minigames: ExperienceFactory = async ({ game, targetId, target, panel, models }) => {
  const definition = game.content.minigames.get(targetId);
  const create = games[`./${targetId}/index.ts`];
  if (!definition || !create) throw new Error(`Manca il minigioco «${targetId}»`);
  panel.setTitle(game.text(definition.titleKey));
  const shell = createShell(panel.body, {
    game,
    models,
    definition,
    create,
    level: target.kind === 'play' ? target.level : undefined,
    onExit: () => panel.close(),
    onWalk: () => panel.walk(),
  });
  // Il mondo dietro resta fermo solo se il gioco non ha una scena sua. La cornice va restituita intera:
  // una copia perderebbe la camera del gioco, che è una proprietà calcolata.
  return Object.defineProperty(shell, 'still', { get: () => !shell.view && !definition.walk });
};

export default minigames;
