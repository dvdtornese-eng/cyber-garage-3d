// «Premi il pedale solo mentre scende.» Si tiene premuto con lo Spazio, col mouse o col dito, ovunque sulla scena.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { descending, LEVELS, needle, STEP, step, tugNear, wheelAt, type Rules } from './logic';
import { createWheelScene } from './scene';
import './view.css';

/** Prima dell'esito si guarda che cosa è successo, per questi secondi. */
const ENDING = 1.4;
/** Quanto è pronta la lancetta a seguire la ruota. */
const NEEDLE = 5;

/** La ruota che aspetta: dondola senza fermarsi, e non c'è niente da vincere o da perdere. */
const IDLE: Rules = { friction: 0, goal: Infinity, hold: 0, limit: null, tugs: 0, red: null };

const create: ShellFactory = (context) => {
  const { level, calm, seed, host, t, sound, hint, finish, tone, noise } = context;
  const rules = LEVELS[level]!;
  const wheel = wheelAt(rules, seed);
  const view = createWheelScene(context, rules);
  const count = make('p', 'sg-count');
  host.append(count);

  let pressed = false;
  let started = false;
  let pending = 0;
  let shown = 0;
  let turned = 0;
  let shaking = 0;
  let ending = 0;
  let won = false;
  let brakes = 0;
  let written = '';
  /** Da quanto si preme nel verso sbagliato: dopo un poco lo si dice. */
  let wrong = 0;
  let said: 'up' | 'down' | 'tug' | null = null;
  const spotAt = new THREE.Vector3();

  const press = () => {
    if (ending || pressed) return;
    pressed = started = true;
    // Una nota che sale con la velocità: a orecchio si sente se si è a tempo.
    if (descending(wheel)) tone(150 + needle(wheel) * 190, 0.16);
    else tone(95, 0.12);
  };
  const release = () => {
    pressed = false;
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0) press();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) press();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === ' ') release();
  };
  host.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', release);

  const say = (what: 'up' | 'down' | 'tug') => {
    if (said === what) return;
    said = what;
    hint(t(`mg-push.${what}`));
  };

  const tally = () => {
    const left = rules.limit === null || calm ? null : Math.max(0, Math.ceil(rules.limit - wheel.time));
    const time = left === null ? '' : `\n${t('mg-push.left', { n: left })}`;
    const text =
      rules.hold > 0
        ? t('mg-push.held', { n: Math.min(rules.hold, Math.floor(wheel.held)), total: rules.hold }) + time
        : t(level === 0 ? 'mg-push.high' : 'mg-push.green') + time;
    if (text !== written) count.textContent = written = text;
    const way = descending(wheel) ? 'down' : 'up';
    if (count.dataset.pedal !== way) count.dataset.pedal = way;
  };

  const draw = (delta: number) => {
    shown += (needle(wheel) - shown) * Math.min(1, delta * NEEDLE);
    view.pose(wheel.angle);
    view.foot(!ending && descending(wheel), pressed);
    view.dial(shown, needle(wheel) >= rules.goal);
    const fast = Math.min(1, shown / rules.goal);
    // Con la cinghia la lampada segue la ruota; senza, si accende solo alla fine.
    const flicker = tugNear(wheel) && Math.sin(wheel.time * 40) > 0 ? 0.25 : 1;
    view.light(turned, view.belt ? fast * fast * flicker : won ? 1 : 0);
    shaking = Math.max(0, shaking - delta * 2);
    view.shake(Math.sin(wheel.time * 60) * (tugNear(wheel) ? 0.5 : shaking));
    noise(Math.min(0.5, Math.abs(wheel.spin) / 22));
  };

  const spinOn = (delta: number) => {
    pending += Math.min(delta, 0.1);
    while (pending >= STEP) {
      pending -= STEP;
      step(wheel, rules, false, true);
      turned += wheel.spin * STEP;
    }
    draw(delta);
  };

  function finished(): void {
    if (won) {
      const seconds = Math.max(1, Math.round(wheel.time));
      finish({ won, score: seconds, line: t(level === 0 ? 'mg-push.line.first' : 'mg-push.line') });
      return;
    }
    const line =
      brakes > 1
        ? 'mg-push.line.brake'
        : wheel.hindered > wheel.helped * 0.35
          ? 'mg-push.line.up'
          : 'mg-push.line.few';
    finish({ won, score: 0, line: t(line) });
  }

  view.pose(wheel.angle);
  view.dial(0, false);
  tally();

  return {
    view: { scene: view.scene, camera: view.camera },
    spot: () => view.spot('pedal', spotAt),
    update(delta) {
      if (ending) {
        spinOn(delta);
        ending -= delta;
        if (ending <= 0) {
          ending = Infinity;
          finished();
        }
        return;
      }
      // Anche ferma la ruota dondola appena: si vede già quando il pedale scende.
      pending += Math.min(delta, 0.2);
      while (pending >= STEP) {
        pending -= STEP;
        if (!started) {
          // Prima del primo gesto il dondolio non si spegne e il tempo non corre.
          step(wheel, IDLE, false);
          wheel.time = 0;
          continue;
        }
        const event = step(wheel, rules, pressed, calm);
        turned += wheel.spin * STEP;
        if (event === 'turn') tone(74, 0.12);
        else if (event === 'tug') {
          shaking = 1;
          sound('try-again');
          say('tug');
        } else if (event === 'brake') {
          brakes++;
          pressed = false;
          sound('try-again');
          hint(t('mg-push.brake'));
          said = null;
        } else if (event === 'won' || event === 'late') {
          won = event === 'won';
          ending = ENDING;
          pressed = false;
          if (won) tone(660, 0.3);
          break;
        }
      }
      if (pressed && !descending(wheel)) {
        wrong += delta;
        if (wrong > 0.25) say('up');
      } else if (pressed) {
        wrong = 0;
        say('down');
      }
      tally();
      draw(delta);
    },
    after: spinOn,
    dispose() {
      host.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', release);
      noise(0);
      view.dispose();
    },
  };
};

export default create;
