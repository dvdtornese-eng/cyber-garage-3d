// La goccia giusta: si tiene premuto (Spazio, clic o dito) per far gocciolare, si lascia per smettere.
// L'acqua nel tubo di vetro va tenuta fra le due tacche finché la terra ha bevuto abbastanza.

import './drip.css';
import { keepInView } from '../../world/campus/stage';
import { make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import { hold, marks, sips, startRun, state, tick, under } from './logic';
import { createPotView } from './view';

/** Quanto si guarda la pianta, dritta o giù, prima del risultato. */
const SHOW = 1.6;

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level } = context;
  const run = startRun(level, context.seed, context.calm);
  const view = createPotView(
    run,
    { quality: context.quality, reflections: context.environment('day'), t },
    level > 0,
    context.reducedMotion,
  );

  const count = make('p');
  const hud = make('div', 'gg-hud');
  hud.append(count);
  host.append(hud);

  /** Chi tiene premuto: un dito (il suo numero) o lo Spazio. */
  let by: number | 'space' | null = null;
  let said = '';
  let drunk = 0;
  let plinked = 0;
  let after = 0;
  let over = false;

  function say(text: string): void {
    if (text === said) return;
    said = text;
    context.hint(text);
  }

  function counter(): void {
    count.textContent = t('mg-drip.count', { n: sips(run), need: run.rules.need });
  }

  /** La riga in basso: che cosa c'è di nuovo prima di cominciare, poi come sta l'acqua. */
  function tell(): void {
    if (!run.started) {
      const news = level > 0 ? `${t(`how.la-goccia-giusta.new${level + 1}`)} ` : '';
      return say(news + t('mg-drip.start'));
    }
    // Col braccio a due vasi si parla di quello che ha sotto.
    const pot = under(run);
    if (pot < 0) return;
    const [low, high] = marks(run);
    const { water } = run.pots[pot]!;
    // Un filo di margine: la frase non cambia a ogni goccia sul filo della tacca.
    if (water < low - 0.01) say(t('mg-drip.low'));
    else if (water > high + 0.01) say(t('mg-drip.high'));
    else if (water > low + 0.01 && water < high - 0.01) say(t('mg-drip.good'));
  }

  function press(who: number | 'space'): void {
    if (over || by !== null) return;
    by = who;
    hold(run, true);
    context.feedback('touch', 0.15);
  }

  function lift(who: number | 'space'): void {
    if (by !== who) return;
    by = null;
    hold(run, false);
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    host.focus();
    host.setPointerCapture(event.pointerId);
    press(event.pointerId);
  };
  const up = (event: PointerEvent) => lift(event.pointerId);
  const pressed = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    if (!event.repeat) press('space');
  };
  const raised = (event: KeyboardEvent) => {
    if (event.code === 'Space') lift('space');
  };
  const left = () => by !== null && lift(by);
  const menu = (event: Event) => event.preventDefault();
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener('lostpointercapture', up);
  host.addEventListener('contextmenu', menu);
  host.addEventListener('keydown', pressed);
  window.addEventListener('keyup', raised);
  window.addEventListener('blur', left);

  counter();
  view.draw(run, 0);

  const fit = (below?: HTMLElement) => keepInView(view.camera, context.canvas, host, view.subject, below);

  return {
    view,
    spot: (gesture) => view.spot(gesture === 'hold'),
    update(delta: number) {
      fit();
      // Dopo una pausa lunga del disegno l'acqua non fa salti.
      const step = Math.min(delta, 0.1);
      tick(run, step);
      view.draw(run, step);
      if (over) return;
      counter();
      if (run.landed !== plinked) {
        // La nota sale con l'acqua: il livello si sente.
        if (run.landed % 3 === 0) context.tone(330 + run.pots[run.wet]!.water * 520, 0.07);
        plinked = run.landed;
      }
      if (sips(run) > drunk) {
        drunk = sips(run);
        context.feedback('success', 0.2);
      }
      const now = state(run);
      if (now === 'playing') return tell();
      if (after === 0) {
        by = null;
        hold(run, false);
        context.feedback(now === 'won' ? 'success' : 'error', 0.7);
        const fallen = run.pots.findIndex((pot) => pot.droop >= 1);
        const why = fallen >= 0 && run.pots[fallen]!.water > marks(run)[1] ? 'drowned' : 'dry';
        const end = now === 'won' ? (run.pots.length === 2 ? 'won.two' : 'won') : why;
        say(t(`mg-drip.${end}`));
      }
      after += step;
      if (after < SHOW) return;
      over = true;
      hud.hidden = true;
      context.finish({ won: now === 'won', score: run.best, line: said });
    },
    after(delta: number) {
      fit(host.closest('.mg')?.querySelector<HTMLElement>('.mg-result') ?? undefined);
      view.draw(run, delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', up);
      host.removeEventListener('lostpointercapture', up);
      host.removeEventListener('contextmenu', menu);
      host.removeEventListener('keydown', pressed);
      window.removeEventListener('keyup', raised);
      window.removeEventListener('blur', left);
      view.dispose();
    },
  };
};

export default create;
