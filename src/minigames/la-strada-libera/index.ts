// La strada libera: un clic o un tocco sullo scambio lo gira. Da tastiera: frecce per scegliere, Spazio per
// girare; «Più lento», Invio dà il via alle capsule ferme.

import './view.css';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import {
  COLUMNS,
  createGame,
  flip,
  go,
  isOver,
  isWon,
  nextFlip,
  step,
  waiting,
  worst,
  type Capsule,
  type Outcome,
} from './logic';
import { createTubes } from './scene';

const ARROWS: Readonly<Record<string, readonly [column: number, row: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Quanto dura il soffio di una capsula che torna indietro, in secondi. */
const PUFF = 0.3;

const create: ShellFactory = (context) => {
  const { host, canvas, reducedMotion } = context;
  const game = createGame(context.level, context.seed, context.calm);
  const { rows } = game.rules;
  const t = (name: string, values?: Record<string, string | number>) =>
    context.t(`mg.strada.${name}`, values);
  const view = createTubes(context, game);
  const listeners = new AbortController();
  const { signal } = listeners;

  const root = make('div', 'sl');
  const switches = Array.from({ length: COLUMNS }, (_, column) =>
    Array.from({ length: rows }, (_, row) => {
      const node = key('', `sw-${column}-${row}`, () => turn(column, row), 'sl-switch');
      // Il tubo rotto non si gira: resta fuori anche dalla tastiera.
      node.disabled = game.broken[column]![row]!;
      return node;
    }),
  );
  const count = make('p', 'sl-count mg-aside');
  const via = key(t('go'), 'sl-go', () => release(), 'cg-btn sl-go');
  via.hidden = !game.calm;
  root.append(...switches.flat(), count, via);
  host.append(root);

  let hiss = 0;
  let over = false;

  function label(column: number, row: number): void {
    switches[column]![row]!.setAttribute(
      'aria-label',
      t(game.switches[column]![row] ? 'switch-over' : 'switch-straight', {
        column: column + 1,
        row: row + 1,
      }),
    );
  }

  /** I conti, e ciò che serve a chi aspetta (o a una prova): quale capsula e quale scambio. */
  function tally(): void {
    count.textContent = t(context.level ? 'count' : 'count-free', {
      ok: game.delivered,
      lost: game.lost,
      max: game.rules.allowed,
      left: game.rules.capsules - game.sent,
    });
    const held = game.capsules.find((capsule) => capsule.held);
    const flipNext = held ? nextFlip(game, held) : null;
    root.dataset.held = held ? String(held.id) : '';
    root.dataset.next = flipNext ? `sw-${flipNext.column}-${flipNext.row}` : '';
    via.disabled = !held;
  }

  function turn(column: number, row: number): void {
    if (over || !flip(game, column, row)) return;
    view.route(reducedMotion);
    label(column, row);
    context.sound('ui-select');
    context.tone(420, 0.04);
    tally();
  }

  function release(): void {
    if (over || !waiting(game)) return;
    // «Via» si spegne: il fuoco torna al gioco, così i tasti continuano a valere.
    if (document.activeElement === via) host.focus();
    go(game);
    context.hint('');
    tally();
  }

  function tell(outcome: Outcome, capsule: Capsule): void {
    view.outcome(outcome, capsule);
    const goal = t(`goal.${capsule.goal}`);
    if (outcome === 'held') {
      context.hint(t('held', { goal, column: capsule.column + 1, row: capsule.row + 1 }));
    } else if (outcome === 'delivered') {
      context.sound('part-place');
      context.tone(620 + Math.min(game.streak, 12) * 30, 0.08);
    } else {
      context.sound('try-again');
      context.tone(150, 0.16);
      context.noise(0.7);
      hiss = PUFF;
      context.hint(t(outcome === 'broken' ? 'lost-broken' : 'lost', { goal }));
    }
  }

  function finish(): void {
    over = true;
    tally();
    via.hidden = true;
    const won = isWon(game);
    let line: string;
    if (won) {
      const n = game.delivered;
      line = t(n > 1 ? 'won' : n ? 'won-one' : 'won-none', { n });
      // Un livello sì e uno no, una cosa vera in una riga.
      if (context.level % 2 === 0) line += ` ${t(`fact.${context.level / 2}`)}`;
    } else {
      const at = worst(game);
      const where = at.row === 0 ? 'top' : at.row === rows - 1 ? 'bottom' : `row${at.row + 1}`;
      line =
        at.lost > 1
          ? t('why', { n: at.lost, row: t(`where.${where}`), column: t(`column.${at.column + 1}`) })
          : t('why-any', { n: game.lost });
    }
    context.finish({ won, score: game.best, line });
  }

  host.addEventListener(
    'keydown',
    (event) => {
      const arrow = ARROWS[event.code];
      const from = switches.findIndex((column) => column.includes(event.target as HTMLButtonElement));
      if (arrow) {
        event.preventDefault();
        // Senza uno scambio scelto si parte da quello in alto a sinistra.
        let column = from < 0 ? 0 : from;
        let row = from < 0 ? 0 : switches[from]!.indexOf(event.target as HTMLButtonElement);
        if (from >= 0)
          do {
            column = (column + arrow[0] + COLUMNS) % COLUMNS;
            row = (row + arrow[1] + rows) % rows;
          } while (switches[column]![row]!.disabled);
        switches[column]![row]!.focus();
      } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        // Invio dà il via, anche con uno scambio scelto: quello si gira con lo Spazio.
        if (!game.calm || !waiting(game)) return;
        event.preventDefault();
        if (!event.repeat) release();
      }
    },
    { signal },
  );

  // L'inquadratura: nel riquadro del gioco, sotto la barra del livello e sopra i conti.
  let stale = true;
  let aspect = 0;
  const watch = new ResizeObserver(() => (stale = true));
  watch.observe(host);
  watch.observe(canvas);
  const bar = () => document.querySelector('.mg-bar')?.getBoundingClientRect();

  function reframe(): void {
    if (!stale && view.camera.aspect === aspect) return;
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    stale = false;
    const below = bar();
    if (below?.height) watch.observe(document.querySelector('.mg-bar')!);
    const top = Math.max(box.top, (below?.height ? below.bottom : box.top) + 4);
    // Sotto il quadro resta la riga dei conti.
    const region = {
      left: box.left,
      top,
      width: box.width,
      height: box.bottom - count.offsetHeight - 4 - top,
    };
    view.frame(region);
    aspect = view.camera.aspect;
    switches.forEach((column, c) =>
      column.forEach((node, r) => {
        const at = view.switchAt(c, r);
        const wide = Math.max(46, Math.min(at.column * 0.7, 110));
        const high = Math.max(44, at.row - 2);
        node.style.cssText = `left:${at.x - box.left - wide / 2}px;top:${at.y - box.top - high / 2}px;width:${wide}px;height:${high}px`;
      }),
    );
  }
  view.scene.onBeforeRender = reframe;

  switches.forEach((column, c) => column.forEach((_, r) => label(c, r)));
  tally();
  view.update(0);

  let sent = 0;
  let lost = 0;
  let delivered = 0;
  return {
    view: { scene: view.scene, camera: view.camera, contact: 0.05 },
    spot(gesture) {
      const held = game.capsules.find((capsule) => capsule.held);
      const capsule = held ?? game.capsules[0];
      if (gesture === 'watch') return capsule ? view.capsuleAt(capsule) : null;
      if (gesture !== 'click' || !capsule) return null;
      const at = nextFlip(game, capsule);
      return at ? switches[at.column]![at.row]! : held ? via : null;
    },
    update(delta) {
      if (hiss > 0 && (hiss -= delta) <= 0) context.noise(0);
      if (!over) {
        const frozen = game.calm && waiting(game);
        step(game, Math.min(delta, 0.1), tell);
        if (
          game.sent !== sent ||
          game.lost !== lost ||
          game.delivered !== delivered ||
          (!frozen && waiting(game))
        ) {
          ({ sent, lost, delivered } = game);
          tally();
        }
        if (isOver(game)) finish();
      }
      view.update(delta);
    },
    after(delta) {
      if (hiss > 0 && (hiss -= delta) <= 0) context.noise(0);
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
