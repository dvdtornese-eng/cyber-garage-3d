// «Una di queste eliche pesa diversa: trovala con la bilancia.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { LEVELS, found, learn, puzzleOf, startDoubts, weigh, type Doubt } from './logic';
import { createBalanceScene, type Where } from './scene';
import './view.css';

const TIMES = { weigh: 1.7, back: 0.55, won: 2.4, lost: 2.2 };
/** Quanto si inclina la trave, in radianti. */
const LEAN = 0.16;
/** Quante eliche stanno su un piatto. */
const ROOM = 6;

const create: ShellFactory = (context) => {
  const { seed, host, canvas, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const puzzle = puzzleOf(level, seeded(seed));
  const scene = createBalanceScene(context, level);

  const counter = make('p', 'ed-count');
  host.append(counter);
  host.classList.add('ed-surface');

  let doubts: Doubt[] = startDoubts(level);
  const where: Where[] = doubts.map(() => 'rack');
  const flying = doubts.map(() => 0);
  const left: number[] = [];
  const right: number[] = [];
  let phase: 'play' | 'weigh' | 'back' | 'won' | 'lost' | 'end' = 'play';
  let clock = 0;
  let time = 0;
  let weighings = 0;
  let fell: -1 | 0 | 1 = 0;
  let tilt = 0;
  let speed = 0;
  let press = 0;
  let spinning = 0;
  let chosen = -1;
  let held = -1;
  let finger = -1;
  let moved = false;
  let advised = false;
  const start = { x: 0, y: 0 };
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  const say = (what: string, values?: Record<string, number>) => hint(t(`mg-prop.${what}`, values));
  const ready = () => phase === 'play' && left.length > 0 && left.length === right.length;
  function write(): void {
    counter.textContent = t('mg-prop.count', { n: weighings, best: level.best });
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.phase = phase;
    counter.dataset.weighings = String(weighings);
    counter.dataset.left = left.join(' ');
    counter.dataset.right = right.join(' ');
    counter.dataset.doubts = doubts.join(' ');
  }

  function put(i: number, to: Where): void {
    const pan = to === 'left' ? left : to === 'right' ? right : null;
    if (pan && pan.length >= ROOM && !pan.includes(i)) {
      sound('try-again');
      to = 'rack';
    }
    const before = where[i]!;
    // Chi resta sul perno scende di un posto: anche per loro il volo riparte da dove sono.
    for (const one of [...left, ...right, i]) scene.leave(one);
    for (const list of [left, right]) if (list.includes(i)) list.splice(list.indexOf(i), 1);
    if (to !== 'rack') (to === 'left' ? left : right).push(i);
    where[i] = to;
    flying[i] = 1;
    sound(to === 'rack' ? 'part-pick' : 'part-place');
    write();
    if (before === to || !advised) return;
    if (ready()) say('ready');
  }
  /** Un tocco: dal vassoio va sul piatto che ne ha meno, da un piatto torna sul vassoio. */
  const toggle = (i: number) =>
    put(i, where[i] !== 'rack' ? 'rack' : left.length <= right.length ? 'left' : 'right');

  function release(): void {
    if (phase !== 'play') return;
    if (!ready()) {
      sound('try-again');
      say(left.length + right.length ? 'same' : 'empty');
      return;
    }
    press = 1;
    weighings += 1;
    fell = weigh(puzzle, left, right);
    speed = fell ? 0 : 0.5;
    phase = 'weigh';
    clock = 0;
    sound('ui-select');
    write();
  }
  /** La trave si è fermata: si scarta ciò che non può essere, e si torna tutti sul vassoio. */
  function judge(): void {
    const before = doubts.join();
    doubts = learn(doubts, left, right, fell);
    const odd = found(doubts);
    scene.tags(doubts, odd);
    sound(odd >= 0 ? 'success' : 'led-on');
    if (odd >= 0) say('found', { n: odd + 1 });
    else if (before === doubts.join()) say('nothing');
    else if (level.lighter) say(fell ? (fell > 0 ? 'left' : 'right') : 'even');
    else say(fell ? 'arrows' : 'even');
    for (let i = 0; i < where.length; i++) {
      if (where[i] === 'rack') continue;
      scene.leave(i);
      where[i] = 'rack';
      flying[i] = 1;
    }
    left.length = right.length = 0;
    clock = 0;
    phase = odd >= 0 ? 'won' : weighings >= level.limit ? 'lost' : 'back';
    if (phase === 'lost') say('lost', { n: puzzle.odd + 1 });
    write();
  }

  const locate = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  };
  const onPointerDown = (event: PointerEvent) => {
    if (phase !== 'play' || finger >= 0) return;
    locate(event);
    const hit = scene.pick(pointer);
    if (hit === -2) return release();
    if (hit < 0) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    finger = event.pointerId;
    chosen = hit;
    moved = false;
    start.x = event.clientX;
    start.y = event.clientY;
  };
  const onPointerMove = (event: PointerEvent) => {
    locate(event);
    if (event.pointerId === finger) {
      if (!moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
      if (!moved) {
        moved = true;
        held = chosen;
        sound('part-pick');
      }
      scene.hold(pointer);
    } else if (event.pointerType === 'mouse' && finger < 0) {
      const over = phase === 'play' ? scene.pick(pointer) : -1;
      chosen = Math.max(-1, over);
      host.style.cursor = over === -1 ? '' : over === -2 ? 'pointer' : 'grab';
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = -1;
    const i = chosen;
    held = chosen = -1;
    if (phase !== 'play') return;
    if (moved) put(i, scene.drop(pointer));
    else toggle(i);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const side = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    const keys = ['Space', 'Enter'];
    if (!side && !keys.includes(event.code)) return;
    event.preventDefault();
    if (phase !== 'play' || finger >= 0) return;
    if (side) {
      chosen = chosen < 0 ? 0 : (chosen + side + level.many) % level.many;
      tone(520, 0.03);
    } else if (event.repeat) return;
    else if (event.code === 'Enter') release();
    else if (chosen >= 0) toggle(chosen);
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);

  const now = {
    tilt: 0,
    where,
    left,
    right,
    flying,
    held: -1,
    chosen: -1,
    doubts,
    odd: -1,
    ready: false,
    press: 0,
    spinning: 0,
    delta: 0,
    time: 0,
  };
  function animate(delta: number): void {
    time += delta;
    const step = Math.min(delta, 0.04);
    // Una trave vera: la spinge il peso, la frena l'aria, e dondola un poco prima di fermarsi.
    const goal = phase === 'weigh' ? fell * LEAN : 0;
    speed += ((goal - tilt) * 42 - speed * (phase === 'weigh' ? 4.2 : 9)) * step;
    tilt += speed * step;
    press = Math.max(0, press - delta * 2);
    for (let i = 0; i < flying.length; i++) flying[i] = Math.max(0, flying[i]! - delta * 2.6);
    const won = phase === 'won' || (phase === 'end' && found(doubts) >= 0);
    spinning += ((won ? 1 : 0) - spinning) * Math.min(1, delta * 2.5);
    Object.assign(now, { tilt, held, chosen, doubts, press, spinning, delta, time });
    now.odd = won ? puzzle.odd : -1;
    now.ready = ready();
    scene.fit();
    scene.pose(now);
  }

  scene.tags(doubts, -1);
  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      if (gesture === 'watch') return scene.pan(0, spotAt);
      // «Trascina» indica prima un'elica e poi il piatto che la aspetta.
      if (gesture === 'drag')
        return held >= 0
          ? scene.pan(left.length <= right.length ? 0 : 1, spotAt)
          : scene.prop(Math.max(0, where.indexOf('rack')), spotAt);
      return scene.button(spotAt);
    },
    update(delta) {
      if (!advised) {
        advised = true;
        say(`first.${context.level + 1}`);
      }
      animate(delta);
      clock += delta;
      if (phase === 'weigh' && clock > TIMES.weigh) judge();
      else if (phase === 'back' && clock > TIMES.back) {
        phase = 'play';
        write();
      } else if ((phase === 'won' && clock > TIMES.won) || (phase === 'lost' && clock > TIMES.lost)) {
        const won = phase === 'won';
        phase = 'end';
        finish({
          won,
          score: weighings,
          line: won ? t(`mg-prop.line.${context.level + 1}`) : t('mg-prop.retry', { n: puzzle.odd + 1 }),
        });
      }
    },
    after: animate,
    dispose() {
      host.classList.remove('ed-surface');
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
