// Il filo di PIXEL: si tiene premuto e si ripassa il disegno. Da tastiera la punta avanza da sola
// (Spazio la posa e la alza) e le frecce correggono.

import './line.css';
import { make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import type { Point } from './figures';
import { canStart, clean, lift, move, SMUDGES, startRun, worst } from './logic';
import { createLineView } from './view';

/** Secondi per guardare il disegno prima del risultato. */
const REST = 1.5;
/** Da tastiera: centimetri al secondo della punta e della correzione. */
const PACE = 2.6;
const NUDGE = 0.9;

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
  /** Lo scarto della mano da tastiera rispetto al filo, in centimetri. */
  const drift = { x: 0, y: 0, clock: context.seed % 97 };
  let byKeys = false;

  const blots = make('p');
  const length = make('p');
  const hud = make('div', 'fp-hud');
  hud.append(blots, length);
  host.append(hud);
  context.hint(t('mg-filo.help'));

  function words(): void {
    blots.textContent = t('mg-filo.smudges', { n: Math.min(SMUDGES, run.smudges.length), of: SMUDGES });
    length.textContent = t('mg-filo.clean', { n: clean(run) });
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
      }
      if (!run.out) view.ink(show.pen[0], show.pen[1], next[0], next[1]);
      show.pen = next;
    }
    words();
  }

  function press(at: Point): void {
    if (!canStart(run, at)) return context.hint(t('mg-filo.restart'));
    show.down = true;
    show.pen = at;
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
  words();
  view.draw(run, show, 0);

  /** La mano da tastiera: segue il filo un poco avanti, tremando; le frecce la riportano. */
  function steer(delta: number): void {
    drift.clock += delta;
    const room = run.width;
    drift.x += Math.sin(drift.clock * 2.3) * 0.35 * delta;
    drift.y += Math.cos(drift.clock * 1.7) * 0.35 * delta;
    for (const code of keys) {
      drift.x += ARROWS[code]![0] * NUDGE * delta;
      drift.y += ARROWS[code]![1] * NUDGE * delta;
    }
    drift.x = Math.max(-room, Math.min(room, drift.x));
    drift.y = Math.max(-room, Math.min(room, drift.y));
    const aim = run.wire[Math.min(run.wire.length - 1, run.tip + 3)]!;
    const [x, y] = show.pen;
    const [dx, dy] = [aim[0] + drift.x - x, aim[1] + drift.y - y];
    const far = Math.hypot(dx, dy);
    const step = Math.min(1, (PACE * delta) / (far || 1));
    go([x + dx * step, y + dy * step]);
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
    update(delta: number) {
      if (show.down && byKeys && run.state === 'playing') steer(delta);
      view.draw(run, show, delta);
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
      view.dispose();
    },
  };
};

export default create;
