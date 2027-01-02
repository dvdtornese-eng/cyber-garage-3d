// Una linea sola: il robot delle consegne deve fare tutte le strade una volta sola. Clic sul prossimo
// incrocio; da tastiera frecce, Invio e Backspace.

import { Vector3 } from 'three';
import './line.css';
import { key as button, make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import { keepInView, onScreen } from '../strato-su-strato/inview';
import { choices, go, nextMove, puzzle, restart, startLine, undo } from './logic';
import { createLineView, type Marks } from './view';

/** Secondi per guardare il giro finito prima del risultato. */
const REST = 1.4;
/** Quanto vicino al suo incrocio deve cadere il clic, in frazioni dell'altezza. */
const NEAR = 0.09;
/** Fin dove arriva il cerchio di un incrocio, in metri. */
const CORNERS = [
  [-0.9, 0],
  [0.9, 0],
  [0, -0.9],
  [0, 0.9],
] as const;

/** Giri finiti al primo colpo, in questa visita. */
let firstTries = 0;

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level, calm } = context;
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  const map = puzzle(level, context.seed);
  const state = startLine(map);
  const view = createLineView(
    map,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );
  const marks: Marks = { open: [], aim: -1, hints: [] };
  // Nessun cerchio finisce sotto la targhetta del livello o sotto i tasti.
  const corners = map.junctions.flatMap(([x, z]) =>
    CORNERS.map(([dx, dz]) => new Vector3(x + dx, 0.2, z + dz)),
  );
  const unkeep = keepInView(view.scene, view.camera, context.canvas, host, (camera) =>
    onScreen(camera, corners),
  );

  const count = make('p');
  const back = button(t('mg-line.undo'), 'line-undo', () => step(() => undo(map, state)));
  const again = button(t('mg-line.restart'), 'line-restart', () => step(() => restart(state)));
  const hud = make('div', 'ul-hud');
  hud.append(back, count, again);
  host.append(hud);

  let rest = 0;
  let finished = false;
  let over = false;
  let told: string | undefined = '';

  /** Dopo ogni mossa: che cosa si può fare e che cosa si vede. */
  function refresh(): void {
    marks.open = finished ? [] : choices(map, state);
    if (!marks.open.includes(marks.aim)) marks.aim = -1;
    told = '';
    // I primi due livelli consigliano da dove partire; poi si sceglie, e dopo tre giri bloccati tornano le luci.
    const lit = !state.path.length && (level <= 1 || calm || state.stuck >= 3);
    marks.hints = lit ? map.odd : [];
    count.textContent = t('mg-line.count', {
      n: state.used.filter(Boolean).length,
      total: map.roads.length,
    });
    back.disabled = again.disabled = finished || !state.path.length;
  }

  function say(): void {
    if (!state.path.length) context.hint(t(marks.hints.length ? 'mg-line.lit' : 'mg-line.pick'));
    else context.hint(t(level > 2 ? 'mg-line.rule-known' : finger ? 'mg-line.touch' : 'mg-line.help'));
  }

  function move(to: number): void {
    if (finished || view.riding || !marks.open.includes(to)) return;
    const step = go(map, state, to);
    if (!step) return;
    marks.aim = -1;
    finished = step === 'done';
    context.tone(finished ? 660 : step === 'stuck' ? 150 : 330 + state.path.length * 14, 0.08);
    refresh();
    if (step === 'stuck') context.hint(t('mg-line.stuck'));
    else if (!finished) say();
  }

  function step(change: () => void): void {
    if (finished) return;
    change();
    refresh();
    say();
    context.tone(220, 0.06);
  }

  /** Le frecce scelgono fra gli incroci aperti quello più avanti nella direzione premuta. */
  function aim(dx: number, dy: number): void {
    const open = marks.open;
    if (!open.length) return;
    const from = marks.aim >= 0 ? marks.aim : (state.path.at(-1) ?? open[0]!);
    const [x, y] = view.onScreen(from);
    let best = -1;
    let score = Infinity;
    for (const i of open) {
      if (i === from) continue;
      const [u, v] = view.onScreen(i);
      const along = (u - x) * dx * 1.78 + (v - y) * dy;
      const across = Math.abs((u - x) * dy * 1.78) + Math.abs((v - y) * dx);
      if (along <= 0.01) continue;
      if (along + across * 2 < score) {
        score = along + across * 2;
        best = i;
      }
    }
    if (best < 0) best = open[(open.indexOf(marks.aim) + 1) % open.length]!;
    marks.aim = best;
  }

  const click = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return;
    event.preventDefault();
    host.focus();
    // La camera disegna su tutta la tela, non solo nel riquadro dei tasti.
    const box = context.canvas.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    let best = -1;
    let near = NEAR;
    for (const i of marks.open) {
      const [u, v] = view.onScreen(i);
      const away = Math.hypot(((u - x) * box.width) / box.height, v - y);
      if (away < near) {
        near = away;
        best = i;
      }
    }
    if (best >= 0) move(best);
  };
  const ARROWS: Record<string, readonly [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const key = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.code];
    if (arrow) aim(arrow[0], arrow[1]);
    else if (event.code === 'Backspace') step(() => undo(map, state));
    else if ((event.code === 'Enter' || event.code === 'Space') && marks.aim >= 0) move(marks.aim);
    else return;
    event.preventDefault();
  };
  host.addEventListener('pointerdown', click);
  host.addEventListener('keydown', key);
  refresh();
  say();

  return {
    view,
    spot(gesture) {
      if (gesture !== 'click' || finished) return null;
      const next = nextMove(map, state);
      return next >= 0 ? view.at(next) : again;
    },
    update(delta: number) {
      view.draw(state, marks, delta);
      if (context.canvas.dataset.shift !== told) {
        told = context.canvas.dataset.shift;
        // Dove sono sulla tela gli incroci aperti, per le prove nel browser.
        context.canvas.dataset.open = marks.open.map((i) => view.onScreen(i).join()).join(' ');
      }
      if (!finished || over || view.riding) return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      if (state.clean && !state.stuck) firstTries += 1;
      const line = t(level === 2 ? 'mg-line.won-rule' : 'mg-line.won', { n: map.roads.length });
      context.finish({ won: true, score: firstTries, line });
    },
    dispose() {
      host.removeEventListener('pointerdown', click);
      host.removeEventListener('keydown', key);
      unkeep();
      view.dispose();
    },
  };
};

export default create;
