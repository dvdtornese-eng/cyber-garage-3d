// Il gioco del drone: Spazio (o il mouse) tenuto premuto spinge, lasciato fa scendere.

import './atterra.css';
import { make } from '../../dom';
import type { MinigameEngine } from '../../types';
import { score, step, takeoff, type Level } from './logic';
import { drawFlight } from './draw';

const engine: MinigameEngine = {
  best: 'high',
  timed: true,
  start(host, data, { relaxed }) {
    const level = data as unknown as Level;
    const flight = takeoff(level);
    const line = make('p', 'mg-line', host.text('mg.land.wait'));
    const canvas = make('canvas', 'at-sky');
    canvas.width = 960;
    canvas.height = 540;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', host.text('mg.land.sky'));
    const thrust = make('button', 'mg-key at-thrust', host.text('mg.land.thrust'));
    thrust.type = 'button';
    thrust.dataset.key = 'thrust';
    host.surface.append(line, canvas, thrust);
    const paint = canvas.getContext('2d');

    let started = false;
    let held = false;
    let spin = 0;
    let spoken = 0;

    function hold(on: boolean): void {
      held = on;
      thrust.classList.toggle('mg-down', on);
      if (on && !started) {
        started = true;
        line.textContent = host.text('mg.land.fly');
        host.say(line.textContent);
      }
    }
    const down = (event: Event) => {
      event.preventDefault();
      hold(true);
    };
    const up = () => hold(false);
    const keyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;
      event.preventDefault();
      hold(true);
    };
    const keyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;
      event.preventDefault();
      hold(false);
    };
    canvas.addEventListener('pointerdown', down);
    thrust.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('blur', up);
    host.surface.addEventListener('keydown', keyDown);
    host.surface.addEventListener('keyup', keyUp);
    if (paint) drawFlight(paint, flight, level, false, 0);

    return {
      update(delta) {
        // Il drone aspetta il primo tocco: nessuno parte già in caduta.
        if (!started) return;
        const landing = step(flight, level, held, delta, relaxed);
        if (!host.reducedMotion) spin += delta * (held ? 40 : 18);
        if (paint) drawFlight(paint, flight, level, held, spin);
        // Chi non vede lo schermo sente quota e distanza, una volta al secondo.
        spoken += delta;
        if (spoken > 1 && landing === 'flying') {
          spoken = 0;
          host.say(
            host.text('mg.land.where', {
              up: Math.round(flight.y),
              side: Math.round(flight.padX - flight.x),
            }),
          );
        }
        if (landing === 'flying') return;
        started = false;
        host.sound(landing === 'good' ? 'part-place' : 'try-again');
        host.finish(
          landing === 'good'
            ? { won: true, score: score(flight, level) }
            : { won: false, messageKey: `mg.land.${landing}` },
        );
      },
      dispose() {
        window.removeEventListener('pointerup', up);
        window.removeEventListener('blur', up);
        host.surface.removeEventListener('keydown', keyDown);
        host.surface.removeEventListener('keyup', keyUp);
      },
    };
  },
};

export default engine;
