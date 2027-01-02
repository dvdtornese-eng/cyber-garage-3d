// «Porta la bolla nel cerchio: va sempre verso il lato che alzi.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { LEVELS, done, fill, flow } from './logic';
import { createLevelScene } from './scene';
import './view.css';

const ENDING = 1.5;
/** Quanti pixel bisogna trascinare per inclinare al massimo. */
const REACH = 90;

const create: ShellFactory = (context) => {
  const { host, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const glass = fill(level);
  const scene = createLevelScene(context, level);
  const few = level.vents.length > 0;

  const counter = make('p', 'bo-count');
  host.append(counter);
  host.classList.add('bo-surface');

  const pressed = new Set<string>();
  const wanted = { x: 0, z: 0 };
  const tilt = { x: 0, z: 0 };
  const news = { bump: 0, lost: false, merged: false };
  const start = { x: 0, y: 0 };
  const spotAt = new THREE.Vector3();
  let finger = -1;
  let time = 0;
  let played = 0;
  let fresh = 0;
  let quiet = 0;
  let moved = false;
  let advised = '';
  let phase: 'play' | 'won' | 'lost' | 'end' = 'play';
  let ending = 0;
  let written = '';

  const say = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-bubble.${what}`));
  };
  function write(): void {
    const seconds = Math.floor(played);
    const spare = Math.max(0, level.spare - glass.lost);
    const text = few ? t('mg-bubble.both', { s: seconds, n: spare }) : t('mg-bubble.time', { s: seconds });
    if (text !== written) counter.textContent = written = text;
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.bubbles = glass.bubbles.map(({ x, z }) => `${x.toFixed(3)},${z.toFixed(3)}`).join(' ');
    counter.dataset.phase = phase;
    counter.dataset.lost = String(glass.lost);
  }

  const onPointerDown = (event: PointerEvent) => {
    if (finger >= 0 || phase !== 'play') return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    finger = event.pointerId;
    start.x = event.clientX;
    start.y = event.clientY;
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    let [x, y] = [(event.clientX - start.x) / REACH, (event.clientY - start.y) / REACH];
    const far = Math.hypot(x, y);
    if (far > 1) {
      // Chi trascina troppo lontano si porta dietro il punto di partenza: per tornare indietro basta poco.
      [x, y] = [x / far, y / far];
      start.x = event.clientX - x * REACH;
      start.y = event.clientY - y * REACH;
    }
    wanted.x = x;
    wanted.z = y;
    moved ||= far > 0.3;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = -1;
    wanted.x = wanted.z = 0;
  };
  const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  const steer = () => {
    const on = (key: string) => (pressed.has(key) ? 1 : 0);
    wanted.x = on('ArrowRight') - on('ArrowLeft');
    wanted.z = on('ArrowDown') - on('ArrowUp');
    moved ||= pressed.size > 0;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!arrows.includes(event.code)) return;
    event.preventDefault();
    pressed.add(event.code);
    steer();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (pressed.delete(event.code)) steer();
  };
  const onBlur = () => {
    pressed.clear();
    wanted.x = wanted.z = 0;
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  host.addEventListener('blur', onBlur);

  function react(): void {
    quiet = Math.max(0, quiet);
    if (news.bump > 0.16 && !quiet) {
      tone(150 + news.bump * 160, 0.05);
      quiet = 0.18;
    }
    if (news.merged) {
      tone(523, 0.1);
      tone(784, 0.22);
      say('joined');
    }
    if (!news.lost) return;
    fresh = 0;
    if (glass.lost > level.spare) {
      phase = 'lost';
      ending = ENDING;
      say('empty');
    } else {
      sound('try-again');
      say('gone');
    }
  }

  function animate(delta: number): void {
    time += delta;
    fresh = Math.min(1, fresh + delta * 2.2);
    scene.fit();
    scene.pose(glass, tilt, fresh, phase === 'won' || (phase === 'end' && done(glass)), time);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot: (gesture) => (gesture === 'watch' ? scene.ring(spotAt) : scene.bubble(glass, spotAt)),
    update(delta) {
      if (!advised) say(`first.${context.level + 1}`);
      const play = phase === 'play';
      const quick = Math.min(1, delta * 8);
      tilt.x += ((play ? wanted.x : 0) - tilt.x) * quick;
      tilt.z += ((play ? wanted.z : 0) - tilt.z) * quick;
      if (play) {
        if (moved) played += delta;
        quiet -= delta;
        const before = glass.held;
        flow(glass, tilt, delta, news);
        react();
        if (glass.held > 0.12 && glass.held > before) say('still');
        if (phase === 'play' && done(glass)) {
          phase = 'won';
          ending = ENDING;
          sound('success');
          say('done');
        }
      }
      write();
      animate(delta);
      if (phase !== 'won' && phase !== 'lost') return;
      ending -= delta;
      if (ending > 0) return;
      const won = phase === 'won';
      phase = 'end';
      finish({
        won,
        score: Math.max(1, Math.round(played)),
        line: t(won ? `mg-bubble.line.${context.level + 1}` : 'mg-bubble.retry'),
      });
    },
    after: animate,
    dispose() {
      host.classList.remove('bo-surface');
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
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
