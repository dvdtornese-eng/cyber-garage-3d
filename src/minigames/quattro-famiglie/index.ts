// Quattro famiglie: un clic o un tocco sceglie un biglietto, al quarto il gruppo si controlla da sé.
// Da tastiera: frecce per spostarsi, Spazio o Invio per scegliere.

import './view.css';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { arrange, createGame, isLost, isOver, isTied, isWon, pick, reveal, SIZE, suggest } from './logic';
import { createBoard } from './scene';

const ARROWS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -SIZE,
  ArrowDown: SIZE,
};
/** Quanto si guarda l'ultimo filo, o l'ultimo sbaglio, prima di chiudere (secondi). */
const PAUSE = 0.9;

const create: ShellFactory = (context) => {
  const { host, canvas } = context;
  const game = createGame(context.level, context.seed, context.calm);
  const t = (name: string, values?: Record<string, string | number>) =>
    context.t(`mg.famiglie.${name}`, values);
  const words = game.cards.map((card) => t(`w.${game.families[card.family]}`).split(' ')[card.word]!);
  const link = (family: number) => t(`l.${game.families[family]}`);
  const view = createBoard(context, game, words);
  const listeners = new AbortController();
  const { signal } = listeners;

  const root = make('div', 'qf');
  const buttons = words.map((word, i) => {
    const node = key('', `card-${i}`, () => choose(i), 'qf-card');
    node.setAttribute('aria-label', word);
    return node;
  });
  const count = make('p', 'qf-count mg-aside');
  root.append(...buttons, count);
  host.append(root);

  /** Secondi prima di chiudere la partita; 0: non sta chiudendo. */
  let closing = 0;
  let over = false;
  let stale = true;

  function tally(): void {
    const parts = [t('count', { n: game.found.length, total: game.families.length })];
    if (game.allowed !== null) parts.push(t('mistakes', { n: game.mistakes, max: game.allowed }));
    count.textContent = parts.join(' · ');
    buttons.forEach((node, i) => {
      node.setAttribute('aria-pressed', String(game.selected.includes(i)));
      node.disabled = isTied(game, i);
    });
  }

  /** Le famiglie nuove salgono in alto, legate dal filo. */
  function tie(from: number): void {
    view.arrange();
    for (let row = from; row < game.found.length; row++) view.tie(row);
    stale = true;
  }

  function choose(card: number): void {
    if (over || closing) return;
    const group = [...game.selected, card];
    const focused = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const choice = pick(game, card);
    if (choice === 'none') return;
    if (choice === 'on' || choice === 'off') {
      context.sound('ui-select');
      context.tone(choice === 'on' ? 520 : 360, 0.05);
    } else if (choice === 'right') {
      context.sound('part-place');
      context.tone(520 + game.found.length * 110, 0.14);
      tie(game.found.length - 1);
      context.hint(t('tied', { link: link(game.found.at(-1)!) }));
    } else {
      context.sound('try-again');
      context.tone(150, 0.16);
      view.refuse(group);
      context.hint(t(choice));
    }
    tally();
    // Il biglietto col fuoco è salito fra i legati: il fuoco passa al primo libero.
    if (focused >= 0 && isTied(game, focused)) {
      const next = arrange(game)[game.found.length * SIZE];
      if (next === undefined) host.focus();
      else buttons[next]!.focus();
    }
    if (isOver(game)) closing = PAUSE;
  }

  function finish(): void {
    over = true;
    const total = game.families.length;
    const lost = isLost(game);
    let line: string;
    if (lost) {
      const n = game.found.length;
      reveal(game);
      tie(n);
      line = t('lost', { n, total, link: link(game.found[n]!) });
    } else line = t(game.mistakes ? 'won' : 'won-clean', { link: link(game.found.at(-1)!) });
    tally();
    context.finish({ won: isWon(game), score: game.tries, line });
  }

  host.addEventListener(
    'keydown',
    (event) => {
      const step = ARROWS[event.code];
      if (step === undefined) return;
      event.preventDefault();
      const free = arrange(game).slice(game.found.length * SIZE);
      if (over || !free.length) return;
      const at = free.indexOf(buttons.indexOf(event.target as HTMLButtonElement));
      buttons[free[at < 0 ? 0 : (at + step + free.length) % free.length]!]!.focus();
    },
    { signal },
  );

  // L'inquadratura: nel riquadro del gioco, sotto la barra del livello e sopra i conti.
  let aspect = 0;
  const watch = new ResizeObserver(() => (stale = true));
  watch.observe(host);
  watch.observe(canvas);

  function reframe(): void {
    if (!stale && view.camera.aspect === aspect) return;
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    stale = false;
    const bar = document.querySelector('.mg-bar');
    if (bar) watch.observe(bar);
    const below = bar?.getBoundingClientRect();
    const top = Math.max(box.top, (below?.height ? below.bottom : box.top) + 4);
    const region = {
      left: box.left,
      top,
      width: box.width,
      height: box.bottom - count.offsetHeight - 4 - top,
    };
    view.frame(region);
    aspect = view.camera.aspect;
    buttons.forEach((node, i) => {
      const at = view.cardBox(i);
      node.style.cssText = `left:${at.left - box.left}px;top:${at.top - box.top}px;width:${at.width}px;height:${at.height}px`;
    });
  }
  view.scene.onBeforeRender = reframe;

  tally();
  view.update(0);

  return {
    view: { scene: view.scene, camera: view.camera, contact: 0.05 },
    spot(gesture) {
      const next = gesture === 'click' ? suggest(game) : null;
      return next === null ? null : buttons[next]!;
    },
    update(delta) {
      view.update(delta);
      if (!over && closing && (closing -= delta) <= 0) finish();
    },
    after(delta) {
      view.update(delta);
    },
    dispose() {
      listeners.abort();
      watch.disconnect();
      root.remove();
      view.dispose();
    },
  };
};

export default create;
