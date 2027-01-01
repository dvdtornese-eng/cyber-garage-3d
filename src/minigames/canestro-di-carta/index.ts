// Canestro di carta: si trascina indietro e si lascia andare. Da tastiera: su e giù per l'angolo,
// Spazio tenuto premuto per la forza.

import type { ShellFactory } from '../shell/types';
import { ANGLE, BALLS, NEEDED, advance, advice, createGame, isOver, launch, type Flight } from './logic';
import { createScene } from './view';

/** Che frazione dell'altezza del riquadro va trascinata per la forza massima. */
const DRAG_SPAN = 0.4;
/** Secondi di Spazio per la forza massima. */
const CHARGE = 1.5;
const ANGLE_STEP = 2;
/** Sotto questa forza il gesto si considera annullato. */
const WEAKEST = 0.04;
/** Pausa fra un lancio e il prossimo, e prima del risultato. */
const BREATH = 0.9;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const create: ShellFactory = (context) => {
  const game = createGame(context.level);
  const scene = createScene(context);
  const listeners = new AbortController();
  const { signal } = listeners;
  const shot = { angle: 50, force: 0 };
  let drag: { x: number; y: number } | null = null;
  let charging = false;
  let breath = 0;
  let told = '';
  let over = false;

  const busy = () => over || breath > 0 || isOver(game) || (game.flight !== null && !game.flight.result);
  const word = (n: number) => context.t(`mg.basket.n${n}`);

  /** La riga in basso, solo quando cambia qualcosa che si legge. */
  function aiming(): void {
    const line = context.t('mg.basket.aim', {
      angle: Math.round(shot.angle),
      // A passi di 5: chi usa la tastiera deve vedere che cosa ha cambiato.
      force: Math.round(shot.force * 20) * 5,
      ball: game.thrown + 1,
      made: game.made,
    });
    if (line !== told) context.hint((told = line));
  }

  function release(): void {
    charging = false;
    drag = null;
    if (busy()) return;
    if (shot.force >= WEAKEST && launch(game, shot.angle, shot.force)) {
      scene.aim(null);
      context.tone(240, 0.05);
    } else shot.force = 0;
  }

  context.host.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat && !busy() && !drag) {
          charging = true;
          shot.force = 0;
        }
      } else if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
        event.preventDefault();
        const turn = event.code === 'ArrowUp' ? ANGLE_STEP : -ANGLE_STEP;
        shot.angle = clamp(shot.angle + turn, ANGLE.min, ANGLE.max);
        if (!busy()) aiming();
      }
    },
    { signal },
  );
  window.addEventListener('keyup', (event) => event.code === 'Space' && charging && release(), { signal });
  context.host.addEventListener(
    'pointerdown',
    (event) => {
      if (busy() || charging) return;
      drag = { x: event.clientX, y: event.clientY };
      shot.force = 0;
      context.host.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  context.host.addEventListener(
    'pointermove',
    (event) => {
      if (!drag) return;
      // Si tira all'indietro: a sinistra e in basso.
      const back = drag.x - event.clientX;
      const down = event.clientY - drag.y;
      const span = context.host.clientHeight * DRAG_SPAN || 1;
      shot.force = back <= 0 && down <= 0 ? 0 : clamp(Math.hypot(back, down) / span, 0, 1);
      if (shot.force > 0) shot.angle = clamp((Math.atan2(down, back) * 180) / Math.PI, ANGLE.min, ANGLE.max);
      aiming();
    },
    { signal },
  );
  context.host.addEventListener('pointerup', () => drag && release(), { signal });
  context.host.addEventListener('pointercancel', () => (drag = null), { signal });

  function landed(flight: Flight): void {
    const inside = flight.result === 'in';
    context.tone(inside ? 620 : 150, inside ? 0.18 : 0.08);
    const off = (flight.miss ?? 0) * 100;
    const key = inside ? 'in' : off > 0 ? 'long' : 'short';
    const line = context.t(`mg.basket.${key}`, {
      cm: Math.max(1, Math.round(Math.abs(off))),
      made: game.made,
    });
    context.hint(
      !inside && game.level.wind > 0
        ? `${line} ${context.t(off > 0 ? 'mg.basket.wind-long' : 'mg.basket.wind-short')}`
        : line,
    );
    told = '';
    shot.force = 0;
    breath = isOver(game) ? BREATH * 1.5 : BREATH;
  }

  context.hint(
    context.t(game.level.wind ? 'mg.basket.start-wind' : 'mg.basket.start', {
      wind: game.level.wind.toLocaleString('it'),
    }),
  );
  scene.sync(game, 0);
  scene.aim(shot);

  return {
    view: scene.view,
    update(delta) {
      if (over) return;
      if (charging) {
        shot.force = Math.min(1, shot.force + delta / CHARGE);
        aiming();
      }
      // «Senza fretta»: il carrello aspetta mentre si mira e mentre la pallina vola.
      const aimed = charging || drag !== null || (game.flight !== null && !game.flight.result);
      const result = advance(game, delta, context.calm && aimed);
      if (result) landed(result);
      scene.sync(game, delta);
      if (breath > 0) {
        breath -= delta;
        if (breath > 0) return;
        if (isOver(game)) {
          over = true;
          const won = game.made >= NEEDED;
          const made = word(game.made);
          const line = context.t(`mg.basket.${won ? 'won' : 'lost'}${game.level.wind ? '-wind' : ''}`, {
            made: made.charAt(0).toUpperCase() + made.slice(1),
            balls: word(BALLS),
          });
          context.finish({
            won,
            score: game.best,
            line: won ? line : `${line} ${context.t(`mg.basket.try-${advice(game)}`)}`,
          });
          return;
        }
      }
      // La pallina appena caduta resta dov'è per il tempo di guardarla.
      if (!busy()) scene.aim(shot);
    },
    dispose() {
      listeners.abort();
      scene.dispose();
    },
  };
};

export default create;
