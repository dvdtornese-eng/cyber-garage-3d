// «Alza le palette e accendi tutte le lampadine con la pallina.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { LEVELS, done, lit, lost, run, setUp, type Hit } from './logic';
import { createFlipperScene } from './scene';
import './view.css';

const ENDING = 1.9;
/** Le note delle lampadine: salgono, così si sente che manca poco. */
const SCALE = [392, 440, 494, 587, 659, 784, 880, 988];

const create: ShellFactory = (context) => {
  const { host, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const state = setUp(level, seeded(context.seed));
  const scene = createFlipperScene(context, level);
  const few = level.balls < 99;

  const counter = make('p', 'fl-count');
  host.append(counter);
  host.classList.add('fl-surface');

  const news: Hit[] = [];
  const up: [boolean, boolean] = [false, false];
  const keys = new Set<string>();
  const fingers = new Map<number, number>();
  const spotAt = new THREE.Vector3();
  let time = 0;
  let quiet = 0;
  let advised = '';
  let written = '';
  let phase: 'play' | 'won' | 'lost' | 'end' = 'play';
  let ending = 0;
  let party = 0;
  let inPlay = 0;

  const say = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-flip.${what}`));
  };
  const lift = () => {
    const before = [...up];
    const held = [...fingers.values()];
    up[0] = keys.has('ArrowLeft') || keys.has('Space') || held.includes(0);
    up[1] = keys.has('ArrowRight') || keys.has('Space') || held.includes(1);
    if (phase === 'play' && up.some((on, side) => on && !before[side])) tone(130, 0.03);
  };
  function write(): void {
    const text = t('mg-flip.lit', { n: lit(state), of: level.bulbs.length });
    if (text !== written) counter.textContent = written = text;
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.balls = state.balls
      .map(({ x, y, vx, vy }) => [x, y, vx, vy].map((n) => n.toFixed(2)).join(','))
      .join(' ');
    counter.dataset.left = String(state.left);
    counter.dataset.up = up.map(Number).join('');
    counter.dataset.phase = phase;
  }

  const onPointerDown = (event: PointerEvent) => {
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    const box = context.canvas.getBoundingClientRect();
    fingers.set(event.pointerId, event.clientX < box.left + box.width / 2 ? 0 : 1);
    lift();
  };
  const onPointerUp = (event: PointerEvent) => {
    if (fingers.delete(event.pointerId)) lift();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
    lift();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (keys.delete(event.code)) lift();
  };
  const onBlur = () => {
    keys.clear();
    lift();
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  host.addEventListener('blur', onBlur);

  function react(): void {
    for (const { kind, at, force } of news) {
      if (kind === 'bulb') {
        scene.knock('bulb', at, 0);
        tone(SCALE[Math.min(SCALE.length - 1, lit(state))]!, 0.22);
        if (lit(state) === level.bulbs.length - 1) say('last');
      } else if (kind === 'gear') {
        scene.knock('gear', at, 0);
        tone(262, 0.09);
      } else if (kind === 'band') {
        scene.knock('band', 0, state.balls[0]?.x ?? 7);
        tone(165, 0.16);
        say('saved');
      } else if (quiet <= 0 && force > 2.5) {
        tone(kind === 'flipper' ? 196 : 98 + force * 5, 0.035);
        quiet = 0.09;
      }
    }
    const now = state.balls.length;
    if (now < inPlay && !done(state)) {
      tone(147, 0.3);
      if (!lost(state)) say(now ? 'one' : 'fell');
    } else if (now > inPlay && advised !== 'last') say(`first.${context.level + 1}`);
    inPlay = now;
  }

  function animate(delta: number): void {
    time += delta;
    scene.fit();
    scene.pose(state, up, party, time, delta);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot: (gesture) =>
      gesture === 'watch'
        ? scene.lamp(0, spotAt)
        : scene.button((state.balls[0]?.x ?? 0) > 7 ? 1 : 0, spotAt),
    update(delta) {
      if (!advised) say(`first.${context.level + 1}`);
      quiet -= delta;
      if (phase === 'play') {
        run(state, up, delta, news);
        react();
        if (done(state)) {
          phase = 'won';
          ending = ENDING;
          party = 1;
          sound('success');
          say('done');
        } else if (few && lost(state)) {
          phase = 'lost';
          ending = ENDING * 0.6;
          say('empty');
        }
        // A lampadine accese la pallina continua a rotolare, sotto le luci della festa.
      } else if (phase === 'won') run(state, up, delta, news);
      write();
      animate(delta);
      if (phase !== 'won' && phase !== 'lost') return;
      ending -= delta;
      if (ending > 0) return;
      const won = phase === 'won';
      phase = 'end';
      finish({
        won,
        score: Math.max(1, Math.round(state.time)),
        line: t(won ? `mg-flip.line.${context.level + 1}` : 'mg-flip.retry'),
      });
    },
    after: animate,
    dispose() {
      host.classList.remove('fl-surface');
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
