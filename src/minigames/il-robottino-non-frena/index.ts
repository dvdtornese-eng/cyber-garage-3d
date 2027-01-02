// «Mandalo dove vuoi: si ferma solo contro qualcosa. Deve fermarsi sulla ricarica.»

import * as THREE from 'three';
import { key, make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { ROOMS, STEPS, docked, floorOf, slide, solve, track, turned, type Slide, type Way } from './logic';
import { createSlideScene } from './scene';
import './view.css';

/** Caselle al secondo. */
const SPEED = 8.5;
const ENDING = 1.7;
/** Quante mosse oltre la strada più corta prima di dare un consiglio. */
const PATIENCE = 6;
const KEYS: Readonly<Record<string, Way>> = {
  ArrowUp: 0,
  KeyW: 0,
  ArrowRight: 1,
  KeyD: 1,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 3,
  KeyA: 3,
};
/** Da un trascinamento più corto di così, in pixel, conta il punto toccato. */
const SWIPE = 26;

const create: ShellFactory = (context) => {
  const { seed, reducedMotion, host, canvas, t, sound, tone, hint, finish } = context;
  const random = seeded(seed);
  const rooms = ROOMS[context.level]!;
  const floor = floorOf(turned(rooms[Math.floor(random() * rooms.length)]!, random() < 0.5, random() < 0.5));
  const { wide } = floor;
  const scene = createSlideScene(context, floor);
  const best = solve(floor)!.length;

  const counter = make('p', 'rf-count');
  const again = key(t('mg-slide.again'), 'again', () => restart(), 'cg-btn rf-again');
  host.append(counter, again);
  host.classList.add('rf-surface');

  let at = floor.start;
  let battery = false;
  let moves = 0;
  let since = 0;
  let time = 0;
  let ending = 0;
  let ended = false;
  let advised = '';
  let yaw = 0;
  let lean = 0;

  let move: Slide | null = null;
  let line: [number, number][] = [];
  let long = 0;
  let gone = 0;
  let aim: Way | null = null;
  let shown: [number, number][] | null = null;
  let advice: [number, number][] | null = null;
  const here = { x: at % wide, y: Math.floor(at / wide) };
  const over = { x: 0, y: 0 };
  const press = { id: -1, x: 0, y: 0 };
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  const say = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-slide.${what}`));
  };
  function write(): void {
    counter.textContent = t('mg-slide.count', { n: moves, best });
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.at = String(at);
    counter.dataset.moves = String(moves);
    counter.dataset.next = String(solve(floor, at, battery)?.[0] ?? '');
    again.style.visibility = moves && !ending ? '' : 'hidden';
  }
  const pathOf = (way: Way) => track(floor, slide(floor, at, way, battery).path);

  function point(way: Way | null): void {
    if (way === aim) return;
    aim = way;
    shown = way === null ? null : pathOf(way);
  }
  function restart(): void {
    if (ending) return;
    move = null;
    at = floor.start;
    battery = false;
    moves = since = 0;
    here.x = at % wide;
    here.y = Math.floor(at / wide);
    aim = shown = advice = null;
    sound('reassemble');
    say('ready');
    write();
    host.focus({ preventScroll: true });
  }

  function go(way: Way): void {
    if (move || ending) return;
    const [dx, dy] = STEPS[way]!;
    yaw = Math.atan2(-dy, dx);
    aim = shown = advice = null;
    const next = slide(floor, at, way, battery);
    if (next.path.length < 2) {
      // Ha già qualcosa davanti: un colpetto, e non conta come mossa.
      lean = 0.6;
      sound('footstep');
      return say('blocked');
    }
    move = next;
    line = track(floor, next.path);
    long = 0;
    for (let i = 1; i < line.length; i++)
      long += Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]);
    gone = 0;
    moves += 1;
    since += 1;
    tone(210, 0.08);
  }

  function stop(): void {
    const { path, by, battery: has } = move!;
    move = null;
    at = path.at(-1)!;
    here.x = at % wide;
    here.y = Math.floor(at / wide);
    battery = has;
    lean = by === 'mat' ? 0.45 : 1;
    sound(by === 'mat' ? 'footstep' : 'part-place');
    tone(by === 'mat' ? 150 : 92, 0.14);
    if (docked(floor, at, battery)) {
      ending = ENDING;
      say('done');
      [523, 659, 784].forEach((hz, i) => tone(hz, 0.25 + i * 0.12));
      return write();
    }
    if (at === floor.goal) say('empty');
    else if (path.includes(floor.goal)) say('over');
    else if (since > best + PATIENCE) {
      since = best;
      const next = solve(floor, at, battery)?.[0];
      if (next !== undefined) advice = pathOf(next);
      say('help');
    } else say(by);
    write();
  }

  const measure = (event: PointerEvent): Way | null => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    const pulled =
      press.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > SWIPE;
    let dx: number;
    let dy: number;
    if (pulled) [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
    else if (scene.at(pointer, over)) [dx, dy] = [over.x - here.x, over.y - here.y];
    else return null;
    if (!pulled && Math.hypot(dx, dy) < 0.45) return null;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
  };
  const onPointerDown = (event: PointerEvent) => {
    if (ending || move || press.id >= 0 || (event.target as Element).closest('button')) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    Object.assign(press, { id: event.pointerId, x: event.clientX, y: event.clientY });
    point(measure(event));
  };
  const onPointerMove = (event: PointerEvent) => {
    if (ending || move || (event.pointerId !== press.id && event.pointerType !== 'mouse')) return;
    point((event.target as Element).closest('button') ? null : measure(event));
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== press.id) return;
    const way = event.type === 'pointerup' ? measure(event) : null;
    press.id = -1;
    point(null);
    if (way !== null) go(way);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const way = KEYS[event.code];
    if (way === undefined && event.code !== 'KeyR') return;
    event.preventDefault();
    if (way === undefined) restart();
    else if (!event.repeat) go(way);
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);

  let taken = false;
  function animate(delta: number): void {
    time += delta;
    scene.fit();
    let speed = 0;
    if (move) {
      // Parte in un attimo e non rallenta mai: si ferma e basta. Il tappeto, invece, lo frena.
      const soft = move.by === 'mat' ? Math.min(1, 0.25 + (long - gone) * 0.9) : 1;
      speed = SPEED * Math.min(1, 0.35 + gone * 1.4) * soft * (reducedMotion ? 0.7 : 1);
      gone += speed * delta;
      if (gone >= long) stop();
      else {
        let left = gone;
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1]!;
          const b = line[i]!;
          const part = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (left > part) {
            left -= part;
            continue;
          }
          here.x = a[0] + ((b[0] - a[0]) * left) / part;
          here.y = a[1] + ((b[1] - a[1]) * left) / part;
          yaw = Math.atan2(a[1] - b[1], b[0] - a[0]);
          break;
        }
        if (!taken && move.battery && !battery) {
          const [bx, by] = [floor.battery % wide, Math.floor(floor.battery / wide)];
          if (Math.hypot(here.x - bx, here.y - by) < 0.5) {
            taken = true;
            sound('part-pick');
            tone(660, 0.2);
          }
        }
      }
    }
    if (!move) taken = battery;
    lean *= Math.exp(-delta * 9);
    scene.pose(here.x, here.y, yaw, speed, reducedMotion ? 0 : lean, delta, time);
    scene.power(taken, taken || floor.battery < 0, ending > 0, delta, time);
    const quiet = move !== null || ending > 0;
    scene.preview(quiet ? null : (shown ?? advice), shown === null, time);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      const next = solve(floor, at, battery)?.[0];
      if (gesture === 'watch' || next === undefined)
        return scene.spot(floor.goal % wide, Math.floor(floor.goal / wide), spotAt);
      const [x, y] = pathOf(next).at(-1)!;
      return scene.spot(x, y, spotAt);
    },
    update(delta) {
      if (!advised) say(context.level === 0 ? 'first' : floor.battery < 0 ? 'ready' : 'need');
      animate(delta);
      if (!ending || ended) return;
      ending -= delta;
      if (ending > 0) return;
      ended = true;
      finish({ won: true, score: moves, line: t(`mg-slide.line.${context.level + 1}`) });
    },
    after: animate,
    dispose() {
      host.classList.remove('rf-surface');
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
