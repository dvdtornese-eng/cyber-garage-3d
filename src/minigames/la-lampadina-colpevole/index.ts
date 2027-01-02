// La lampadina colpevole: un clic prova la fila fin lì; quando ne resta una sola si conferma.
// Con la tastiera: frecce, poi Spazio o Invio.

import './bulb.css';
import { key, make } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import { accuse, left, mistake, probe, startRun, suspects, type Run } from './logic';
import { createBulbView } from './view';

/** Secondi per guardare la fila riparata (o la colpevole che lampeggia) prima del risultato. */
const REST = 1.8;

function verdict(run: Run, won: boolean, t: ShellContext['t']): string {
  if (won) {
    const used = run.probes.length;
    const values = { bulbs: run.bulbs, used, n: run.broken + 1 };
    if (used === 0) return t('mg-bulb.wonNone', values);
    return t(used === 1 ? 'mg-bulb.wonOne' : 'mg-bulb.won', values);
  }
  const { kind, n } = mistake(run);
  const text = {
    'one-by-one': 'mg-bulb.oneByOne',
    early: 'mg-bulb.early',
    spent: 'mg-bulb.out',
    sure: 'mg-bulb.sure',
  } as const;
  return t(text[kind], { n });
}

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level } = context;
  const run = startRun(level, context.seed);
  const view = createBulbView(
    run.bulbs,
    run.tests,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );

  const show = { cursor: middle(), ending: null as boolean | null };

  const tests = make('p');
  const confirm = key(t('mg-bulb.accuseKey'), 'bulb-accuse', () => act(run.low), 'cg-btn cg-btn-primary');
  const hud = make('div', 'lb-hud');
  hud.append(tests, confirm);
  host.append(hud);
  context.hint(t('mg-bulb.help'));

  /** A metà di quelle rimaste: lì va il segno dopo ogni prova. */
  function middle(): number {
    return Math.floor((run.low + run.high) / 2);
  }

  function words(): void {
    tests.textContent = t('mg-bulb.tests', { n: left(run) });
    confirm.hidden = suspects(run) > 1 || show.ending !== null;
  }

  /** Il gesto unico: prova, oppure indica quando resta una sola o le prove sono finite. */
  function act(at: number): void {
    if (show.ending !== null) return;
    const inside = at >= run.low && at <= run.high;
    if (suspects(run) === 1 || left(run) === 0) {
      if (inside) point(at);
      return;
    }
    const reading = probe(run, at);
    if (reading === null) return context.hint(t('mg-bulb.known'));
    context.tone(reading === 'lit' ? 660 : 180, 0.16);
    show.cursor = middle();
    const done = suspects(run) === 1;
    const next = done ? 'mg-bulb.one' : left(run) === 0 ? 'mg-bulb.spent' : null;
    context.hint(t(next ?? (reading === 'lit' ? 'mg-bulb.lit' : 'mg-bulb.dark')));
    words();
    if (done) confirm.focus();
  }

  let rest = 0;
  let over = false;

  function point(at: number): void {
    const won = accuse(run, at);
    if (won === null) return;
    show.cursor = at;
    show.ending = won;
    context.tone(won ? 880 : 120, won ? 0.25 : 0.4);
    words();
  }

  function move(step: number): void {
    show.cursor = Math.min(run.high, Math.max(run.low, show.cursor + step));
  }

  /** La lampadina sotto il mouse, o -1. */
  function under(event: PointerEvent): number {
    const box = canvas.getBoundingClientRect();
    return view.pick(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0 || show.ending !== null || (event.target as Element).closest('button')) return;
    const at = under(event);
    if (at < 0) return;
    event.preventDefault();
    host.focus();
    act(at);
  };
  const hover = (event: PointerEvent) => {
    if (show.ending !== null) return;
    const at = under(event);
    if (at >= run.low && at <= run.high) show.cursor = at;
  };
  const keyDown = (event: KeyboardEvent) => {
    if (show.ending !== null) return;
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
      move(event.code === 'ArrowLeft' ? -1 : 1);
      return;
    }
    // Su un bottone Spazio e Invio fanno ciò che fa il bottone.
    if ((event.target as Element).closest('button')) return;
    if (event.code !== 'Space' && event.code !== 'Enter' && event.code !== 'NumpadEnter') return;
    event.preventDefault();
    // Un tasto tenuto giù conta una volta.
    if (event.repeat) return;
    act(suspects(run) === 1 ? run.low : show.cursor);
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', hover);
  host.addEventListener('keydown', keyDown);
  words();
  view.draw(run, show, 0);

  return {
    view,
    spot(gesture) {
      if (gesture === 'watch') return view.at(run.probes.at(-1) ?? show.cursor);
      if (gesture !== 'click') return null;
      return confirm.hidden ? view.at(middle()) : confirm;
    },
    update(delta: number) {
      keepInView(view.camera, context.canvas, host, view.subject, hud);
      view.draw(run, show, delta);
      if (over || show.ending === null) return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      context.finish({ won: show.ending, score: left(run), line: verdict(run, show.ending, t) });
    },
    after(delta: number) {
      view.draw(run, show, delta);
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
