// Lo specchio: un clic o un tocco su una casella mette la calamita (e al secondo cambia colore o la toglie).
// Da tastiera: frecce per scegliere, Spazio o Invio.

import './view.css';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import {
  createGame,
  isCovered,
  isGiven,
  isOver,
  isWon,
  isWrong,
  left,
  nextCell,
  peek,
  press,
  score,
  step,
  timeLeft,
} from './logic';
import { createBoard } from './scene';

const ARROWS: Readonly<Record<string, readonly [column: number, row: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Dopo tanto senza toccare, con il conto pieno, le calamite sbagliate tremano (secondi). */
const DOUBT = 1.5;

const create: ShellFactory = (context) => {
  const { host, canvas } = context;
  const game = createGame(context.level, context.seed, context.calm);
  const { cols, rows, kind, memory } = game.level;
  const t = (name: string, values?: Record<string, string | number>) =>
    context.t(`mg.specchio.${name}`, values);
  const view = createBoard(context, game);
  const listeners = new AbortController();
  const { signal } = listeners;

  const root = make('div', 'sp');
  const all = Array.from({ length: cols * rows }, (_, i) => i);
  const drawn = all.filter((i) => isGiven(game.level, i));
  const open = all.filter((i) => !isGiven(game.level, i));
  const cells = new Map(open.map((i) => [i, key('', `c-${i}`, () => turn(i), 'sp-cell')]));
  const covered = key(t('peek'), 'sp-peek', () => look(), 'sp-peek');
  const counter = make('p', 'sp-count');
  // Per chi non vede la lavagna: il disegno già fatto, a parole.
  const drawing = make('p', 'sp-drawing');
  const words = t('drawing', {
    list: drawn
      .filter((i) => game.cells[i])
      .map((i) =>
        t('drawing-item', {
          row: Math.floor(i / cols) + 1,
          column: (i % cols) + 1,
          what: t(`color.${game.cells[i]}`),
        }),
      )
      .join('; '),
  });
  root.append(drawing, covered, ...cells.values(), counter);
  host.append(root);

  let idle = 0;
  let doubting = false;
  let over = false;
  let hidden: boolean | null = null;
  let seconds: number | null = null;

  function label(i: number): void {
    cells.get(i)!.setAttribute(
      'aria-label',
      t('cell', {
        row: Math.floor(i / cols) + 1,
        column: (i % cols) + 1,
        what: t(`color.${game.cells[i]}`),
      }),
    );
  }

  /** Il conto, e ciò che serve a una prova: la prossima casella da toccare. */
  function tally(): void {
    const missing = left(game);
    seconds = timeLeft(game);
    const line = t(missing < 0 ? 'extra' : 'left', { n: Math.abs(missing) });
    counter.textContent = seconds === null ? line : `${line}\n${t('time', { n: seconds })}`;
    const next = nextCell(game);
    root.dataset.next = next < 0 ? '' : `c-${next}`;
  }

  /** Il telo, quando c'è: giù o su. */
  function curtain(snap: boolean): void {
    const now = isCovered(game);
    if (now === hidden) return;
    hidden = now;
    view.cover(now, snap);
    if (!now && document.activeElement === covered) host.focus();
    covered.hidden = !now;
    drawing.textContent = now ? t('covered') : words;
  }

  /** Col mezzo giro non c'è nessuno specchio: la frase di sempre direbbe il falso. */
  const usual = kind === 'turn' ? t('turn-now') : '';
  if (usual) context.hint(usual);

  function settle(): void {
    if (!doubting) return;
    doubting = false;
    for (const i of open) view.tremble(i, false);
    context.hint(usual);
  }

  function turn(i: number): void {
    if (over || !press(game, i)) return;
    idle = 0;
    settle();
    view.set(i, true);
    label(i);
    curtain(false);
    context.sound('ui-select');
    context.tone(game.cells[i] ? 380 + game.cells[i]! * 140 : 240, 0.05);
    tally();
  }

  function look(): void {
    if (over || !peek(game)) return;
    idle = 0;
    context.sound('ui-select');
    // Il tasto sparisce col telo: il fuoco torna al gioco.
    curtain(false);
  }

  function finish(): void {
    over = true;
    settle();
    // A partita finita il disegno si vede tutto.
    view.cover(false, false);
    covered.hidden = true;
    tally();
    const won = isWon(game);
    let line: string;
    if (won) {
      view.celebrate();
      line = t('won', { n: score(game) });
      // Un livello sì e uno no, una cosa vera in una riga.
      if (context.level % 2 === 0) line += ` ${t(`fact.${context.level / 2}`)}`;
    } else {
      const wrong = open.filter((i) => game.cells[i] !== game.target[i]);
      for (const i of wrong) view.tremble(i, true);
      line = t('lost', { n: wrong.length });
    }
    context.finish({ won, score: score(game), line });
  }

  /** La casella in una riga e colonna della metà da riempire. */
  const first = open[0]!;
  const column0 = first % cols;
  const row0 = Math.floor(first / cols);
  const wide = cols - column0;
  const high = rows - row0;

  host.addEventListener(
    'keydown',
    (event) => {
      const arrow = ARROWS[event.code];
      if (!arrow) return;
      event.preventDefault();
      const from = open.find((i) => cells.get(i) === event.target);
      if (from === undefined) {
        cells.get(first)!.focus();
        return;
      }
      const column = (from % cols) - column0 + arrow[0];
      const row = Math.floor(from / cols) - row0 + arrow[1];
      // A sinistra della prima colonna c'è il telo.
      if (column < 0 && kind !== 'down' && !covered.hidden) return covered.focus();
      cells.get(((row + high) % high) * cols + row0 * cols + ((column + wide) % wide) + column0)!.focus();
    },
    { signal },
  );

  // L'inquadratura: nel riquadro del gioco, sotto la barra del livello.
  let stale = true;
  let aspect = 0;
  const watch = new ResizeObserver(() => (stale = true));
  watch.observe(host);
  watch.observe(canvas);
  watch.observe(counter);
  const bar = () => document.querySelector('.mg-bar')?.getBoundingClientRect();

  function place(node: HTMLElement, x: number, y: number, w: number, h: number): void {
    const box = host.getBoundingClientRect();
    node.style.left = `${x - box.left - w / 2}px`;
    node.style.top = `${y - box.top - h / 2}px`;
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
  }

  function reframe(): void {
    if (!stale && view.camera.aspect === aspect) return;
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    stale = false;
    const below = bar();
    if (below?.height) watch.observe(document.querySelector('.mg-bar')!);
    const top = Math.max(box.top, (below?.height ? below.bottom : box.top) + 4);
    // Il conto sta sotto la lavagna; nelle finestre basse, di fianco.
    const low = window.matchMedia('(max-height: 560px)').matches;
    const side = low ? counter.offsetWidth + 4 : 0;
    const under = low ? 2 : counter.offsetHeight + 6;
    view.frame({
      left: box.left + side,
      top,
      width: box.width - side * 2,
      height: box.bottom - under - top,
    });
    aspect = view.camera.aspect;
    for (const [i, node] of cells) {
      const at = view.cellAt(i);
      place(node, at.x, at.y, at.wide, at.high);
    }
    if (memory) {
      const a = view.cellAt(drawn[0]!);
      const b = view.cellAt(drawn[drawn.length - 1]!);
      place(covered, (a.x + b.x) / 2, (a.y + b.y) / 2, b.x - a.x + a.wide, b.y - a.y + a.high);
    }
  }
  view.scene.onBeforeRender = reframe;

  open.forEach(label);
  tally();
  // Il telo parte giù (dietro la regola non si studia il disegno) e sale col primo fotogramma di gioco.
  covered.hidden = true;
  drawing.textContent = words;

  return {
    view: { scene: view.scene, camera: view.camera, contact: 0.05 },
    spot(gesture) {
      if (gesture === 'watch') return view.drawing();
      if (gesture !== 'click') return null;
      return cells.get(nextCell(game)) ?? null;
    },
    update(delta) {
      if (!over) {
        const dt = Math.min(delta, 0.1);
        step(game, dt);
        curtain(false);
        if (timeLeft(game) !== seconds) tally();
        if (!doubting && (idle += dt) >= DOUBT && left(game) <= 0 && !isWon(game)) {
          const wrong = open.filter((i) => isWrong(game, i));
          if (wrong.length) {
            doubting = true;
            for (const i of wrong) view.tremble(i, true);
            context.hint(t('wrong'));
          }
        }
        if (isOver(game)) finish();
      }
      view.update(delta);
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
