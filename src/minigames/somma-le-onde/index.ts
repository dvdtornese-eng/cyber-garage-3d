// «Muovi i cursori finché la riga verde copre quella arancione.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { LEVELS, MOST, likeness, matched, puzzleOf, worst } from './logic';
import { createScopeScene } from './scene';
import './view.css';

const ENDING = 1.8;
/** Dopo quanti scatti di cursore si accende la spia di quello più lontano dal suo posto. */
const HELP = 12;
/** Col dito il cursore va più piano del dito: su uno schermo piccolo le tacche sono vicine. */
const GENTLE = 0.65;
/** La nota del generatore più lento, in hertz: gli altri suonano in proporzione. */
const NOTE = 110;

const create: ShellFactory = (context) => {
  const { seed, host, canvas, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const puzzle = puzzleOf(level, seeded(seed));
  const count = puzzle.waves.length;
  const scene = createScopeScene(context, puzzle);

  const counter = make('p', 'so-count');
  host.append(counter);
  host.classList.add('so-surface');

  const few = puzzle.answer.includes(0);
  const opening = context.level === 0 ? 'first' : puzzle.kind === 'hush' ? 'hush' : few ? 'few' : 'ready';
  const sliders = puzzle.waves.map(() => 0);
  let moves = 0;
  let clicks = 0;
  let best = 0;
  let hinted = -1;
  let lane = -1;
  let time = 0;
  let ending = 0;
  let ended = false;
  let advised = '';
  let finger = -1;
  /** Il valore quando si è preso il cursore: una presa intera vale una mossa. */
  let before = 0;
  let grip = 0;
  let from = 0;
  const under = { lane: 0, value: 0 };
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  const say = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-waves.${what}`));
  };
  function write(): void {
    const like = likeness(puzzle, sliders);
    counter.textContent = t(puzzle.kind === 'hush' ? 'mg-waves.quiet' : 'mg-waves.like', { n: like });
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.sliders = sliders.join(' ');
    counter.dataset.answer = puzzle.answer.join(' ');
    counter.dataset.lane = String(lane);
  }

  function set(at: number, value: number): void {
    const next = Math.max(-MOST, Math.min(MOST, value));
    if (next === sliders[at] || ending) return;
    sliders[at] = next;
    clicks += 1;
    if (at === hinted && next === puzzle.answer[at]) hinted = -1;
    tone(NOTE * puzzle.waves[at]!, next ? 0.16 : 0.05);
    write();
    const like = likeness(puzzle, sliders);
    if (hinted < 0 && clicks >= HELP && like < 100) {
      clicks = 0;
      hinted = worst(puzzle, sliders);
      say('help');
    } else if (hinted < 0) say(like > best ? 'closer' : next < 0 ? 'flipped' : 'farther');
    best = like;
  }
  /** La presa è finita: conta come mossa, e se tutto è a posto si è vinto. */
  function settle(at: number): void {
    if (sliders[at] !== before) {
      moves += 1;
      sound('part-place');
    }
    if (ending || !matched(puzzle, sliders)) return;
    ending = ENDING;
    lane = -1;
    hinted = -1;
    say(puzzle.kind === 'hush' ? 'hushed' : 'done');
    if (puzzle.kind === 'copy') [523, 659, 784].forEach((hz, i) => tone(hz, 0.25 + i * 0.12));
    else sound('success');
    write();
  }

  const locate = (event: PointerEvent): boolean => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    return scene.at(pointer, under);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (ending || finger >= 0 || !locate(event)) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    finger = event.pointerId;
    lane = under.lane;
    before = sliders[lane]!;
    // Chi tocca il cursore lo porta con sé; chi tocca una tacca lo fa andare lì.
    grip = Math.abs(under.value - before) < 0.9 ? before - under.value : 0;
    sound('part-pick');
    from = under.value;
    if (!grip && Math.abs(under.value) < MOST + 0.6) set(lane, Math.round(under.value));
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId === finger) {
      locate(event);
      const gain = event.pointerType === 'touch' ? GENTLE : 1;
      set(lane, Math.round(from + (under.value - from) * gain + grip));
    } else if (event.pointerType === 'mouse' && finger < 0)
      host.style.cursor = !ending && locate(event) ? 'grab' : '';
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = -1;
    const at = lane;
    lane = -1;
    settle(at);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (ending || finger >= 0) return;
    const side = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    const up = event.code === 'ArrowUp' ? 1 : event.code === 'ArrowDown' ? -1 : 0;
    if (!side && !up) return;
    event.preventDefault();
    if (side || lane < 0) {
      lane = lane < 0 ? 0 : (lane + side + count) % count;
      if (side) return write();
    }
    before = sliders[lane]!;
    set(lane, before + up);
    settle(lane);
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);

  function animate(delta: number): void {
    time += delta;
    scene.fit();
    scene.pose(sliders, lane, hinted, ending > 0 || ended, delta, time);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      if (gesture === 'watch') return scene.watch(spotAt);
      const next = worst(puzzle, sliders);
      return scene.spot(next, finger >= 0 ? puzzle.answer[next]! : sliders[next]!, spotAt);
    },
    update(delta) {
      if (!advised) say(opening);
      animate(delta);
      if (!ending || ended) return;
      ending -= delta;
      if (ending > 0) return;
      ended = true;
      finish({ won: true, score: moves, line: t(`mg-waves.line.${context.level + 1}`) });
    },
    after: animate,
    dispose() {
      host.classList.remove('so-surface');
      host.style.cursor = '';
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('keydown', onKeyDown);
      scene.dispose();
    },
  };
};

export default create;
