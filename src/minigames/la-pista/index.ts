// «Tieni premuto per correre, lascia prima delle curve con il cordolo.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { LEVELS, TOP, drive, laps, lineUp, over, won } from './logic';
import { createTrackScene } from './scene';
import './view.css';

const ENDING = 1.7;

const create: ShellFactory = (context) => {
  const { host, t, sound, tone, noise, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const race = lineUp(level);
  const scene = createTrackScene(context, level);

  const counter = make('p', 'pi-count');
  host.append(counter);
  host.classList.add('pi-surface');

  const held = new Set<string | number>();
  const spotAt = new THREE.Vector3();
  let time = 0;
  let beat = 0;
  let squeal = 0;
  let pushed = false;
  let advised = '';
  let written = '';
  let phase: 'play' | 'done' | 'end' = 'play';
  let first = false;
  let ending = 0;

  const say = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-race.${what}`));
  };
  function write(): void {
    const n = Math.min(level.laps, Math.floor(laps(race.me)) + 1);
    const place = race.rival ? t(won(race) ? 'mg-race.ahead' : 'mg-race.behind') : '';
    const text = t('mg-race.lap', { n, of: level.laps }) + place;
    if (text !== written) counter.textContent = written = text;
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.phase = phase;
    counter.dataset.strain = race.me.strain.toFixed(2);
    counter.dataset.speed = race.me.speed.toFixed(1);
    counter.dataset.run = laps(race.me).toFixed(3);
    counter.dataset.falls = String(race.falls);
  }

  const onPointerDown = (event: PointerEvent) => {
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    held.add(event.pointerId);
  };
  const onPointerUp = (event: PointerEvent) => held.delete(event.pointerId);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!['Space', 'ArrowUp'].includes(event.code)) return;
    event.preventDefault();
    held.add(event.code);
  };
  const onKeyUp = (event: KeyboardEvent) => held.delete(event.code);
  const onBlur = () => held.clear();
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  host.addEventListener('blur', onBlur);

  function listen(before: number, delta: number): void {
    // Il via: tre note basse, una alta.
    const now = race.count > 0 ? Math.ceil(race.count / 0.8) : 0;
    if (now !== before) tone(now ? 330 : 660, now ? 0.12 : 0.35);
    noise(race.me.out || race.count > 0 ? 0 : (race.me.speed / TOP) * 0.16);
    squeal -= delta;
    if (race.me.strain > 1 && squeal <= 0 && !race.me.out) {
      tone(820 + race.me.slide * 260, 0.05);
      squeal = 0.1;
    }
  }

  function animate(delta: number): void {
    time += delta;
    scene.fit();
    scene.pose(race, time);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot: () => scene.car(spotAt),
    update(delta) {
      if (!advised) say(`first.${context.level + 1}`);
      if (phase === 'play') {
        beat = race.count > 0 ? Math.ceil(race.count / 0.8) : 0;
        pushed ||= held.size > 0;
        if (drive(race, held.size > 0, delta)) {
          sound('try-again');
          say(race.falls < 2 ? 'off' : 'again');
        } else if (race.time > 3 && !pushed) say('push');
        listen(beat, delta);
        if (over(race)) {
          phase = 'done';
          first = won(race);
          ending = ENDING;
          sound(first ? 'success' : 'try-again');
          say(first ? 'first' : 'second');
        } else if (race.falls && race.me.out === 0 && race.me.speed > 2 && advised !== 'slow') say('slow');
      } else if (phase === 'done') {
        // Dopo il traguardo si rallenta da sé, senza fermarsi di colpo.
        drive(race, race.me.speed < 4, delta);
        noise((race.me.speed / TOP) * 0.1);
      }
      write();
      animate(delta);
      if (phase !== 'done') return;
      ending -= delta;
      if (ending > 0) return;
      phase = 'end';
      noise(0);
      finish({
        won: first,
        score: Math.max(1, Math.round(race.time - ENDING)),
        line: t(first ? `mg-race.line.${context.level + 1}` : 'mg-race.retry'),
      });
    },
    after: animate,
    dispose() {
      noise(0);
      host.classList.remove('pi-surface');
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('keyup', onKeyUp);
      host.removeEventListener('blur', onBlur);
      scene.dispose();
    },
  };
};

export default create;
