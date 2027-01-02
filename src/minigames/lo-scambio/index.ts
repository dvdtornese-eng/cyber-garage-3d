// Lo scambio: si mettono le leve guardando la fila dei pacchi, poi «Avvia» e si guarda. Un clic o un tocco
// sullo scambio lo cambia. Da tastiera: frecce per scegliere, Spazio per cambiare, Invio per avviare.

import './view.css';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { END, along, createGame, launch, outOfTries, solutions, solves, toggle, type Route } from './logic';
import { GAP, HEAD, createLine } from './scene';

/** Quanta strada fa il nastro in un secondo; «Più lento» lo rallenta. */
const SPEED = 1.5;
const SLOW = 0.8;
/** Dopo l'ultimo arrivo si guarda il risultato, prima di riavere i pacchi. */
const PAUSE = 1.4;
/** Quanto oltre il centro di uno scambio il pacco lo fa scattare. */
const PAST = 0.17;

const create: ShellFactory = (context) => {
  const { host, canvas } = context;
  const game = createGame(context.level, context.seed, context.calm);
  const { puzzle } = game;
  const { rules, queue, fixed } = puzzle;
  const answer = solutions(puzzle)[0]!;
  const t = (name: string, values?: Record<string, string | number>) =>
    context.t(`mg.scambio.${name}`, values);
  const view = createLine(context, puzzle);
  const listeners = new AbortController();
  const { signal } = listeners;

  const root = make('div', 'sc');
  const switches = rules.switches.map((_, i) => {
    const node = key('', `sw-${i}`, () => turn(i), 'sc-switch');
    if (i === fixed) node.classList.add('sc-fixed');
    return node;
  });

  const strip = make('div', 'sc-strip');
  const list = make('ol', 'sc-queue');
  list.setAttribute('aria-label', t('queue'));
  const chips = queue.map((goal, i) => {
    const chip = make('li', 'sc-chip');
    const shape = make('i', `sc-shape sc-shape-${goal}`);
    shape.setAttribute('aria-hidden', 'true');
    const words = make('span', 'sc-words', t(`goal.${goal}`));
    chip.append(make('b', '', String(i + 1)), shape, words);
    list.append(chip);
    return chip;
  });
  const note = make('p', 'sc-note');
  const via = key(t('start'), 'sc-go', () => start(), 'cg-btn cg-btn-primary sc-go');
  strip.append(make('span', 'sc-title', t('queue-short')), list, note, via);
  root.append(...switches, strip);
  host.append(root);

  /** Il lato che si vede a ogni scambio: mentre il nastro va, scatta al passaggio. */
  const shown = [...game.positions];
  let routes: Route[] | null = null;
  let travel = 0;
  let rest = 0;
  let over = false;
  /** Per ogni pacco: quanti scambi ha passato, se è arrivato, e il suo posto nella cassa. */
  const passed = queue.map(() => 0);
  const landed = queue.map(() => false);
  const slots = queue.map(() => 0);
  const from = queue.map((_, i) => rules.switches[0]!.x - HEAD - i * GAP);

  function name(i: number): void {
    const way = t(`way.${shown[i]!}`);
    switches[i]!.setAttribute('aria-label', t(i === fixed ? 'switch-fixed' : 'switch', { n: i + 1, way }));
    switches[i]!.setAttribute('aria-pressed', String(shown[i] === 1));
  }

  /** I conti, e ciò che serve alla prova guidata (e a quelle automatiche): quale scambio cambiare. */
  function tally(): void {
    const left = game.limit ? t('tries', { n: game.limit - game.tries }) : '';
    note.textContent = [left, fixed >= 0 ? t('fixed-note') : ''].filter(Boolean).join(' · ');
    const wrong = solves(puzzle, game.positions) ? -1 : answer.findIndex((w, i) => w !== game.positions[i]);
    root.dataset.next = wrong < 0 ? '' : `sw-${wrong}`;
    root.dataset.state = over ? 'over' : routes ? 'running' : 'ready';
    const busy = over || !!routes;
    via.disabled = busy;
    for (const node of switches) node.setAttribute('aria-disabled', String(busy));
  }

  function turn(i: number): void {
    if (over || routes) return;
    toggle(game, i);
    shown[i] = game.positions[i]!;
    view.lever(i, shown[i]!);
    name(i);
    // I segni dell'ultimo avvio valgono finché non si cambia qualcosa.
    clearMarks();
    context.sound('ui-select');
    context.tone(380 + shown[i]! * 90, 0.05);
    tally();
  }

  function clearMarks(): void {
    for (const chip of chips) chip.classList.remove('sc-ok', 'sc-no');
    rules.crates.forEach((_, goal) => view.lamp(goal, null));
  }

  function place(): void {
    for (let i = 0; i < queue.length; i++) {
      const x = from[i]! + travel;
      const route = routes?.[i];
      const z = route ? along(rules, route, x) : rules.switches[0]!.z;
      view.parcel(i, x, z, slots[i]!);
    }
  }

  function start(): void {
    if (over || routes) return;
    // «Avvia» si spegne: il fuoco torna al gioco, così i tasti continuano a valere.
    if (document.activeElement === via) host.focus();
    clearMarks();
    routes = launch(game);
    rest = 0;
    passed.fill(0);
    landed.fill(false);
    routes.forEach((route, i) => {
      slots[i] = routes!.slice(0, i).filter((other) => other.crate === route.crate).length;
    });
    context.hint(t('running'));
    context.sound('ui-select');
    tally();
  }

  function advance(delta: number): void {
    travel += delta * (context.calm ? SLOW : SPEED);
    let arrived = 0;
    for (let i = 0; i < queue.length; i++) {
      const route = routes![i]!;
      const x = from[i]! + travel;
      const at = route.at[passed[i]!];
      if (at !== undefined && x >= rules.switches[at]!.x + PAST) {
        if (at !== fixed) {
          shown[at] = 1 - route.ways[passed[i]!]!;
          view.lever(at, shown[at]!);
          name(at);
          context.tone(250 + shown[at]! * 60, 0.04);
        }
        passed[i]!++;
      }
      if (x < END + 0.3) continue;
      arrived++;
      if (landed[i]) continue;
      landed[i] = true;
      const right = route.crate === queue[i];
      view.lamp(route.crate, right);
      chips[i]!.classList.add(right ? 'sc-ok' : 'sc-no');
      chips[i]!.setAttribute('aria-label', `${i + 1}, ${t(`goal.${queue[i]!}`)}: ${t(right ? 'ok' : 'no')}`);
      if (right) context.tone(560 + i * 45, 0.08);
      else {
        context.sound('try-again');
        context.tone(150, 0.16);
      }
    }
    place();
    if (arrived === queue.length && (rest += delta) >= PAUSE) settle();
  }

  function settle(): void {
    const wrong = routes!.findIndex((route, i) => route.crate !== queue[i]);
    if (wrong < 0 || outOfTries(game)) {
      over = true;
      tally();
      const won = wrong < 0;
      let line: string;
      if (!won) line = t('lost', { n: wrong + 1, goal: t(`goal.${queue[wrong]!}`) });
      else {
        line = game.tries === 1 ? t('won-first') : t('won', { n: game.tries });
        // Un livello sì e uno no, una cosa vera in una riga.
        if (context.level % 2 === 0) line += ` ${t(`fact.${context.level / 2}`)}`;
      }
      context.finish({ won, score: game.tries, line });
      return;
    }
    // Si riparte dalle proprie posizioni: i pacchi tornano in fila.
    routes = null;
    travel = 0;
    game.positions.forEach((way, i) => {
      shown[i] = way;
      view.lever(i, way);
      name(i);
    });
    place();
    context.hint(t('wrong', { n: wrong + 1 }));
    tally();
  }

  host.addEventListener(
    'keydown',
    (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.code];
      if (step) {
        event.preventDefault();
        const at = switches.indexOf(event.target as HTMLButtonElement);
        const next = at < 0 ? 0 : (at + step + switches.length) % switches.length;
        switches[next]!.focus();
      } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        // Invio avvia, anche con uno scambio scelto: quello si cambia con lo Spazio.
        event.preventDefault();
        if (!event.repeat) start();
      }
    },
    { signal },
  );

  // L'inquadratura: nel riquadro del gioco, sotto la barra del livello e sopra la fila.
  let stale = true;
  let aspect = 0;
  const watch = new ResizeObserver(() => (stale = true));
  watch.observe(host);
  watch.observe(canvas);
  watch.observe(strip);

  function reframe(): void {
    if (!stale && view.camera.aspect === aspect) return;
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    stale = false;
    const bar = document.querySelector('.mg-bar')?.getBoundingClientRect();
    const top = Math.max(box.top, (bar?.height ? bar.bottom : box.top) + 2);
    view.frame({
      left: box.left,
      top,
      width: box.width,
      height: box.bottom - strip.offsetHeight - 4 - top,
    });
    aspect = view.camera.aspect;
    switches.forEach((node, i) => {
      const at = view.switchAt(i);
      const size = Math.max(44, Math.min(at.unit * 0.8, 120));
      node.style.cssText = `left:${at.x - box.left - size / 2}px;top:${at.y - box.top - size / 2}px;width:${size}px;height:${size}px`;
    });
  }
  view.scene.onBeforeRender = reframe;

  switches.forEach((_, i) => {
    view.lever(i, shown[i]!, true);
    name(i);
  });
  chips.forEach((chip, i) => chip.setAttribute('aria-label', `${i + 1}, ${t(`goal.${queue[i]!}`)}`));
  tally();
  place();
  view.update(0, 0);

  return {
    view: { scene: view.scene, camera: view.camera, contact: 0.05 },
    spot(gesture) {
      if (routes || over) return null;
      if (gesture === 'watch') return view.parcelAt(0);
      if (gesture !== 'click') return null;
      const next = root.dataset.next;
      return next ? switches[Number(next.slice(3))]! : via;
    },
    update(delta) {
      const step = Math.min(delta, 0.1);
      if (routes && !over) advance(step);
      view.update(step, travel);
    },
    after(delta) {
      view.update(delta, travel);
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
