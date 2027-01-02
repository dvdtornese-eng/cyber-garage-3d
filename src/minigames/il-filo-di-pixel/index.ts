// Il filo di PIXEL: si tiene premuto e si ripassa il disegno. Da tastiera la punta avanza da sola
// (Spazio la posa e la alza) e le frecce correggono.

import './line.css';
import { make } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import type { Point } from './figures';
import { canStart, clean, hand, lift, move, SMUDGES, startRun, steer, STEP, touch, worst } from './logic';
import { createLineView } from './view';

/** Secondi per guardare il disegno prima del risultato. */
const REST = 1.5;
/** Secondi per cui resta scritto che c'è stata una sbavatura. */
const SAY = 2;
/** Nella prova guidata, mentre si disegna, il cerchio va avanti di tanti centimetri sulla linea. */
const LEAD = 1.8;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level, calm } = context;
  const run = startRun(level, calm);
  const view = createLineView(
    run,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );
  const show = { pen: run.wire[0]! as Point, down: false };
  const keys = new Set<string>();
  const drift = hand(context.seed);
  let byKeys = false;

  const blots = make('p');
  const hud = make('div', 'fp-hud');
  // Un contatore solo, e solo dove le sbavature contano.
  if (!run.forgiving) hud.append(blots);
  host.append(hud);
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  const how = finger ? 'mg-filo.touch' : 'mg-filo.help';
  context.hint(t(how));
  let quiet = 0;

  function words(): void {
    blots.textContent = t('mg-filo.smudges', { n: Math.min(SMUDGES, run.smudges.length), of: SMUDGES });
    // Quanto si è fatto non si scrive: lo si vede sul foglio. Resta leggibile per le prove.
    hud.dataset.clean = String(clean(run));
  }

  /** La punta va fino a `to` a piccoli passi, così un gesto veloce non salta pezzi di filo. */
  function go(to: Point): void {
    const [x, y] = show.pen;
    const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - x, to[1] - y) / 0.15));
    for (let i = 1; i <= steps && run.state === 'playing'; i++) {
      const next: Point = [x + ((to[0] - x) * i) / steps, y + ((to[1] - y) * i) / steps];
      const marks = run.smudges.length;
      move(run, next);
      if (run.smudges.length > marks) {
        view.blot(next[0], next[1]);
        context.tone(170, 0.14);
        context.hint(t('mg-filo.smudged'));
        quiet = SAY;
      }
      if (!run.out) view.ink(show.pen[0], show.pen[1], next[0], next[1]);
      show.pen = next;
    }
    words();
  }

  function press(at: Point): void {
    if (!canStart(run, at)) {
      quiet = 0;
      return context.hint(t('mg-filo.restart'));
    }
    show.down = true;
    show.pen = at;
    touch(run);
    drift.x = drift.y = 0;
  }

  function release(): void {
    if (!show.down) return;
    show.down = false;
    lift(run);
  }

  function under(event: PointerEvent): Point {
    const box = canvas.getBoundingClientRect();
    return view.pick(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    host.focus();
    byKeys = false;
    press(under(event));
  };
  const drag = (event: PointerEvent) => {
    if (show.down && !byKeys) go(under(event));
  };
  const up = () => {
    if (!byKeys) release();
  };
  const keyDown = (event: KeyboardEvent) => {
    if (ARROWS[event.code]) {
      event.preventDefault();
      keys.add(event.code);
      return;
    }
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    if (show.down) return release();
    byKeys = true;
    press(run.wire[run.tip]!);
  };
  const keyUp = (event: KeyboardEvent) => keys.delete(event.code);
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', drag);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  host.addEventListener('keydown', keyDown);
  host.addEventListener('keyup', keyUp);
  // Col dito tenuto giù il telefono non deve aprire il suo menu.
  const menu = (event: Event) => event.preventDefault();
  host.addEventListener('contextmenu', menu);
  words();
  view.draw(run, show, 0);

  /** Da tastiera la punta avanza da sola e le frecce la riportano sulla linea. */
  function advance(delta: number): void {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      x += ARROWS[code]![0];
      y += ARROWS[code]![1];
    }
    go(steer(run, drift, show.pen, [x, y], delta));
  }

  function verdict(): string {
    if (run.state === 'won') return level === 5 ? t('mg-filo.won.last') : t('mg-filo.won', { n: clean(run) });
    if (run.lifted) return t('mg-filo.lifted');
    const where = worst(run)!;
    return t(where.curve ? 'mg-filo.lost.curve' : 'mg-filo.lost.straight', {
      where: t(`mg-filo.zone.${where.zone}`),
    });
  }

  let rest = 0;
  let over = false;

  return {
    view,
    spot(gesture) {
      if (gesture !== 'hold' && gesture !== 'drag') return null;
      // Finché la matita è alzata si indica da dove ripartire.
      const ahead = show.down ? run.tip + Math.round(LEAD / STEP) : run.tip;
      return view.at(run.wire[Math.min(run.wire.length - 1, ahead)]!);
    },
    update(delta: number) {
      keepInView(view.camera, context.canvas, host, view.subject, hud);
      if (show.down && byKeys && run.state === 'playing') advance(delta);
      view.draw(run, show, delta);
      if (quiet > 0 && (quiet -= delta) <= 0) context.hint(t(how));
      if (over || run.state === 'playing') return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      context.finish({ won: run.state === 'won', score: clean(run), line: verdict() });
    },
    after(delta: number) {
      view.draw(run, show, delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', drag);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      host.removeEventListener('keydown', keyDown);
      host.removeEventListener('keyup', keyUp);
      host.removeEventListener('contextmenu', menu);
      view.dispose();
    },
  };
};

export default create;
