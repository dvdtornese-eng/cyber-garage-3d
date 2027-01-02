// La radio di Tullio: si gira la manopola (trascinando in tondo, con la rotella o con le frecce).

import './radio.css';
import { make } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import { hidden, levels, signal, startRadio, station, tickRadio, turnDial, type RadioState } from './logic';
import { createRadioView } from './view';

/** Un giro intero della manopola vale tanti punti di scala. */
const PER_TURN = 50;
const NOTES = [392, 494, 587];
/** Secondi per guardare com'è finita prima del risultato. */
const REST = 1.2;

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, calm } = context;
  const level = levels[context.level]!;
  let state: RadioState = startRadio();
  const view = createRadioView(context.canvas, context.environment('workshop'));

  const info = make('p', 'rt-info');
  const dial = make('span', 'rt-value');
  dial.setAttribute('role', 'slider');
  dial.setAttribute('aria-label', t('mg-radio.dial'));
  dial.setAttribute('aria-valuemin', '0');
  dial.setAttribute('aria-valuemax', '100');
  const bar = make('span', 'rt-signal');
  bar.setAttribute('role', 'meter');
  bar.setAttribute('aria-label', t('mg-radio.signal'));
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = make('span');
  bar.append(fill);
  const meter = make('div', 'rt-meter');
  // La posizione della manopola si vede sulla scena: il numero resta solo per chi usa un lettore di schermo.
  meter.append(dial, make('span', '', t('mg-radio.signal')), bar);
  const hud = make('div', 'rt-hud');
  hud.append(info, meter);
  host.append(hud);
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  context.hint(t(finger ? 'mg-radio.touch' : 'mg-radio.help'));

  let tunedBefore = false;
  let coveredBefore = false;
  /** Secondi in cui la frase della stazione appena presa resta scritta. */
  let speaking = 0;

  const turn = (units: number) => {
    state = turnDial(state, units);
  };

  // Col mouse si trascina in tondo attorno alla manopola.
  let angle: number | null = null;
  const pointerAngle = (event: PointerEvent) => {
    const centre = view.knob();
    return Math.atan2(event.clientY - centre.y, event.clientX - centre.x);
  };
  const down = (event: PointerEvent) => {
    event.preventDefault();
    host.focus();
    host.setPointerCapture(event.pointerId);
    angle = pointerAngle(event);
  };
  const move = (event: PointerEvent) => {
    if (angle === null) return;
    const next = pointerAngle(event);
    // Il giro più corto fra le due posizioni.
    const step = Math.atan2(Math.sin(next - angle), Math.cos(next - angle));
    angle = next;
    turn((step / (Math.PI * 2)) * PER_TURN);
  };
  const up = () => (angle = null);
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    turn(Math.sign(event.deltaY || event.deltaX) * (event.shiftKey ? 0.25 : 1));
  };
  const keys = (event: KeyboardEvent) => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!way) return;
    event.preventDefault();
    turn(way * (event.shiftKey ? 0.25 : 1));
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener('wheel', wheel, { passive: false });
  host.addEventListener('keydown', keys);

  function show(): void {
    const target = station(level, state);
    const strength = signal(level, state, calm);
    const tuned = strength === 1;
    view.draw(level, state, calm, tuned);
    const percent = String(Math.round(strength * 100));
    fill.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', percent);
    dial.setAttribute('aria-valuenow', String(Math.round(state.dial)));
    const number = t('mg-radio.station', {
      n: Math.min(state.found + 1, level.stations.length),
      total: level.stations.length,
    });
    const card = target.shape
      ? ` · ${t('mg-radio.card', { shape: t(`mg-radio.shape.${target.shape}`) })}`
      : '';
    info.textContent = number + card;
    context.noise(state.outcome === 'listening' ? 1 - strength : 0);
    if (speaking > 0) return;
    const covered = hidden(target, state.elapsed, calm);
    if (covered && !coveredBefore) context.hint(t('mg-radio.hidden'));
    else if (tuned && !tunedBefore) context.hint(t('mg-radio.close'));
    tunedBefore = tuned;
    coveredBefore = covered;
  }
  show();

  let rest = 0;
  let over = false;

  return {
    view,
    spot(gesture) {
      if (gesture === 'drag') return view.at('knob');
      if (gesture === 'watch') return view.at('scope');
      return gesture === 'wait' ? bar : null;
    },
    update(delta: number) {
      keepInView(view.camera, context.canvas, host, view.subject, hud);
      if (over) return;
      if (state.outcome !== 'listening') {
        rest += delta;
        if (rest < REST) return;
        over = true;
        const won = state.outcome === 'won';
        // Al primo livello Tullio dice anche che cosa si è imparato.
        const line = !won
          ? t('mg-radio.battery')
          : context.level === 0
            ? `${t('mg-radio.won')} ${t('mg-radio.learned')}`
            : t('mg-radio.won');
        context.finish({ won, score: won ? Math.round(state.elapsed) : 0, line });
        return;
      }
      const before = state.found;
      state = tickRadio(level, state, delta, calm);
      speaking -= delta;
      if (state.found > before) {
        context.sound('success');
        context.tone(NOTES[before]!, 0.45);
        context.hint(t(`mg-radio.say.${context.level + 1}.${state.found}`));
        speaking = 2.5;
        tunedBefore = coveredBefore = false;
      }
      show();
      if (state.outcome === 'battery') context.hint(t('mg-radio.battery'));
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', up);
      host.removeEventListener('wheel', wheel);
      host.removeEventListener('keydown', keys);
      view.dispose();
    },
  };
};

export default create;
