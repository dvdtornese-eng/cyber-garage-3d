// La lampadina colpevole: clic su una lampadina per provare la fila fin lì, poi si indica quella rotta.
// Con la tastiera: frecce, Spazio prova, Invio indica.

import './bulb.css';
import { key, make } from '../shell/dom';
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
  const { host, canvas, t, level, calm } = context;
  const run = startRun(level, context.seed);
  const view = createBulbView(
    run.bulbs,
    run.tests,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );

  const show = { cursor: Math.floor((run.bulbs - 1) / 2), calm, ending: null as boolean | null };
  let accusing = false;

  const where = make('p');
  const tests = make('p');
  const open = make('p');
  const probeKey = key(t('mg-bulb.probeKey'), 'bulb-probe', () => mode(false));
  const accuseKey = key(t('mg-bulb.accuseKey'), 'bulb-accuse', () => mode(true));
  const hud = make('div', 'lb-hud');
  hud.append(tests, probeKey, accuseKey, where, open);
  host.append(hud);
  context.hint(t('mg-bulb.help'));

  function words(): void {
    where.textContent = t('mg-bulb.cursor', { n: show.cursor + 1 });
    tests.textContent = t('mg-bulb.tests', { n: run.probes.length, total: run.tests });
    open.textContent = t('mg-bulb.suspects', { n: suspects(run) });
    probeKey.setAttribute('aria-pressed', String(!accusing));
    accuseKey.setAttribute('aria-pressed', String(accusing));
    probeKey.disabled = left(run) === 0 || show.ending !== null;
    accuseKey.disabled = show.ending !== null;
  }

  function mode(on: boolean): void {
    accusing = on || left(run) === 0;
    context.hint(t(accusing ? 'mg-bulb.helpAccuse' : 'mg-bulb.help'));
    words();
    host.focus();
  }

  function test(at: number): void {
    if (show.ending !== null) return;
    if (left(run) === 0) return context.hint(t('mg-bulb.spent'));
    const reading = probe(run, at);
    if (reading === null) {
      if (at === run.bulbs - 1) context.hint(t('mg-bulb.whole'));
      return;
    }
    context.tone(reading === 'lit' ? 660 : 180, 0.16);
    context.hint(t(reading === 'lit' ? 'mg-bulb.lit' : 'mg-bulb.dark'));
    if (left(run) === 0) {
      accusing = true;
      context.hint(t('mg-bulb.spent'));
    }
    words();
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
    show.cursor = Math.min(run.bulbs - 1, Math.max(0, show.cursor + step));
    words();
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
    move(at - show.cursor);
    if (accusing) point(at);
    else test(at);
  };
  const hover = (event: PointerEvent) => {
    if (show.ending !== null) return;
    const at = under(event);
    if (at >= 0 && at !== show.cursor) move(at - show.cursor);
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
    if (event.code === 'Space') test(show.cursor);
    else point(show.cursor);
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', hover);
  host.addEventListener('keydown', keyDown);
  words();
  view.draw(run, show, 0);

  return {
    view,
    update(delta: number) {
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
