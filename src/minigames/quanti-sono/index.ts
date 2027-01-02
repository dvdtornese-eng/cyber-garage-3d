// «La cassa si apre per un attimo: quanti pezzi c'erano?»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { LEVELS, average, crateOf, markOf, missBy } from './logic';
import { createCrateScene } from './scene';
import './view.css';

const FAR = 3;
const TIMES = { in: 0.9, open: 0.35, shut: 0.28, show: 2, out: 0.6 };
/** Pezzi messi in fila al secondo: con tante cose si va più svelti, così il conto non annoia. */
const pace = (count: number) => Math.max(14, count / 1.9);

type Phase = 'in' | 'open' | 'look' | 'shut' | 'guess' | 'reopen' | 'count' | 'show' | 'out' | 'end';

const create: ShellFactory = (context) => {
  const { seed, host, canvas, t, sound, tone, hint, finish, reducedMotion } = context;
  const level = LEVELS[context.level]!;
  const random = seeded(seed);
  const crates = Array.from({ length: level.crates }, () => crateOf(level, random));
  const scene = createCrateScene(context, level);

  const counter = make('p', 'qs-count');
  host.append(counter);
  host.classList.add('qs-surface');

  /** Quanti pixel di trascinamento valgono un numero. */
  const step = level.top > 60 ? 7 : 9;
  const misses: number[] = [];
  let index = 0;
  let phase: Phase = 'in';
  let clock = 0;
  let time = 0;
  let value = 0;
  let shown = 0;
  let touched = false;
  let press = 0;
  let tens = 0;
  let finger = -1;
  let onButton = false;
  let lastX = 0;
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();
  const now = {
    shift: -FAR,
    shut: 1,
    value: 0,
    sorted: 0,
    press: 0,
    ready: false,
    time: 0,
    crate: crates[0]!,
  };

  function write(): void {
    counter.textContent = t('mg-many.crate', { n: Math.min(index + 1, level.crates), of: level.crates });
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.phase = phase;
    counter.dataset.count = String(crates[index]?.count ?? '');
    counter.dataset.value = String(Math.round(value));
  }
  function go(next: Phase): void {
    phase = next;
    clock = 0;
    write();
  }
  function move(by: number): void {
    const before = Math.round(value);
    value = Math.max(0, Math.min(level.top, value + by));
    touched = true;
    if (Math.round(value) === before) return;
    tone(1250, 0.012);
    write();
  }
  function confirm(): void {
    if (phase !== 'guess' || !touched || Math.round(value) < 1) return;
    value = Math.round(value);
    press = 1;
    finger = -1;
    sound('ui-select');
    sound('door');
    go('reopen');
  }

  const locate = (event: PointerEvent): boolean => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    return scene.pressed(pointer);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (phase !== 'guess' || finger >= 0) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    finger = event.pointerId;
    lastX = event.clientX;
    onButton = locate(event);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId === finger && phase === 'guess') {
      // Il metro segue il dito: tirandolo a sinistra arrivano i numeri più grandi.
      if (!onButton) move((lastX - event.clientX) / step);
      lastX = event.clientX;
    } else if (event.pointerType === 'mouse' && finger < 0)
      host.style.cursor = phase !== 'guess' ? '' : locate(event) ? 'pointer' : 'ew-resize';
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = -1;
    value = Math.round(value);
    if (onButton && locate(event)) confirm();
  };
  const onWheel = (event: WheelEvent) => {
    if (phase !== 'guess') return;
    event.preventDefault();
    move(event.deltaY + event.deltaX > 0 ? 1 : -1);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 5, ArrowDown: -5 }[event.code];
    const ok = event.code === 'Space' || event.code === 'Enter';
    if (!by && !ok) return;
    event.preventDefault();
    if (phase !== 'guess') return;
    if (by) move(by);
    else if (!event.repeat) confirm();
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('wheel', onWheel, { passive: false });
  host.addEventListener('keydown', onKeyDown);

  /** La cassa è contata: si accende la lampada e si dice di quanto si è sbagliato. */
  function judge(): void {
    const { count } = crates[index]!;
    const guess = Math.round(value);
    const miss = missBy(count, guess);
    misses.push(miss);
    scene.mark(index, markOf(miss));
    sound(miss <= 10 ? 'success' : miss <= 30 ? 'led-on' : 'try-again');
    hint(t(miss ? (guess < count ? 'mg-many.less' : 'mg-many.more') : 'mg-many.exact', { n: count, guess }));
  }

  function advance(delta: number): void {
    clock += delta;
    const ease = (long: number) => {
      const part = Math.min(1, clock / (reducedMotion ? long * 0.4 : long));
      return part * part * (3 - 2 * part);
    };
    const { count } = crates[Math.min(index, crates.length - 1)]!;
    switch (phase) {
      case 'in': {
        const part = ease(TIMES.in);
        now.shift = -FAR * (1 - part);
        if (part < 1) break;
        if (index) hint(t('mg-many.watch'));
        // La prima volta si lascia il tempo di leggere che cosa si deve fare.
        if (clock < (index ? TIMES.in + 0.5 : TIMES.in + 1.7)) break;
        sound('door');
        go('open');
        break;
      }
      case 'open':
        now.shut = 1 - ease(TIMES.open);
        if (!now.shut) go('look');
        break;
      case 'look':
        if (clock < level.look) break;
        sound('door');
        go('shut');
        break;
      case 'shut':
        now.shut = ease(TIMES.shut);
        if (now.shut < 1) break;
        hint(t('mg-many.ask'));
        go('guess');
        break;
      case 'reopen':
        now.shut = 1 - ease(TIMES.open);
        if (now.shut) break;
        tens = 0;
        go('count');
        break;
      case 'count': {
        now.sorted = Math.min(count, now.sorted + delta * pace(count));
        const done = Math.floor(now.sorted / 10);
        if (done > tens) tone(440 + done * 70, 0.12);
        tens = done;
        if (now.sorted < count) break;
        judge();
        go('show');
        break;
      }
      case 'show':
        if (clock < TIMES.show) break;
        if (index + 1 < level.crates) go('out');
        else {
          go('end');
          const mean = average(misses);
          const won = mean <= level.limit;
          finish({
            won,
            score: mean,
            line: won
              ? t(`mg-many.line.${context.level + 1}`)
              : t('mg-many.lost', { n: mean, of: level.limit }),
          });
        }
        break;
      case 'out': {
        const part = ease(TIMES.out);
        now.shift = FAR * part;
        if (part < 1) break;
        index += 1;
        Object.assign(now, { shift: -FAR, shut: 1, sorted: 0, crate: crates[index]! });
        value = 0;
        touched = false;
        go('in');
        break;
      }
    }
  }

  function animate(delta: number): void {
    time += delta;
    press = Math.max(0, press - delta * 3);
    shown += (value - shown) * Math.min(1, delta * 18);
    now.value = shown;
    now.press = press;
    now.ready = phase === 'guess' && touched && value >= 1;
    now.time = time;
    const counting = phase === 'count' || phase === 'show' || phase === 'out' || phase === 'end';
    if (counting) scene.write(String(Math.floor(now.sorted)), '#b8ff3a');
    else scene.write(touched ? String(Math.round(value)) : '?', '#ffb648');
    scene.fit();
    scene.pose(now);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      if (gesture === 'watch') return scene.inside(spotAt);
      return gesture === 'drag' ? scene.tape(spotAt) : scene.button(spotAt);
    },
    update(delta) {
      if (!time || (phase === 'in' && !index && clock === 0)) hint(t(`mg-many.first.${context.level + 1}`));
      advance(delta);
      animate(delta);
    },
    after: animate,
    dispose() {
      host.classList.remove('qs-surface');
      host.style.cursor = '';
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('wheel', onWheel);
      host.removeEventListener('keydown', onKeyDown);
      scene.dispose();
    },
  };
};

export default create;
