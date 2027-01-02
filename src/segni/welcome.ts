// La scheda di accoglienza: dove si è, i comandi in una riga ciascuno e un solo obiettivo. Compare finché il
// salvataggio non dice `welcomed`. Non è una finestra: si può già camminare, e si chiude con Invio, Esc o un clic.

import type { AreaDefinition, GameContext, TextKey } from '../contracts';
import { goalOf } from './logic';

const LINES: readonly TextKey[] = ['welcome.move', 'welcome.sign', 'welcome.journal', 'welcome.map'];
/** Finestre davanti a cui la scheda si fa da parte: una alla volta. */
const OTHERS = 'dialog[open], [role="dialog"]:not([hidden])';

export function createWelcome(game: GameContext) {
  let card: HTMLElement | null = null;

  const add = <K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text = '', name = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = name;
    parent.append(node);
    return node;
  };

  const close = () => {
    if (!card) return;
    card.remove();
    card = null;
    game.save.update((draft) => {
      draft.welcomed = true;
    });
  };

  addEventListener(
    'keydown',
    (event) => {
      if (!card || card.hidden || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const enter = event.code === 'Enter' || event.code === 'NumpadEnter';
      if (!enter && event.code !== 'Escape') return;
      // Invio su un altro comando a fuoco deve premere quello.
      const target = event.target;
      if (
        enter &&
        target instanceof HTMLElement &&
        target.closest('button, a, input') &&
        !card.contains(target)
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    },
    { capture: true },
  );

  return {
    entered(definition: AreaDefinition): void {
      if (game.save.state.welcomed) {
        card?.remove();
        card = null;
        return;
      }
      card?.remove();
      // Dal telefono si parla di levetta e pulsanti, non di tasti.
      const said = (key: TextKey) =>
        game.text(document.documentElement.dataset.input === 'touch' ? `${key}.touch` : key);
      card = add(game.overlay, 'section', '', 'cg-welcome');
      card.hidden = true;
      card.setAttribute('aria-labelledby', 'cg-welcome-title');
      add(card, 'h2', game.text('welcome.title')).id = 'cg-welcome-title';
      add(card, 'p', game.text('welcome.where', { place: game.text(definition.nameKey) }));
      const list = add(card, 'ul');
      for (const key of LINES) add(list, 'li', said(key));
      const goal = goalOf(definition.id, game.save.state, game.content);
      const next = add(card, 'p', '', 'cg-welcome-goal');
      add(next, 'strong', game.text('welcome.goal'));
      add(next, 'span', game.text(goal.key, goal.title ? { title: game.text(goal.title) } : {}));
      const button = add(card, 'button', said('welcome.close'));
      button.type = 'button';
      card.addEventListener('click', close);
      // Il fuoco resta dov'era: si può già camminare, e nel riquadro del sito la tastiera resta al gioco.
      card.addEventListener('pointerdown', (event) => event.preventDefault());
    },
    /** Si vede solo camminando nel mondo, senza altro davanti. */
    update(overviewOpen: boolean): void {
      if (!card) return;
      const hidden =
        game.mode !== 'world' || game.walking || overviewOpen || document.querySelector(OTHERS) !== null;
      if (hidden !== card.hidden) card.hidden = hidden;
    },
  };
}
