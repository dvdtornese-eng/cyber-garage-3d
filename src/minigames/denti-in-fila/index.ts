// «Aggancia le ruote dal motore al carico: il carico sale se l'ultima gira come la freccia.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { BOARDS, mirrored } from './boards';
import { KINDS, TALL, WIDE, contact, fixedOf, judge, settle, type Gear, type Spot } from './logic';
import { createGearScene, type Piece } from './scene';
import './view.css';

const ENDING = 2.3;
/** Un giro del motore piccolo, in radianti al secondo; la ruota media gira più piano. */
const SPEED = 2.1;
/** Da quanto lontano si prende una ruota, oltre al suo bordo: serve al dito. */
const GRAB = 0.7;
const HELD = 0.09;
const ARROWS: Readonly<Record<string, Spot>> = {
  ArrowLeft: [-0.5, 0],
  ArrowRight: [0.5, 0],
  ArrowUp: [0, 0.5],
  ArrowDown: [0, -0.5],
};

const create: ShellFactory = (context) => {
  const { level, seed, reducedMotion, host, canvas, t, sound, tone, hint, finish } = context;
  const random = seeded(seed);
  const choices = BOARDS[level]!;
  const board = mirrored(choices[Math.floor(random() * choices.length)]!, random() < 0.5, random() < 0.5);
  const fixed = fixedOf(board);
  const scene = createGearScene(context, board, KINDS, t('mg-gears.panel'));
  const { pieces } = scene;

  const counter = make('p', 'df-board');
  host.append(counter);
  host.classList.add('df-surface');

  /** Le ruote sul pannello, nell'ordine in cui sono arrivate, e dove. */
  const placed: Piece[] = [];
  const spots = new Map<Piece, Spot>();
  let gears: Gear[] = [...fixed];
  let state = judge(board, []);
  let moves = 0;
  let motor = 0;
  let time = 0;
  let ending = 0;
  let ended = false;
  let advised = '';
  let written = '';

  let held: Piece | null = null;
  let heldAt: Spot = [0, 0];
  /** Da dove è stata presa: lasciarla lì non conta come mossa. */
  let origin: Spot | null = null;
  let target: Spot | null = null;
  let chosen = -1;
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  const say = (what: string) => {
    if (what === advised) return;
    advised = what;
    hint(t(`mg-gears.${what}`));
  };
  const placeOf = (piece: Piece): Spot => spots.get(piece) ?? piece.home;
  const sizeOf = (piece: Piece) => (spots.has(piece) ? 1 : piece.scale);
  const gearOf = new Map<Piece, Gear>();

  function write(): void {
    const text = t('mg-gears.moves', { n: moves });
    if (text !== written) counter.textContent = written = text;
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.loads = state.loads.join(' ');
    counter.dataset.jam = String(state.train.jam !== null);
  }

  function rebuild(): void {
    gearOf.clear();
    for (const piece of placed) gearOf.set(piece, { at: spots.get(piece)!, radii: piece.radii });
    gears = [...fixed, ...gearOf.values()];
    state = judge(board, [...gearOf.values()]);
    write();
  }

  function advise(): void {
    const { train, loads } = state;
    if (train.jam) return say('jam');
    if (loads.includes('heavy')) return say('heavy');
    if (loads.includes('back')) return say('back');
    if (loads.includes('up')) return say('one');
    say(train.order.length > 1 ? 'more' : 'touch');
  }

  function take(piece: Piece): void {
    held = piece;
    origin = spots.get(piece) ?? null;
    heldAt = placeOf(piece);
    target = origin;
    if (origin) {
      placed.splice(placed.indexOf(piece), 1);
      spots.delete(piece);
      rebuild();
    }
    sound('part-pick');
  }

  function carry(at: Spot): void {
    if (!held) return;
    heldAt = at;
    const inPanel = at[0] < WIDE + 1.6;
    target = inPanel ? settle(at, held.radii, gears, board.bolts) : null;
    const meshed =
      !!target && gears.some((gear) => contact({ at: target!, radii: held!.radii }, gear).mesh !== null);
    scene.aim(inPanel ? (target ?? at) : null, Math.max(...held.radii), meshed, target !== null);
  }

  function drop(): void {
    if (!held) return;
    const piece = held;
    held = null;
    scene.aim(null, 1, false, false);
    if (!target) {
      // Fuori dal pannello torna a posto da sola; sopra un'altra ruota lo si dice.
      if (heldAt[0] < WIDE + 1.6) {
        say('full');
        sound('try-again');
      }
      return;
    }
    spots.set(piece, target);
    placed.push(piece);
    if (!origin || Math.hypot(origin[0] - target[0], origin[1] - target[1]) > 0.1) moves += 1;
    const before = state.train.order.length;
    rebuild();
    sound('part-place');
    if (state.train.jam) tone(110, 0.35);
    else if (state.train.order.length > before) tone(280 + state.train.order.length * 70, 0.16);
    if (!state.done) return advise();
    ending = ENDING;
    chosen = -1;
    scene.choose(null, heldAt, 1);
    say('up');
    [523, 659, 784].forEach((hz, i) => tone(hz, 0.25 + i * 0.12));
  }

  const spotUnder = (event: PointerEvent): Spot | null => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    return scene.at(pointer);
  };
  const nearest = (at: Spot): Piece | null => {
    let found: Piece | null = null;
    let near = GRAB;
    for (const piece of pieces) {
      const [x, y] = placeOf(piece);
      const off = Math.hypot(at[0] - x, at[1] - y) - Math.max(...piece.radii) * sizeOf(piece);
      if (off < near) {
        near = off;
        found = piece;
      }
    }
    return found;
  };

  let finger = -1;
  /** La presa: dove si è toccata la ruota rispetto al suo centro. */
  let grip: Spot = [0, 0];
  const onPointerDown = (event: PointerEvent) => {
    if (ending || held || (event.target as Element).closest('button')) return;
    const at = spotUnder(event);
    const piece = at && nearest(at);
    if (!at || !piece) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    finger = event.pointerId;
    chosen = -1;
    scene.choose(null, at, 1);
    const [x, y] = placeOf(piece);
    grip = spots.has(piece) ? [x - at[0], y - at[1]] : [0, 0];
    take(piece);
    carry([at[0] + grip[0], at[1] + grip[1]]);
  };
  const onPointerMove = (event: PointerEvent) => {
    const at = spotUnder(event);
    if (!at) return;
    if (held && event.pointerId === finger) carry([at[0] + grip[0], at[1] + grip[1]]);
    else if (!held && event.pointerType === 'mouse') host.style.cursor = !ending && nearest(at) ? 'grab' : '';
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = -1;
    drop();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (ending || finger >= 0) return;
    const step = ARROWS[event.code];
    const act = event.code === 'Enter' || event.code === 'Space';
    if (!step && !act && event.code !== 'Backspace') return;
    if ((event.target as Element).closest('button')) return;
    event.preventDefault();
    if (held) {
      if (step) {
        // Il passo parte da dove la calamita l'ha messa, così non resta incollata.
        const from: Spot =
          target && Math.hypot(target[0] - heldAt[0], target[1] - heldAt[1]) > 1.2 ? target : heldAt;
        carry([
          Math.min(WIDE, Math.max(0, from[0] + step[0])),
          Math.min(TALL, Math.max(0, from[1] + step[1])),
        ]);
      } else if (act) drop();
      else {
        target = null;
        heldAt = [WIDE + 9, 0];
        drop();
      }
      return;
    }
    if (step) {
      const way = step[0] + step[1] > 0 ? 1 : -1;
      chosen = chosen < 0 ? 0 : (chosen + way + pieces.length) % pieces.length;
    } else if (chosen >= 0 && act) {
      const piece = pieces[chosen]!;
      const fresh = !spots.has(piece);
      take(piece);
      // Dalla rastrelliera parte accanto al motore, dove serve.
      carry(fresh ? [WIDE / 2, TALL / 2] : heldAt);
    }
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);

  function animate(delta: number): void {
    time += delta;
    scene.fit();
    const { train, loads, done } = state;
    const strained = train.jam !== null || loads.includes('heavy');
    const pace = (SPEED / Math.max(1, board.motor.radii[0])) * (reducedMotion ? 0.5 : 1);
    // Bloccato o sotto sforzo il motore ronza sul posto.
    motor += strained ? 0 : delta * pace;
    const shiver = strained && !reducedMotion ? Math.sin(time * 52) * 0.016 : 0;
    const quick = reducedMotion ? 1 : Math.min(1, delta * 18);
    for (const piece of pieces) {
      if (piece === held)
        scene.move(piece, target ?? heldAt, 1, target ? HELD * 0.55 : HELD, Math.min(1, quick * 1.6));
      else scene.move(piece, placeOf(piece), sizeOf(piece), 0, quick);
    }
    scene.turn(train, gears, placed, motor + shiver);
    board.goals.forEach((_, i) => {
      const turn = Math.abs(train.turns[i + 1] ?? 0);
      scene.pull(i, loads[i]!, done ? 0.46 : 0.1 + turn * 0.16, delta, time, done);
    });
    if (held) scene.choose(null, heldAt, 1);
    else if (chosen >= 0) scene.choose(pieces[chosen]!, placeOf(pieces[chosen]!), sizeOf(pieces[chosen]!));
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      // La prossima ruota della soluzione: prima dov'è, poi dove va.
      const next = board.answer.find(
        ([, x, y]) =>
          !placed.some((piece) => Math.hypot(spots.get(piece)![0] - x, spots.get(piece)![1] - y) < 1.2),
      );
      if (gesture === 'watch' || !next) return scene.spot(board.goals[0]!.at, spotAt);
      if (held) return scene.spot([next[1], next[2]], spotAt);
      const piece = pieces.find((one) => one.kind === next[0] && !spots.has(one));
      return scene.spot(piece ? piece.home : [next[1], next[2]], spotAt);
    },
    update(delta) {
      if (!advised) say(level === 0 ? 'first' : 'ready');
      animate(delta);
      if (!ending || ended) return;
      ending -= delta;
      if (ending > 0) return;
      ended = true;
      finish({ won: true, score: moves, line: t(`mg-gears.line.${level + 1}`) });
    },
    after: animate,
    dispose() {
      host.classList.remove('df-surface');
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
