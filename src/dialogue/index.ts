// La finestra di conversazione, in stile chat, dentro il pannello aperto dal motore.

import type { ExperienceFactory, GameContext, InteractionTarget } from '../contracts';
import { startConversation, type Line } from './runtime';
import './dialogue.css';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

let windows = 0;
const FACES = new Map([
  ['BYTE', 'byte'],
  ['PIXEL', 'pixel'],
]);

function applySettings(game: GameContext, root: HTMLElement): void {
  const settings = game.save.state.settings;
  root.style.setProperty('--cg-scale', String(settings.uiScale));
  root.classList.toggle('cg-contrast', settings.highContrast);
  root.classList.toggle('cg-still', game.reducedMotion);
}

const openDialogue: ExperienceFactory = async ({ game, targetId, panel }) => {
  const npc = game.content.npcs.get(targetId);
  const dialogue = npc?.dialogueId ? game.content.dialogues.get(npc.dialogueId) : undefined;
  if (!npc || !dialogue) throw new Error(`Nessun dialogo per il personaggio «${targetId}»`);
  const t = game.text.bind(game);
  const id = `cg-dialogue-${++windows}`;

  const root = el('div', 'cg-dialogue cg-frame');
  const log = el('div', 'cg-log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');
  log.setAttribute('aria-label', t('ui.dialogue.log'));
  log.tabIndex = 0;
  const answers = el('div', 'cg-choices');
  answers.setAttribute('role', 'group');
  answers.setAttribute('aria-label', t('ui.dialogue.choices'));
  const tip = el('p', 'cg-tip', t('ui.dialogue.tip'));
  root.append(log, answers, tip);
  applySettings(game, root);
  panel.setTitle(t(npc.nameKey));
  panel.body.append(root);

  let lines = 0;
  const say = (mine: boolean, text: string, name: string, role?: string) => {
    const entry = el('div', mine ? 'cg-line cg-mine' : 'cg-line');
    const who = el('p', 'cg-who');
    who.append(el('strong', '', name));
    if (role) who.append(el('span', '', role));
    const words = el('p', 'cg-say', text);
    words.id = `${id}-${++lines}`;
    entry.append(who, words);
    // BYTE e PIXEL hanno il loro volto accanto alle battute.
    const face = mine ? undefined : FACES.get(name);
    if (face) {
      const mascot = el('span', 'cg-mascot');
      mascot.dataset.who = face;
      mascot.setAttribute('aria-hidden', 'true');
      entry.classList.add('cg-faced');
      entry.prepend(mascot);
    }
    log.append(entry);
    return words;
  };

  /** Il minigioco proposto, da aprire alla fine. */
  let next: InteractionTarget | undefined;
  const conversation = startConversation({
    npcId: targetId,
    dialogue,
    save: game.save,
    events: game.events,
    content: game.content,
    perform(effect) {
      if (effect.kind === 'offer') game.offer(effect.favourId);
      else if (effect.kind === 'discover') game.discover(effect.discoveryId);
      else next = { kind: 'play', minigameId: effect.minigameId };
    },
  });

  const button = (label: string, key: number | null, onClick: () => void) => {
    const node = el('button', 'cg-btn cg-light');
    node.type = 'button';
    if (key !== null) {
      const badge = el('span', 'cg-number', String(key));
      node.append(badge);
      node.setAttribute('aria-keyshortcuts', String(key));
    }
    node.append(el('span', '', label));
    node.addEventListener('click', onClick);
    // Tenere premuto Invio non deve scorrere tutto il dialogo.
    node.addEventListener('keydown', (event) => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    return node;
  };

  const render = (line: Line | null) => {
    if (!line) return panel.close(next);
    const speaker = line.node.speaker;
    const person = speaker === 'player' ? undefined : game.content.npcs.get(speaker);
    const words = say(
      speaker === 'player',
      t(line.node.textKey),
      speaker === 'player' ? t('ui.dialogue.you') : t(person?.nameKey ?? npc.nameKey),
      person?.roleKey ? t(person.roleKey) : undefined,
    );
    if (line.step === 'choices')
      answers.replaceChildren(
        ...line.choices.map((choice, index) =>
          button(t(choice.textKey), index < 9 ? index + 1 : null, () => pick(index)),
        ),
      );
    else
      answers.replaceChildren(
        button(t(line.step === 'next' ? 'ui.dialogue.next' : 'ui.dialogue.end'), null, () =>
          render(conversation.advance()),
        ),
      );
    tip.hidden = line.step !== 'choices';
    // La prima battuta si legge insieme alla prima risposta; le altre le annuncia il registro.
    const first = answers.querySelector('button');
    if (lines === 1) first?.setAttribute('aria-describedby', words.id);
    first?.focus({ preventScroll: true });
    answers.scrollTop = 0;
    // Una battuta lunga si legge dall'inizio.
    const entry = words.parentElement!;
    log.scrollTop = Math.min(log.scrollHeight, entry.offsetTop - 8);
  };

  function pick(index: number): void {
    const choice = conversation.line?.choices[index];
    if (!choice) return;
    // La risposta si vede nella chat; chiudendo non serve.
    if (choice.next !== null) say(true, t(choice.textKey), t('ui.dialogue.you'));
    render(conversation.choose(index));
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || game.mode === 'menu') return;
    const index = Number(event.key) - 1;
    if (!Number.isInteger(index) || index < 0 || !conversation.line?.choices[index]) return;
    event.preventDefault();
    pick(index);
  };
  window.addEventListener('keydown', onKey);
  const stopSettings = game.events.on('settings:changed', () => applySettings(game, root));

  render(conversation.line);

  return {
    dispose() {
      window.removeEventListener('keydown', onKey);
      stopSettings();
      conversation.end();
      root.remove();
    },
  };
};

export default openDialogue;
