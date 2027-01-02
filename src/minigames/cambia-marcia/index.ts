// Cambia marcia: la bici va da sola, si sceglie la marcia prima di ogni salita e discesa. Tre bottoni,
// i tasti 1, 2, 3 o le frecce.

import './gears.css';
import { make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import { needed, ride, shift, startRide, tickRide, type Gear, type RideEvent } from './logic';
import { createGearView } from './view';

/** Secondi per guardare la bici ferma (o arrivata) prima del risultato. */
const REST = 1.3;
const SAY = 1.8;
const GEARS: readonly Gear[] = [1, 2, 3];
/** Da quanto lontano si avvisa di vento e teli. */
const WARN = 5.5;
const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
};

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level, calm } = context;
  const run = ride(level, calm, context.seed);
  const state = startRide(run);
  const finger = matchMedia('(pointer: coarse)').matches;

  const hud = make('div', 'cm-hud');
  hud.setAttribute('role', 'group');
  hud.setAttribute('aria-label', t('mg-gear.gears'));
  // Un contatore solo, e solo dove si può perdere.
  const count = make('p', 'cm-count');
  count.hidden = run.retry;
  hud.append(count);
  const keys = GEARS.map((gear) => {
    const node = make('button', 'cg-btn cm-gear');
    node.type = 'button';
    node.dataset.gear = String(gear);
    node.setAttribute('aria-label', t('mg-gear.gear', { n: gear }));
    node.append(make('i'), make('strong', '', String(gear)), make('small', '', t(`mg-gear.name${gear}`)));
    // Al tocco, senza aspettare che il dito si alzi; il clic senza puntatore è la tastiera.
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (event.button === 0) choose(gear);
    });
    node.addEventListener('click', (event) => {
      if (event.detail === 0) choose(gear);
    });
    hud.append(node);
    return node;
  });
  // Lo spazio in cui la bici deve stare: sul telefono arriva fin sotto la barra del titolo.
  const space = make('div', 'cm-space');
  host.append(space, hud);

  const view = createGearView(run, {
    quality: context.quality,
    reflections: context.environment('day'),
    models: context.models,
    reducedMotion: context.reducedMotion,
    canvas: context.canvas,
    frame: space,
    below: hud,
    t,
  });

  /** La marcia disegnata: la catena ci mette un attimo a spostarsi. */
  let shown: number = state.gear;
  let quiet = 0;
  let rest = 0;
  let over = false;
  let said = '';

  function say(line: string, seconds = SAY): void {
    context.hint(line);
    said = line;
    quiet = seconds;
  }

  /** La riga di sotto quando non è appena successo niente. */
  function usual(): string {
    const slope = run.slopes[state.next];
    if (slope && state.on < 0 && slope.start - state.distance < WARN) {
      if (slope.wind) return t(slope.wind < 0 ? 'mg-gear.head' : 'mg-gear.tail');
      if (slope.hidden) return t('mg-gear.covered');
    }
    if (finger) return t('mg-gear.touch');
    return t(level ? 'mg-gear.help.gentle' : 'mg-gear.help');
  }

  function labels(): void {
    for (const [i, node] of keys.entries()) {
      node.setAttribute('aria-pressed', String(state.gear === i + 1));
      node.toggleAttribute('data-queued', state.queued === i + 1);
    }
    count.textContent = t('mg-gear.errors', {
      n: Math.min(state.mistakes, run.allowed),
      max: run.allowed,
    });
  }

  function choose(gear: Gear): void {
    if (over) return;
    const done = shift(state, gear);
    if (done === 'shift') {
      context.feedback('touch', 0.2);
      context.tone(240 + gear * 70, 0.05);
    } else if (done === 'queued') {
      context.feedback('touch', 0.1);
      if (state.queued) say(t('mg-gear.queued', { n: state.queued }));
    }
    labels();
  }

  function heard(event: RideEvent): void {
    if (!event || event === 'top') return;
    const slope = run.slopes[state.waiting ? state.next : Math.max(0, state.next - 1)]!;
    const n = needed(slope);
    if (event === 'good') {
      context.feedback('success', 0.3, view.at);
      say(t('mg-gear.good'), 1);
    } else if (event === 'hard' || event === 'fast') {
      context.feedback('error', 0.45, view.at);
      context.tone(event === 'hard' ? 95 : 760, 0.22);
      say(t(`mg-gear.${event}`, { n }));
    } else if (event === 'wait') {
      context.feedback('error', 0.25, view.at);
      context.tone(110, 0.2);
      say(t(state.effort === 'fast' ? 'mg-gear.wait.fast' : 'mg-gear.wait', { n }), Infinity);
    } else if (event === 'lost') {
      context.feedback('error', 0.7, view.at);
      context.tone(90, 0.4);
      say(t(`mg-gear.${state.effort === 'fast' ? 'fast' : 'hard'}`, { n }), Infinity);
    } else context.feedback('success', 0.8, view.at);
  }

  function show(delta: number): void {
    shown += (state.gear - shown) * Math.min(1, delta * 11);
    view.draw(state, shown, delta);
  }

  const press = (event: KeyboardEvent) => {
    const digit = /^(?:Digit|Numpad)([123])$/.exec(event.code)?.[1];
    const step = STEPS[event.code];
    if (!digit && !step) return;
    event.preventDefault();
    if (event.repeat) return;
    const from = state.queued ?? state.gear;
    choose((digit ? Number(digit) : Math.min(3, Math.max(1, from + step!))) as Gear);
  };
  host.addEventListener('keydown', press);
  const menu = (event: Event) => event.preventDefault();
  host.addEventListener('contextmenu', menu);

  labels();
  context.hint(usual());
  show(0);

  return {
    view,
    spot(gesture) {
      const slope = run.slopes[state.next];
      if (gesture === 'watch') return view.spot(state);
      return slope ? keys[needed(slope) - 1]! : null;
    },
    update(delta: number) {
      if (over) return;
      const was = state.waiting;
      heard(tickRide(run, state, delta));
      labels();
      if (was && !state.waiting) quiet = 0;
      if ((quiet -= delta) <= 0) {
        const line = usual();
        if (line !== said) context.hint((said = line));
      }
      show(delta);
      if (!state.arrived && !state.lost) return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      hud.hidden = true;
      const won = state.arrived;
      const line = won
        ? t(state.mistakes ? 'mg-gear.won.some' : 'mg-gear.won', {
            n: state.right,
            total: run.slopes.length,
          })
        : t('mg-gear.lost');
      context.finish({ won, score: state.right, line });
    },
    after: show,
    dispose() {
      host.removeEventListener('keydown', press);
      host.removeEventListener('contextmenu', menu);
      view.dispose();
    },
  };
};

export default create;
