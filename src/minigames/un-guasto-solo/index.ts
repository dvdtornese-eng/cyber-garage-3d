// «Si è rotto un pezzo: trovalo e cambialo»: si porta il ricambio sul pezzo (trascinando, o prima l'uno e poi
// l'altro), si alzano gli interruttori. Da tastiera: frecce, Invio cambia, Spazio accende.

import * as THREE from 'three';
import './view.css';
import { isTouch } from '../../explorer/touch';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { fitToHost } from '../strato-su-strato/fit';
import * as logic from './logic';
import { createFaultScene, type Rect } from './scene';

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

const within = (r: Rect, x: number, y: number) =>
  Math.abs(x - r.x) <= r.w / 2 && Math.abs(y - r.y) <= r.h / 2;

/** Quanto è lontano un punto da un cavo. */
function distance(points: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

const create: ShellFactory = (context) => {
  const { level, calm, seed, host, canvas, t, sound, hint, finish, reducedMotion } = context;
  const puzzle = logic.createPuzzle(level, seed);
  const state = logic.start(puzzle);
  const scene = createFaultScene(context, puzzle, { both: t('mg-fault.both'), either: t('mg-fault.either') });
  const { rects, levers, tray, camera, half } = scene;
  const head = logic.first(puzzle);

  const count = make('p', 'gf-count');
  host.append(count);

  let cursor = 0;
  /** Un ricambio in mano; `dragging` finché il dito o il mouse è giù. */
  let held = false;
  let dragging = false;
  let over = false;
  let pressed: { x: number; y: number } = { x: 0, y: 0 };

  const name = (piece: number) =>
    piece === 0
      ? t('mg-fault.supply')
      : piece < head
        ? t('mg-fault.box', { x: String.fromCharCode(64 + piece) })
        : t(`mg-fault.n.${puzzle.kinds[piece - head]!}`);

  /** I cavi di un pezzo, in entrata e in uscita. */
  const lightUp = (piece: number) => scene.light(piece < 0 ? [] : [piece]);

  function refresh(): void {
    const on = logic.running(puzzle, state);
    scene.show(on, (piece) => logic.isOff(puzzle, state, piece));
    const inHand = held ? 1 : 0;
    scene.spares(Math.min(3, Number.isFinite(state.spares) ? state.spares - inHand : 1));
    const spares = Number.isFinite(state.spares)
      ? t('mg-fault.spares', { n: state.spares })
      : t('mg-fault.endless');
    count.textContent =
      puzzle.off.length && !calm ? `${spares} · ${t('mg-fault.tries', { n: state.tries })}` : spares;
    count.dataset.spares = String(state.spares);
    count.dataset.tries = String(state.tries);
    count.dataset.cursor = String(cursor);
  }

  function describe(piece: number): string {
    if (piece < head) return t('mg-fault.here', { name: name(piece) });
    const on = logic.running(puzzle, state)[piece];
    const key = logic.isOff(puzzle, state, piece) ? 'mg-fault.off' : on ? 'mg-fault.runs' : 'mg-fault.still';
    return t(key, { name: name(piece) });
  }

  function move(piece: number): void {
    cursor = piece;
    count.dataset.cursor = String(cursor);
    scene.cursor(piece);
    lightUp(piece);
  }

  function take(): void {
    if (held || over) return;
    held = true;
    sound('part-pick');
    refresh();
    scene.carry(rects[cursor]!);
    hint(t('mg-fault.held'));
  }

  function drop(): void {
    held = dragging = false;
    scene.carry(null);
    refresh();
  }

  function flip(piece: number): void {
    if (over || !logic.isOff(puzzle, state, piece)) return;
    if (!logic.flip(puzzle, state, piece, calm)) return hint(t('mg-fault.no-tries'));
    sound('ui-select');
    refresh();
    hint(describe(piece));
  }

  function why(piece: number): string {
    const reason = logic.why(puzzle, state, piece);
    const ran = 'ran' in reason && reason.ran !== undefined ? puzzle.kinds[reason.ran - head]! : null;
    return t(`mg-fault.why.${reason.why}`, { name: name(piece), run: ran ? t(`mg-fault.run.${ran}`) : '' });
  }

  function change(piece: number): void {
    if (over) return;
    drop();
    // La spiegazione guarda ciò che si vedeva prima di cambiare.
    const broken = puzzle.faults.includes(piece);
    const reason = broken ? '' : why(piece);
    const outcome = logic.replace(puzzle, state, piece);
    if (outcome === 'already') return hint(t('mg-fault.new'));
    sound('part-place');
    scene.swap(piece, broken);
    if (logic.won(puzzle, state)) {
      over = true;
      // Riparte tutto: anche ciò che aveva l'interruttore giù.
      state.switched.push(...puzzle.off);
      refresh();
      const line = t(puzzle.faults.length > 1 ? 'mg-fault.line2' : 'mg-fault.line', {
        n: logic.works(puzzle, puzzle.faults).filter((on, i) => !on && i >= head).length,
      });
      return finish({
        won: true,
        score: state.wasted,
        line: state.wasted ? line : `${t('mg-fault.first')} ${line}`,
      });
    }
    refresh();
    if (outcome === 'fixed') return hint(t('mg-fault.one-left'));
    sound('try-again');
    hint(reason);
    if (!logic.lost(puzzle, state)) return;
    over = true;
    scene.cursor(-1);
    scene.reveal(puzzle.faults);
    scene.light(puzzle.faults);
    finish({ won: false, score: state.wasted, line: t('mg-fault.lost', { why: reason }) });
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.1);
  const point = new THREE.Vector3();

  function pointOf(event: PointerEvent): THREE.Vector3 | null {
    const box = canvas.getBoundingClientRect();
    // `setViewOffset` del tocco: la camera proietta già sulla tela intera.
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
    return ray.ray.intersectPlane(plane, point);
  }

  const leverAt = (x: number, y: number) => levers.findIndex((r) => r && within(r, x, y));
  const pieceAt = (x: number, y: number) => rects.findIndex((r) => within(r, x, y));

  /** Passando sopra: i cavi del pezzo, o del cavo che si tocca. */
  function hover(x: number, y: number): void {
    const piece = pieceAt(x, y);
    if (piece >= 0) return move(piece);
    const cable = scene.cables.find((c) => distance(c.points, x, y) < 0.018);
    scene.cursor(-1);
    // Un cavo che parte da una scatola accende tutto ciò che quella alimenta.
    if (cable) scene.light([cable.from || cable.to]);
    else lightUp(-1);
  }

  function onPointerDown(event: PointerEvent): void {
    const to = pointOf(event);
    if (!to || over) return;
    event.preventDefault();
    host.focus();
    pressed = { x: event.clientX, y: event.clientY };
    const { x, y } = to;
    if (within(tray, x, y)) {
      if (held) return drop();
      host.setPointerCapture(event.pointerId);
      dragging = true;
      take();
      return scene.carry(to);
    }
    const lever = leverAt(x, y);
    if (lever >= 0) {
      if (held) drop();
      move(lever);
      return flip(lever);
    }
    const piece = pieceAt(x, y);
    hover(x, y);
    if (held && piece >= 0) change(piece);
  }

  function onPointerMove(event: PointerEvent): void {
    const to = pointOf(event);
    if (!to || over) return;
    if (held) scene.carry(to);
    hover(to.x, to.y);
  }

  function onPointerUp(event: PointerEvent): void {
    if (!dragging) return;
    dragging = false;
    const to = pointOf(event);
    const piece = to ? pieceAt(to.x, to.y) : -1;
    if (piece >= 0) change(piece);
    // Un tocco sul vassoio, senza trascinare: il ricambio resta in mano e si tocca il pezzo.
    else if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 12) drop();
  }

  /** Il pezzo più vicino in quella direzione. */
  function neighbour([dx, dy]: readonly [number, number]): number {
    const from = rects[cursor]!;
    let best = cursor;
    let score = Infinity;
    rects.forEach((r, i) => {
      const along = (r.x - from.x) * dx + (r.y - from.y) * dy;
      const across = Math.abs((r.x - from.x) * dy - (r.y - from.y) * dx);
      if (along > 0.05 && along + across * 2 < score) {
        score = along + across * 2;
        best = i;
      }
    });
    return best;
  }

  function onKeyDown(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      move(neighbour(arrow));
      if (held) scene.carry(rects[cursor]!);
      hint(describe(cursor));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) change(cursor);
    } else if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) flip(cursor);
    } else if (event.key === 'Escape' && held) {
      // Con il ricambio in mano Esc lo posa, senza chiudere il gioco.
      event.preventDefault();
      event.stopPropagation();
      drop();
    }
  }

  const onPointerCancel = () => dragging && drop();
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerCancel);

  /** Tutto il pannello nel riquadro del gioco, fra la barra e la riga in basso: niente finisce sotto le scritte. */
  const touch = isTouch();
  let wanted = 0;
  function frame(): void {
    const all = canvas.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    if (!all.width || !box.width || !box.height) return;
    wanted = camera.aspect = box.width / box.height;
    camera.setViewOffset(
      box.width,
      box.height,
      all.left - box.left,
      all.top - box.top,
      all.width,
      all.height,
    );
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = Math.max((half.y + 0.02) / tan, (half.x + 0.03) / (tan * wanted));
    camera.position.set(0, d * 0.06, d);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  // Col dito la barra si fa da parte (lo fa `fitToHost`) e il pannello si vede più grande.
  const unfit = touch ? fitToHost(scene.scene, camera, canvas, host, frame) : () => {};
  const watch = new ResizeObserver(frame);
  watch.observe(host);
  watch.observe(canvas);
  frame();
  refresh();
  scene.cursor(-1);

  const spot = new THREE.Vector3();
  const at = (r: { x: number; y: number }) => spot.set(r.x, r.y, 0.1);
  // I punti della prova si scelgono una volta: si chiedono a ogni fotogramma.
  const fault = rects[puzzle.faults[0]!]!;
  const still = rects[logic.running(puzzle, state).findIndex((on, i) => !on && i >= head)] ?? fault;
  const spare = { x: tray.x + 0.02, y: scene.stock(0).y };

  return {
    view: { scene: scene.scene, camera, contact: 0.08 },
    // Nella prova: una cosa ferma, poi ciò che le ferme hanno in comune, poi il ricambio e il suo posto.
    spot(gesture) {
      if (gesture === 'watch') return at(still);
      if (gesture === 'move') return at(fault);
      if (gesture === 'drag') return at(held ? fault : spare);
      return null;
    },
    update(delta) {
      // Il motore rimette le proporzioni della tela quando la finestra cambia.
      if (camera.aspect !== wanted) frame();
      scene.update(delta, reducedMotion);
    },
    after: (delta) => scene.update(delta, reducedMotion),
    dispose() {
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerCancel);
      unfit();
      watch.disconnect();
      scene.dispose();
    },
  };
};

export default create;
