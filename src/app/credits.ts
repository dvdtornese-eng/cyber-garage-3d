import type { AssetCredit, GameContext } from '../contracts';
import { button, el, openDialog } from './dom';

/** Autori e licenze di modelli e suoni, letti dai contenuti: un file nuovo compare qui da solo. */
export function openCredits(game: GameContext): void {
  const lines = new Set<string>();
  const add = ({ author, license, source }: AssetCredit) => {
    if (license !== 'original') lines.add([author, license, source].filter(Boolean).join(' · '));
  };
  for (const { credit } of [...game.content.models.values(), ...game.content.sounds.values()]) add(credit);
  const dialog = openDialog('sheet', game.text('menu.credits'));
  dialog.append(
    el('h2', {}, game.text('menu.credits')),
    el('p', {}, game.text('credits.engine')),
    el('p', {}, game.text('credits.icons')),
    el('p', {}, game.text('credits.surfaces')),
    ...(lines.size ? [...lines].map((line) => el('p', {}, line)) : [el('p', {}, game.text('credits.empty'))]),
    el(
      'div',
      { class: 'row' },
      button(game.text('common.close'), () => dialog.close(), 'button primary'),
    ),
  );
  dialog.showModal();
}
