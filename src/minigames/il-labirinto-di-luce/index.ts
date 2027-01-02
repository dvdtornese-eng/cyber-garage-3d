// Il labirinto di luce: clic su uno specchio per girarlo di un quarto. Con la tastiera: frecce e Spazio.
// Non si perde.

import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import './maze.css';
import { make } from '../shell/dom';
import { clean, nextFlip, nextMirror, startRun, turn } from './logic';
import { createMazeView } from './view';

/** Secondi per guardare il nodo che si riempie prima del risultato. */
const REST = 2;

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level, calm } = context;
  const run = startRun(level, context.seed);
  const view = createMazeView(
    run,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );
  const show = { cursor: 0, calm };

  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  context.hint(t(finger ? 'mg-maze.touch' : 'mg-maze.help'));

  // La scritta sul nodo d'arrivo: resta finché il raggio non lo tocca.
  const goal = make('p', 'lm-goal', t('mg-maze.goal'));
  host.append(goal);
  function label(): void {
    goal.hidden = run.done;
    const [x, y] = view.goal();
    const box = canvas.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    goal.style.left = `${box.left - frame.left + x * box.width}px`;
    goal.style.top = `${box.top - frame.top + y * box.height}px`;
  }

  function flip(at: number): void {
    if (!turn(run, at)) return;
    show.cursor = at;
    context.tone(run.done ? 880 : 300 + run.beam.hit.length * 60, run.done ? 0.35 : 0.09);
    if (run.done) return context.hint(t('mg-maze.won', { n: run.beam.hit.length }));
    const end = run.beam.end;
    const blocked = end !== null && run.puzzle.walls.some(([r, c]) => r === end[0] && c === end[1]);
    context.hint(t(blocked ? 'mg-maze.blocked' : 'mg-maze.wide'));
  }

  /** Lo specchio sotto il mouse, o -1. */
  function under(event: PointerEvent): number {
    const box = canvas.getBoundingClientRect();
    return view.pick(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const at = under(event);
    if (at < 0) return;
    event.preventDefault();
    host.focus();
    flip(at);
  };
  const hover = (event: PointerEvent) => {
    const at = under(event);
    if (at >= 0) show.cursor = at;
  };
  const keyDown = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.code];
    if (arrow) {
      event.preventDefault();
      show.cursor = nextMirror(run.puzzle, show.cursor, arrow[0], arrow[1]);
      return;
    }
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    // Un tasto tenuto giù conta una volta.
    if (!event.repeat) flip(show.cursor);
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', hover);
  host.addEventListener('keydown', keyDown);
  view.draw(run, show, 0);

  let rest = 0;
  let over = false;
  /** Il suggerimento della prova si ricalcola solo quando il raggio cambia. */
  let hinted: typeof run.beam | null = null;
  let next = -1;

  return {
    view,
    spot(gesture) {
      if (gesture === 'watch') return view.at(run.beam.points.at(-1)!);
      if (gesture !== 'click') return null;
      if (hinted !== run.beam) {
        hinted = run.beam;
        next = nextFlip(run);
      }
      return view.at(next < 0 ? run.puzzle.target : run.puzzle.mirrors[next]!);
    },
    update(delta: number) {
      keepInView(view.camera, context.canvas, host, view.subject);
      view.draw(run, show, delta);
      label();
      if (over || !run.done) return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      context.finish({
        won: true,
        score: clean(run) ? 1 : 0,
        line: t('mg-maze.won', { n: run.beam.hit.length }),
      });
    },
    after(delta: number) {
      view.draw(run, show, delta);
      label();
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', hover);
      host.removeEventListener('keydown', keyDown);
      view.dispose();
    },
  };
};

export default create;
