// «Aggancia i bastoncini sotto la strada e fai passare il carrello: se il ponte regge, hai vinto.»

import * as THREE from 'three';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { LEVELS, REACH, allowed, newTrial, run, same, sameRod, type Rod, type Spot } from './logic';
import { createBridgeScene } from './scene';
import './view.css';

const ENDING = 1.9;
/** Da quanto lontano si prende un foro, e da quanto lontano un bastoncino: servono al dito. */
const GRAB = 0.46;
const TOUCH = 0.16;
/** Dopo quanti ponti caduti si mostra un bastoncino che aiuta. */
const HELP = 2;
const ARROWS: Readonly<Record<string, Spot>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

const create: ShellFactory = (context) => {
  const { reducedMotion, host, canvas, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const scene = createBridgeScene(context, level, t('mg-span.bench'));
  const { grid } = scene;

  const counter = make('p', 'pz-count');
  const keys = make('div', 'pz-keys');
  const undo = key(t('mg-span.undo'), 'undo', () => remove(rods.length - 1));
  const go = key(t('mg-span.go'), 'go', () => start(), 'cg-btn cg-btn-primary');
  keys.append(undo, go);
  host.append(counter, keys);
  host.classList.add('pz-surface');

  const rods: Rod[] = [];
  let trial = newTrial(level, rods);
  let running = false;
  let left = 0;
  let falls = 0;
  /** Il pezzo che ha ceduto l'ultima volta, finché non si cambia il ponte. */
  let bad: number | null = null;
  let time = 0;
  let ending = 0;
  let ended = false;
  let advised = '';

  let from: Spot | null = null;
  let to: Spot | null = null;
  let cursor: Spot | null = null;
  /** Il foro di partenza scelto con un tocco, senza trascinare. */
  let tapped = false;
  let finger = -1;
  const free: [number, number] = [0, 0];
  /** Si sta puntando un foro troppo lontano. */
  let far = false;
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  const say = (what: string, values?: Record<string, number>) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-span.${what}`, values));
  };
  const nextAdvice = (): Rod | null =>
    level.answer.find((rod) => !rods.some((mine) => sameRod(mine, rod))) ?? null;

  function write(): void {
    counter.textContent = t('mg-span.left', { n: level.rods - rods.length });
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.rods = String(rods.length);
    counter.dataset.state = running ? trial.state : ending ? 'won' : 'build';
    keys.hidden = running || ending > 0;
    undo.style.visibility = rods.length ? '' : 'hidden';
  }
  function rebuild(): void {
    trial = newTrial(level, rods);
    bad = null;
    write();
  }
  function remove(i: number): void {
    if (i < 0 || running || ending) return;
    rods.splice(i, 1);
    from = to = null;
    sound('part-pick');
    rebuild();
  }

  function place(a: Spot, b: Spot): void {
    const rod: Rod = [a, b];
    const old = rods.findIndex((mine) => sameRod(mine, rod));
    if (old >= 0) return remove(old);
    if (!allowed(level, rods, rod)) {
      sound('try-again');
      if (rods.length >= level.rods) say('spent');
      else say(Math.hypot(a[0] - b[0], a[1] - b[1]) > REACH ? 'long' : 'road');
      return;
    }
    rods.push(rod);
    sound('part-place');
    tone(300 + rods.length * 26, 0.12);
    rebuild();
    if (falls < HELP) say(rods.length >= level.answer.length ? 'try' : 'build');
  }

  function start(): void {
    if (running || ending) return;
    from = to = cursor = null;
    trial = newTrial(level, rods);
    bad = null;
    running = true;
    left = 0;
    sound('ui-select');
    say('watch');
    write();
    host.focus({ preventScroll: true });
  }

  function arrive(): void {
    running = false;
    if (trial.state === 'crossed') {
      ending = ENDING;
      say('done');
      [523, 659, 784].forEach((hz, i) => tone(hz, 0.25 + i * 0.12));
      return write();
    }
    falls += 1;
    const broken = trial.first === null ? null : trial.links[trial.first]!;
    const where = trial.first;
    rebuild();
    bad = where;
    sound('try-again');
    if (falls >= HELP && nextAdvice()) say('help');
    else if (!broken) say('bend');
    else say(broken.rod < 0 ? 'sag' : 'weak');
  }

  const nearestHole = (at: Spot, within: number): Spot | null => {
    let found: Spot | null = null;
    let near = within;
    for (const spot of grid) {
      const far = Math.hypot(at[0] - spot[0], at[1] - spot[1]);
      if (far < near) {
        near = far;
        found = spot;
      }
    }
    return found;
  };
  const rodUnder = ([x, y]: Spot): number =>
    rods.findIndex(([a, b]) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const part = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy);
      return part > 0.2 && part < 0.8 && Math.hypot(a[0] + dx * part - x, a[1] + dy * part - y) < TOUCH;
    });
  const spotUnder = (event: PointerEvent): Spot | null => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    return scene.at(pointer);
  };
  const carry = (at: Spot) => {
    if (!from) return;
    const hole = nearestHole(at, 0.5);
    to = hole && !same(hole, from) && Math.hypot(hole[0] - from[0], hole[1] - from[1]) <= REACH ? hole : null;
    // Senza un foro a portata il bastoncino segue il dito, ma non si allunga.
    const away = Math.max(0.001, Math.hypot(at[0] - from[0], at[1] - from[1]));
    const long = Math.min(1, REACH / away);
    far = hole !== null && !to && away > REACH;
    free[0] = from[0] + (at[0] - from[0]) * long;
    free[1] = from[1] + (at[1] - from[1]) * long;
  };

  const onPointerDown = (event: PointerEvent) => {
    if (running || ending || finger >= 0 || (event.target as Element).closest('button')) return;
    const at = spotUnder(event);
    if (!at) return;
    const stick = rodUnder(at);
    const hole = nearestHole(at, stick >= 0 ? 0.24 : GRAB);
    if (!hole) {
      if (stick >= 0) remove(stick);
      else from = null;
      return;
    }
    event.preventDefault();
    host.focus({ preventScroll: true });
    cursor = null;
    if (from && tapped && !same(from, hole)) {
      // Due tocchi, uno per foro: vale come trascinare.
      place(from, hole);
      from = to = null;
      return;
    }
    host.setPointerCapture(event.pointerId);
    finger = event.pointerId;
    from = hole;
    to = null;
    tapped = far = false;
    free[0] = hole[0];
    free[1] = hole[1];
    tone(240, 0.05);
  };
  const onPointerMove = (event: PointerEvent) => {
    const at = spotUnder(event);
    if (!at) return;
    if (event.pointerId === finger) carry(at);
    else if (event.pointerType === 'mouse' && !running && !ending)
      host.style.cursor = nearestHole(at, GRAB) || rodUnder(at) >= 0 ? 'pointer' : '';
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = -1;
    if (from && to) {
      place(from, to);
      from = to = null;
    } else if (from && Math.hypot(free[0] - from[0], free[1] - from[1]) < 0.3) tapped = true;
    else {
      if (from && far) say('long');
      from = null;
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (running || ending || finger >= 0) return;
    if ((event.target as Element).closest('button')) return;
    const step = ARROWS[event.code];
    if (!step && !['Enter', 'Space', 'Backspace'].includes(event.code)) return;
    event.preventDefault();
    if (event.code === 'Space') return start();
    if (event.code === 'Backspace') {
      if (from) from = to = null;
      else remove(rods.length - 1);
      return;
    }
    if (step) {
      const now = cursor ?? from ?? grid[0]!;
      if (!cursor) cursor = now;
      else {
        // Il foro più vicino in quella direzione.
        let best: Spot | null = null;
        let near = 99;
        for (const spot of grid) {
          const ahead = (spot[0] - now[0]) * step[0] + (spot[1] - now[1]) * step[1];
          if (ahead <= 0) continue;
          const aside = Math.abs((spot[0] - now[0]) * step[1]) + Math.abs((spot[1] - now[1]) * step[0]);
          if (ahead + aside * 2.2 < near) {
            near = ahead + aside * 2.2;
            best = spot;
          }
        }
        cursor = best ?? now;
      }
      if (from) carry(cursor);
      return;
    }
    if (!cursor) cursor = grid[0]!;
    else if (!from) {
      from = cursor;
      tapped = true;
      carry(cursor);
    } else {
      if (!same(from, cursor)) place(from, cursor);
      from = to = null;
    }
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);

  const light = (spot: Spot): 'off' | 'idle' | 'near' | 'on' => {
    if (running || ending) return 'off';
    if ((from && same(from, spot)) || (cursor && same(cursor, spot))) return 'on';
    if (!from) return 'idle';
    return Math.hypot(from[0] - spot[0], from[1] - spot[1]) <= REACH && !(from[1] === 0 && spot[1] === 0)
      ? 'near'
      : 'off';
  };

  function animate(delta: number): void {
    time += delta;
    scene.fit();
    const moving = finger >= 0 || (from !== null && to !== null);
    scene.draw(moving ? from : null, to ?? free, to !== null);
    scene.advise(!running && !ending && falls >= HELP && !from ? nextAdvice() : null, time);
    scene.light(light, time);
    scene.pose(trial, running, bad, delta, time, ending > 0);
    scene.wave(reducedMotion ? 0 : time);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      if (gesture === 'click') return go;
      const next = nextAdvice() ?? level.answer[0]!;
      if (gesture === 'watch') return scene.spot([level.wide / 2, 0], spotAt);
      return scene.spot(from ? next[1] : next[0], spotAt);
    },
    update(delta) {
      if (!advised) say(context.level === 0 ? 'first' : 'ready');
      if (running) {
        const cracks = trial.links.reduce((sum, { broken }) => sum + Number(broken), 0);
        left = run(trial, left + delta);
        const now = trial.links.reduce((sum, { broken }) => sum + Number(broken), 0);
        if (now > cracks) tone(96 + Math.min(4, now) * 14, 0.22);
        if (trial.state !== 'going') arrive();
      }
      animate(delta);
      if (!ending || ended) return;
      ending -= delta;
      if (ending > 0) return;
      ended = true;
      finish({ won: true, score: rods.length, line: t(`mg-span.line.${context.level + 1}`) });
    },
    after: animate,
    dispose() {
      host.classList.remove('pz-surface');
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
