// «Tieni premuto per salire, lascia per scendere, e posati piano sulla piazzola.» Tre atterraggi per livello.

import { Vector3 } from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { createLaptopScene } from './scene';
import { createAttempts, descent, LANDINGS, LEVELS, padAt, step, STEP, takeoff, type Outcome } from './logic';
import { createScreen, GROUND, H, px, py, W } from './view';

/** Senza fretta, tutto a metà velocità. */
const CALM = 0.5;
const REST = 1.4;

const create: ShellFactory = (context) => {
  const { level, calm, reducedMotion, seed, host, t, sound, hint, finish, tone, noise } = context;
  const rules = LEVELS[level]!;
  const nextAttempt = createAttempts(seed);
  let attempt = nextAttempt();
  let flight = takeoff(rules);
  const screen = createScreen();
  const laptop = createLaptopScene(context, screen.canvas);
  const count = make('p', 'sl-count');
  host.append(count);

  const view = { thrusting: false, spin: 0, forecast: calm, bob: 0, battery: t('mg-land.battery') };
  const point = new Vector3();
  /** Al primo livello dopo un tentativo mancato la piazzola resta dov'era. */
  let again = false;
  let held = false;
  let started = false;
  let rest = 0;
  let pending = 0;
  let hum = 0;
  let spoken = 0;
  let done = 0;
  let softest = Infinity;

  const tally = () => (count.textContent = t('mg-land.count', { n: done, total: LANDINGS }));
  const paint = () => {
    screen.draw(flight, rules, attempt, view);
    laptop.refresh();
  };

  function hold(on: boolean): void {
    held = on;
    if (on && !started && rest <= 0) {
      started = true;
      hint(t('mg-land.fly'));
    }
  }

  const isKey = (event: KeyboardEvent) => event.code === 'Space' || event.key === 'ArrowUp';
  const keyDown = (event: KeyboardEvent) => {
    if (!isKey(event)) return;
    event.preventDefault();
    hold(true);
  };
  const keyUp = (event: KeyboardEvent) => {
    if (!isKey(event)) return;
    event.preventDefault();
    hold(false);
  };
  const pointerDown = (event: PointerEvent) => {
    event.preventDefault();
    host.focus();
    hold(true);
  };
  const release = () => hold(false);
  host.addEventListener('keydown', keyDown);
  host.addEventListener('keyup', keyUp);
  host.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', release);
  window.addEventListener('blur', release);

  function ended(outcome: Exclude<Outcome, 'flying'>): void {
    const speed = Math.max(1, Math.round(-flight.vy));
    started = false;
    held = false;
    rest = REST;
    again = level === 0 && outcome !== 'landed';
    if (outcome === 'landed') {
      done++;
      softest = Math.min(softest, speed);
      sound('part-place');
      hint(t('mg-land.landed'));
    } else {
      sound('try-again');
      hint(t(`mg-land.${outcome}`));
    }
    tally();
    if (done === LANDINGS) finish({ won: true, score: softest, line: t('mg-land.line') });
  }

  tally();
  hint(t('mg-land.wait'));
  paint();

  return {
    view: { scene: laptop.scene, camera: laptop.camera },
    // Nella prova: prima la piazzola da cercare, poi il drone da tenere su.
    spot(gesture) {
      if (done === LANDINGS) return null;
      if (gesture === 'watch')
        return laptop.point(px(padAt(rules, attempt, flight.time)) / W, (GROUND - 6) / H, point);
      if (gesture !== 'hold') return null;
      return laptop.point(px(flight.x) / W, (py(flight.y) - 24) / H, point);
    },
    update(delta) {
      if (rest > 0) {
        rest -= delta;
        if (rest > 0) return;
        // Si riaccende: nessuna esplosione, solo un'altra partenza.
        if (!again) attempt = nextAttempt();
        flight = takeoff(rules);
        pending = 0;
        hint(t('mg-land.wait'));
      }
      view.thrusting = started && held && flight.fuel > 0;
      if (!reducedMotion) {
        view.spin += delta * (view.thrusting ? 38 : 16);
        view.bob += delta;
      }
      if (started) {
        pending += Math.min(delta, 0.1) * (calm ? CALM : 1);
        while (pending >= STEP && started) {
          pending -= STEP;
          const outcome = step(flight, rules, attempt, held);
          if (outcome !== 'flying') ended(outcome);
        }
      }
      hum -= delta;
      if (view.thrusting && hum <= 0) {
        hum = 0.09;
        tone(84 + Math.max(0, flight.vy) * 2, 0.12);
      }
      noise(rules.wind && started ? 0.25 : 0);
      // Chi non vede lo schermo, o i colori, legge come si scende e dov'è la piazzola.
      spoken += delta;
      if (started && spoken > 1.2) {
        spoken = 0;
        const away = padAt(rules, attempt, flight.time) - flight.x;
        const where = Math.abs(away) <= rules.half ? 'below' : away > 0 ? 'ahead' : 'behind';
        hint(`${t(`mg-land.${descent(rules, flight.vy)}.now`)} ${t(`mg-land.pad.${where}`)}`);
      }
      paint();
    },
    dispose() {
      host.removeEventListener('keydown', keyDown);
      host.removeEventListener('keyup', keyUp);
      host.removeEventListener('pointerdown', pointerDown);
      laptop.dispose();
      window.removeEventListener('pointerup', release);
      window.removeEventListener('blur', release);
    },
  };
};

export default create;
