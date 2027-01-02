// «Gira il mondo finché i due cerchi combaciano: sarà un ponte.» Ciò che da qui si vede unito, da un altro punto è lontano.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { closeness, gameAt, LEVELS, rotate, shortest, step, TILT, WALK, worldAt, type Event } from './logic';
import { createBridgeScene } from './scene';
import './view.css';

/** Secondi: lo scatto dei due capi, il finale che mostra il trucco. */
const JOIN = 0.35;
const ENDING = 2.6;
/** Radianti al secondo con le frecce, e con Maiusc. */
const SPEED = { fast: 1.1, slow: 0.35 };
/** Le note di «acqua, fuoco»: salgono avvicinandosi. */
const NOTES = [262, 294, 330, 392, 440, 523];

const create: ShellFactory = (context) => {
  const { level, calm, seed, reducedMotion, host, canvas, t, sound, tone, hint, finish } = context;
  const rules = LEVELS[level]!;
  const world = worldAt(rules, seed);
  const game = gameAt(world);
  const scene = createBridgeScene(context, world);
  scene.light(0);

  const board = make('p', 'ps-board');
  host.append(board);

  let phase: 'search' | 'join' | 'walk' | 'end' = 'search';
  let since = 0;
  let time = 0;
  let outcome: Event = 'none';
  let dragging = -1;
  let lastX = 0;
  let lastY = 0;
  let idle = 0;
  let touched = false;
  let note = 0;
  let written = '';
  let advised = '';
  const slide = { turn: 0, tilt: 0 };
  const held = new Set<string>();
  const spotAt = new THREE.Vector3();

  const advise = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-bridge.${what}`));
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || dragging >= 0 || (event.target as Element).closest('button')) return;
    dragging = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    slide.turn = slide.tilt = 0;
    host.setPointerCapture(event.pointerId);
    host.dataset.drag = 'true';
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== dragging) return;
    const gain = Math.max(0.0042, Math.min(0.008, 4 / canvas.clientWidth));
    const turn = (event.clientX - lastX) * gain;
    const tilt = (event.clientY - lastY) * gain;
    lastX = event.clientX;
    lastY = event.clientY;
    if (phase !== 'search') return;
    touched = true;
    rotate(game, rules, turn, tilt);
    slide.turn = turn;
    slide.tilt = tilt;
    idle = 0;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== dragging) return;
    dragging = -1;
    delete host.dataset.drag;
    // Chi si era fermato prima di lasciare vuole stare fermo.
    if (reducedMotion || idle > 0.08) slide.turn = slide.tilt = 0;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Shift') held.add('Shift');
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    held.add(event.key);
    touched = true;
  };
  const onKeyUp = (event: KeyboardEvent) => held.delete(event.key);
  const onBlur = () => held.clear();
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function steer(elapsed: number): void {
    const axis = (plus: string, minus: string) => Number(held.has(plus)) - Number(held.has(minus));
    const turn = axis('ArrowRight', 'ArrowLeft');
    const tilt = axis('ArrowDown', 'ArrowUp');
    if (turn || tilt) {
      const speed = (held.has('Shift') ? SPEED.slow : SPEED.fast) * elapsed;
      rotate(game, rules, turn * speed, tilt * speed);
      idle = 0;
      return;
    }
    idle += elapsed;
    if (dragging >= 0) return;
    // Un poco di slancio, che si spegne subito.
    if (Math.abs(slide.turn) + Math.abs(slide.tilt) < 0.0008) return;
    rotate(game, rules, slide.turn, slide.tilt);
    const fade = Math.exp(-elapsed * 9);
    slide.turn *= fade;
    slide.tilt *= fade;
  }

  function write(): void {
    const done = Math.min(game.bridge, world.bridges.length);
    const left = rules.limit === null || calm ? null : Math.max(0, Math.ceil(rules.limit - game.time));
    const text =
      t('mg-bridge.count', { n: done, of: world.bridges.length }) +
      (left === null ? '' : `\n${t('mg-bridge.lamp', { n: left })}`);
    if (text !== written) board.textContent = written = text;
    board.dataset.low = String(left !== null && left <= 10);
    board.dataset.near = String(Math.round(closeness(game, world) * 100));
  }

  function search(elapsed: number): void {
    steer(elapsed);
    const event = step(game, world, rules, elapsed, { calm, free: dragging < 0 && idle > 0.12 });
    const near = closeness(game, world);
    const now = Math.floor(near * NOTES.length * 0.999);
    if (now > note) tone(NOTES[now]!, 0.09);
    note = now;
    if (event === 'joined') {
      phase = 'join';
      since = 0;
      note = 0;
      slide.turn = slide.tilt = 0;
      sound('part-place');
      tone(784, 0.25);
      advise('joined');
    } else if (event === 'late') {
      outcome = 'late';
      phase = 'end';
      since = 0;
      sound('try-again');
    } else if (event === 'fooled') {
      tone(180, 0.2);
      advise('fooled');
    } else if (!touched) advise('start');
    else if (near > 0.68) advise('near');
    else if (!game.fooled) advise(rules.tilt ? 'tilt' : 'far');
  }

  function cross(elapsed: number): void {
    const bridge = world.bridges[game.bridge]!;
    // Lo scatto: il mondo si mette esattamente dal punto giusto, e da lì il robottino passa.
    const pull = 1 - Math.exp(-elapsed * 14);
    game.view.turn += shortest(game.view.turn, bridge.view.turn) * pull;
    game.view.tilt += (bridge.view.tilt - game.view.tilt) * pull;
    if (phase === 'join') {
      if (since < JOIN) return;
      phase = 'walk';
      since = 0;
    }
    const part = Math.min(1, since / WALK);
    scene.walk(game.bridge, part);
    if (part < 1) return;
    game.bridge++;
    since = 0;
    if (game.bridge === world.bridges.length) {
      outcome = 'joined';
      phase = 'end';
      sound('part-place');
      tone(1047, 0.5);
      advise('home');
    } else {
      phase = 'search';
      scene.light(game.bridge);
      advise('next');
    }
    scene.aim(game.bridge);
  }

  let ended = false;
  /** Il finale: il mondo gira da solo, e si vede quanto erano lontani i pezzi. */
  function reveal(elapsed: number): void {
    if (reducedMotion) return;
    game.view.turn += elapsed * Math.min(0.55, since * 0.5);
    game.view.tilt += (TILT.still - game.view.tilt) * Math.min(1, elapsed);
  }

  function draw(elapsed: number): void {
    const won = phase === 'end' && outcome === 'joined';
    if (phase === 'search' || phase === 'end')
      scene.stand(game.bridge, world.bridges[game.bridge]?.view ?? null, time, won);
    else if (phase === 'join') scene.stand(game.bridge, world.bridges[game.bridge]!.view, time, false);
    scene.turn(game.view, elapsed);
    const burst = phase === 'join' ? Math.min(1, since / JOIN) : 0;
    const shown = phase === 'search' || phase === 'join' ? game.bridge : world.bridges.length;
    scene.hoops(shown, closeness(game, world), reducedMotion ? 0 : time, game.fooled > 0, burst);
  }

  write();
  draw(1);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot: (gesture) =>
      phase === 'search' ? scene.spot(game.bridge, gesture === 'watch' ? 'to' : 'from', spotAt) : null,
    update(delta) {
      const elapsed = Math.min(delta, 0.1);
      time += elapsed;
      since += elapsed;
      if (phase === 'search') search(elapsed);
      else if (phase === 'end') reveal(elapsed);
      else cross(elapsed);
      draw(elapsed);
      write();
      if (phase !== 'end' || ended || since < (outcome === 'joined' ? ENDING : 1.2)) return;
      ended = true;
      const won = outcome === 'joined';
      const why = won ? 'won' : game.traps && closeness(game, world) < 0.6 ? 'iron' : 'late';
      finish({ won, score: won ? Math.round(game.time) : 0, line: t(`mg-bridge.line.${why}`) });
    },
    after(delta) {
      time += delta;
      since += delta;
      reveal(delta);
      draw(delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      scene.dispose();
    },
  };
};

export default create;
