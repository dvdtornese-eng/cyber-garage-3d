// La finestra di conversazione, in stile chat, dentro il pannello aperto dal motore.

import type { DialogueChoice, ExperienceFactory, GameContext, InteractionTarget } from '../contracts';
import { dialogueKey } from './keys';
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
  // Sul telefono si tocca la risposta: la scritta cambia, la finestra è la stessa.
  const touch = window.matchMedia?.('(pointer: coarse)').matches === true;
  const tip = el('p', 'cg-tip', t(touch ? 'telefono.dialogue.keys' : 'ui.dialogue.keys'));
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

  /** La risposta col fuoco. */
  let current = 0;
  /** La risposta appena data, da tenere in vista con la replica. */
  let mine: HTMLElement | undefined;
  /** Il minigioco o l'attività proposta, da aprire alla fine. */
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
      else next = effect;
    },
  });

  /** Chi fa succedere qualcosa («Giochiamo», un favore, un'attività) si riconosce subito; «Ciao, a dopo» sta in fondo, più discreto. */
  const kindOf = (choice: DialogueChoice): 'main' | 'bye' | undefined => {
    if (choice.next === null) return 'bye';
    const target = dialogue.nodes.find((item) => item.id === choice.next);
    const acts = target?.effects?.some((effect) => ['play', 'activity', 'offer'].includes(effect.kind));
    return acts ? 'main' : undefined;
  };

  const button = (label: string, key: number | null, onClick: () => void, kind?: 'main' | 'bye') => {
    const node = el('button', 'cg-btn cg-light');
    node.type = 'button';
    if (kind) node.classList.add(`cg-choice-${kind}`);
    if (key !== null) {
      const badge = el('span', 'cg-number', String(key));
      node.append(badge);
      node.setAttribute('aria-keyshortcuts', String(key));
    }
    node.append(el('span', '', label));
    node.addEventListener('click', onClick);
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
          button(t(choice.textKey), index < 9 ? index + 1 : null, () => pick(index), kindOf(choice)),
        ),
      );
    else
      answers.replaceChildren(
        button(t(line.step === 'next' ? 'ui.dialogue.forward' : 'ui.dialogue.end'), null, () =>
          render(conversation.advance()),
        ),
      );
    tip.hidden = line.step !== 'choices';
    const buttons = [...answers.querySelectorAll('button')];
    buttons.forEach((node, index) => node.addEventListener('focus', () => (current = index)));
    current = 0;
    // La prima battuta si legge insieme alla prima risposta; le altre le annuncia il registro.
    if (lines === 1) buttons[0]?.setAttribute('aria-describedby', words.id);
    buttons[0]?.focus({ preventScroll: true });
    answers.scrollTop = 0;
    // Si vedono la propria risposta e la replica; se non ci stanno, la replica dall'inizio.
    const entry = words.parentElement!;
    const fits = mine && entry.offsetTop + entry.offsetHeight - mine.offsetTop <= log.clientHeight;
    log.scrollTop = (fits ? mine! : entry).offsetTop - 8;
    mine = undefined;
  };

  function pick(index: number): void {
    const choice = conversation.line?.choices[index];
    if (!choice) return;
    // La risposta si vede nella chat; chiudendo non serve.
    if (choice.next !== null) mine = say(true, t(choice.textKey), t('ui.dialogue.you')).parentElement!;
    render(conversation.choose(index));
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || game.mode === 'menu') return;
    const confirm = event.key === 'Enter' || event.key === ' ';
    const digit = /^[1-9]$/.test(event.key);
    // Tenere premuto un tasto non deve scorrere tutto il dialogo.
    if (event.repeat && (confirm || digit)) {
      event.preventDefault();
      return;
    }
    const target = event.target as Element;
    // Il registro scorre con i suoi tasti; «Chiudi» resta un bottone come gli altri.
    const elsewhere = log.contains(target) || (!answers.contains(target) && !!target.closest('button'));
    // Sulla risposta col fuoco Invio e Spazio fanno già il loro clic.
    if (!digit && (elsewhere || (confirm && answers.contains(target)))) return;
    const buttons = answers.querySelectorAll('button');
    if (digit && conversation.line?.step !== 'choices') return;
    const action = dialogueKey(current, buttons.length, event.key);
    if (!action) return;
    event.preventDefault();
    if (action.kind === 'move') buttons[action.index]?.focus();
    else buttons[action.index]?.click();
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
