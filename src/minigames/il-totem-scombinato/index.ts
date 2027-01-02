// Il totem scombinato: clic o dito sul tassello accanto al buco, oppure le frecce, che lo spingono dentro.

import { Vector3 } from 'three';
import { keepInView } from '../../world/campus/stage';
import { make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import { canSlide, gapOf, pushed, slide, solve, startRun, state, type Way } from './logic';
import './totem.css';
import { createTotemView } from './view';

/** Secondi per guardare la mappa intera, o i tasselli fermi, prima del risultato. */
const SHOW_WON = 1.6;
const SHOW_LOST = 1.4;

const ARROWS: Record<string, Way> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level, calm } = context;
  const run = startRun(level, context.seed, calm);
  const view = createTotemView(
    run,
    level,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );

  const count = make('p', 'ts-count');
  host.append(count);
  function tally(): void {
    count.textContent = Number.isFinite(run.budget)
      ? t('mg-totem.left', { n: run.budget - run.moves })
      : t('mg-totem.moves', { n: run.moves });
  }

  const shown = new Vector3();
  /** Il conto sta sotto il quadro, dovunque finisca sullo schermo. */
  function label(): void {
    shown.copy(view.countSpot()).project(view.camera);
    const box = canvas.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    count.style.left = `${box.left - frame.left + ((shown.x + 1) / 2) * box.width}px`;
    count.style.top = `${box.top - frame.top + ((1 - shown.y) / 2) * box.height}px`;
  }

  tally();
  context.hint(t('mg-totem.start'));
  // Anche ferma dietro la regola la mappa si vede intera.
  view.camera.aspect = canvas.clientWidth / canvas.clientHeight || view.camera.aspect;
  view.camera.updateProjectionMatrix();
  keepInView(view.camera, canvas, host, view.subject);

  function move(cell: number): void {
    if (cell < 0 || state(run) !== 'on' || cell === gapOf(run.cells)) return;
    if (!canSlide(run, cell)) {
      context.feedback('error', 0.25, view.point(cell));
      context.hint(t(cell === run.bolt ? 'mg-totem.bolted' : 'mg-totem.far'));
      return;
    }
    const to = gapOf(run.cells);
    slide(run, cell);
    tally();
    const now = state(run);
    if (now === 'won') {
      context.feedback('success', 0.6, view.point(to));
      context.tone(880, 0.3);
      context.hint(t('mg-totem.won', { n: run.moves }));
    } else if (now === 'lost') {
      context.feedback('error', 0.5, view.point(to));
      view.dim();
      context.hint(t('mg-totem.lost'));
    } else {
      context.feedback('touch', 0.2, view.point(to));
      context.tone(360, 0.06);
      context.hint(t('mg-totem.start'));
    }
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const box = canvas.getBoundingClientRect();
    const cell = view.pick(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    if (cell < 0) return;
    event.preventDefault();
    host.focus();
    move(cell);
  };
  const pressed = (event: KeyboardEvent) => {
    const way = ARROWS[event.code];
    if (!way) return;
    event.preventDefault();
    if (!event.repeat) move(pushed(run, way));
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('keydown', pressed);

  let rest = 0;
  let over = false;
  /** La prova guidata segna la prossima mossa buona: si ricalcola solo dopo una mossa. */
  let hinted = -1;
  let next = -1;

  return {
    view,
    spot(gesture) {
      if (gesture === 'watch') return view.wholeSpot();
      if (hinted !== run.moves) {
        hinted = run.moves;
        next = solve(run.cells, run.cols, run.rows, run.bolt)?.[0] ?? -1;
      }
      return next < 0 ? null : view.at(next);
    },
    update(delta: number) {
      keepInView(view.camera, canvas, host, view.subject);
      view.draw(delta);
      label();
      const now = state(run);
      if (over || now === 'on') return;
      rest += delta;
      if (rest < (now === 'won' ? SHOW_WON : SHOW_LOST)) return;
      over = true;
      context.finish({
        won: now === 'won',
        score: run.moves,
        line: now === 'won' ? t('mg-totem.won', { n: run.moves }) : t('mg-totem.lost'),
      });
    },
    after(delta: number) {
      // L'esito sta in basso: la mappa gli fa posto.
      const result = host.closest('.mg')?.querySelector<HTMLElement>('.mg-result');
      count.hidden = Boolean(result);
      if (result) view.stepBack();
      keepInView(view.camera, canvas, host, view.subject, result ?? undefined);
      view.draw(delta);
      label();
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('keydown', pressed);
      view.dispose();
    },
  };
};

export default create;
