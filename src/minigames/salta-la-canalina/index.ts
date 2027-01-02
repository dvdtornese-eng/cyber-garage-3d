// Salta la canalina: BYTE corre da solo, clic o Spazio per saltare, tenere per saltare lungo.

import './drain.css';
import { make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import { course, press, release, startRun, tickRun } from './logic';
import { createDrainView } from './view';

/** Secondi per guardare BYTE seduto (o arrivato) prima del risultato. */
const REST = 1.2;
const SAY = 1.6;

/** I livelli in cui si è passata la metà e poi ci si è seduti: si riparte da lì, una volta. */
const halfway = new Set<number>();

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level, calm } = context;
  const run = course(level, calm, context.seed);
  const from = halfway.delete(level) ? run.length / 2 : 0;
  const state = startRun(run, from);
  const view = createDrainView(
    run,
    context.models,
    { quality: context.quality, reflections: context.environment('day'), t },
    calm || level === 0,
    context.reducedMotion,
  );

  const veil = make('div', 'sc-veil');
  host.append(veil);
  let leg = state.leg;

  // Un contatore solo, e solo dove si può perdere.
  const trips = make('p');
  const hud = make('div', 'sc-hud');
  if (!run.retry) hud.append(trips);
  // Quanto manca all'arrivo.
  const way = make('div', 'sc-way');
  way.setAttribute('aria-hidden', 'true');
  const covered = make('span');
  way.append(covered);
  hud.append(way);
  host.append(hud);
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  const how = finger ? 'mg-drain.touch' : 'mg-drain.help';
  context.hint(t(from > 0 ? 'mg-drain.half' : how));

  let rest = 0;
  let over = false;
  let quiet = from > 0 ? SAY : 0;

  function show(delta: number): void {
    view.draw(state, delta);
    veil.style.opacity = String(view.veil);
    covered.style.width = `${Math.min(100, (state.distance / run.length) * 100)}%`;
    // In fondo alla canalina: la frenata si sente.
    if (state.leg !== leg) {
      leg = state.leg;
      context.tone(180, 0.18);
    }
    trips.textContent = t('mg-drain.trips', {
      n: Math.min(state.stumbles, run.stumbles),
      total: run.stumbles,
    });
  }

  function jumped(): void {
    context.tone(state.held ? 440 : 392, 0.08);
  }

  function hold(on: boolean): void {
    if (!on) return release(state);
    if (press(state)) jumped();
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    host.focus();
    host.setPointerCapture(event.pointerId);
    hold(true);
  };
  const up = () => hold(false);
  const keyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    if (!event.repeat) hold(true);
  };
  const keyUp = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    hold(false);
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener('keydown', keyDown);
  host.addEventListener('keyup', keyUp);
  // Col dito tenuto giù il telefono non deve aprire il suo menu.
  const menu = (event: Event) => event.preventDefault();
  host.addEventListener('contextmenu', menu);
  show(0);

  return {
    view,
    spot(gesture) {
      if (gesture !== 'watch' && gesture !== 'space' && gesture !== 'hold') return null;
      return view.spot(state, gesture !== 'watch');
    },
    update(delta: number) {
      if (over) return;
      const event = tickRun(run, state, delta);
      if (event === 'jump') jumped();
      else if (event === 'stumble') {
        context.tone(130, 0.2);
        context.hint(t(run.retry ? 'mg-drain.retry' : 'mg-drain.trip'));
        quiet = SAY;
      } else if (event === 'sit') {
        context.tone(110, 0.4);
        context.hint(t('mg-drain.pause'));
        quiet = 0;
      }
      if (quiet > 0 && (quiet -= delta) <= 0) context.hint(t(how));
      show(delta);
      if (!state.sitting && !state.arrived) return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      const won = state.arrived;
      if (!won && state.distance >= run.length / 2) halfway.add(level);
      const line = won
        ? t(state.stumbles ? 'mg-drain.won' : 'mg-drain.clean', { n: state.jumps })
        : t('mg-drain.lost', { n: Math.floor(state.distance) });
      context.finish({ won, score: Math.floor(state.best), line });
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', up);
      host.removeEventListener('keydown', keyDown);
      host.removeEventListener('keyup', keyUp);
      host.removeEventListener('contextmenu', menu);
      view.dispose();
    },
  };
};

export default create;
