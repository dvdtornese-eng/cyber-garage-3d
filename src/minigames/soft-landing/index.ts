// «Tieni premuto per salire, lascia per scendere, e posati piano sulla piazzola.» Tre atterraggi per livello.

import { make } from '../shell/dom';
import type { Minigame, MinigameFactory } from '../shell/types';
import { createAttempts, LANDINGS, LEVELS, step, STEP, takeoff, type Outcome } from './logic';
import { createScreen } from './view';

/** Senza fretta, tutto a metà velocità. */
const CALM = 0.5;
const REST = 1.4;

const create: MinigameFactory = ({
  level,
  calm,
  reducedMotion,
  seed,
  host,
  t,
  sound,
  hint,
  finish,
  tone,
  noise,
}) => {
  const rules = LEVELS[level]!;
  const nextAttempt = createAttempts(seed);
  let attempt = nextAttempt();
  let flight = takeoff(rules);
  const screen = createScreen(host, t('mg-land.sky'));
  const count = make('p', 'sl-count');
  host.append(count);

  const names = [t('mg-land.height'), t('mg-land.speed'), t('mg-land.battery')] as const;
  const view = { thrusting: false, spin: 0, forecast: calm, names };
  let held = false;
  let started = false;
  let rest = 0;
  let pending = 0;
  let hum = 0;
  let spoken = 0;
  let done = 0;
  let softest = Infinity;

  const tally = () => (count.textContent = t('mg-land.count', { n: done, total: LANDINGS }));
  const paint = () => screen.draw(flight, rules, attempt, view);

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
  screen.canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', release);
  window.addEventListener('blur', release);

  function ended(outcome: Exclude<Outcome, 'flying'>): void {
    const speed = Math.max(1, Math.round(-flight.vy));
    started = false;
    held = false;
    rest = REST;
    if (outcome === 'landed') {
      done++;
      softest = Math.min(softest, speed);
      sound('part-place');
      hint(t('mg-land.landed', { speed }));
    } else {
      sound('try-again');
      hint(t(`mg-land.${outcome}`, { speed, max: rules.maxDown }));
    }
    tally();
    if (done === LANDINGS) finish({ won: true, score: softest, line: t('mg-land.line', { speed: softest }) });
  }

  tally();
  hint(t('mg-land.wait'));
  paint();

  return {
    update(delta) {
      if (rest > 0) {
        rest -= delta;
        if (rest > 0) return;
        // Si riaccende: nessuna esplosione, solo un'altra partenza.
        attempt = nextAttempt();
        flight = takeoff(rules);
        pending = 0;
        hint(t('mg-land.wait'));
      }
      view.thrusting = started && held && flight.fuel > 0;
      if (!reducedMotion) view.spin += delta * (view.thrusting ? 38 : 16);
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
      // Chi non vede lo schermo sente quota e velocità.
      spoken += delta;
      if (started && spoken > 1.2) {
        spoken = 0;
        hint(
          t('mg-land.where', { height: Math.round(flight.y), speed: Math.round(Math.max(0, -flight.vy)) }),
        );
      }
      paint();
    },
    dispose() {
      host.removeEventListener('keydown', keyDown);
      host.removeEventListener('keyup', keyUp);
      screen.canvas.removeEventListener('pointerdown', pointerDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('blur', release);
    },
  };
};

const game: Minigame = {
  titleKey: 'mg-land.title',
  ruleKey: 'mg-land.rule',
  placeKey: 'mg-land.place',
  recordKey: 'mg-land.record',
  better: 'low',
  create,
};

export default game;
