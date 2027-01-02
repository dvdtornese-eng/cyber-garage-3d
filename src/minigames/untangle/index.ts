// «Sposta gli spinotti finché nessun cavo si incrocia»: si trascinano, oppure frecce e Invio.

import * as THREE from 'three';
import { isTouch } from '../../explorer/touch';
import type { ShellFactory } from '../shell/types';
import { fitToHost } from '../strato-su-strato/fit';
import { createPuzzle, crossingsOf, move, neighbour, suggest, total, type Tip } from './logic';
import { createBoardScene } from './view';

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};
/** Secondi senza spostamenti prima dell'aiuto. */
const PATIENCE = 40;

const create: ShellFactory = (context) => {
  const { level, calm, seed, host, canvas, t, sound, hint, finish, tone } = context;
  const puzzle = createPuzzle(level, seed);
  const { sockets, cables } = puzzle;
  const board = createBoardScene(context, sockets, cables, puzzle.start.length);

  let at = puzzle.start;
  let counts = crossingsOf(sockets, at, cables);
  /** Spinotto in mano. */
  let held: number | null = null;
  let dragging = false;
  let cursor = at[0]!;
  let moves = 0;
  let idle = 0;
  let clock = 0;
  /** Lo spostamento consigliato adesso: per l'aiuto e per la prova guidata. */
  let tip: Tip | null = null;
  const spotAt = new THREE.Vector3();
  const touch = isTouch();
  /** Quanto vicino a una presa basta arrivare; col dito serve più largo. */
  const grab = touch ? 0.14 : 0.11;
  const frame = () => board.frame(touch);
  const unfit = fitToHost(board.scene, board.camera, canvas, host, frame);

  const plugAt = (socket: number) => at.indexOf(socket);

  function showCursor(): void {
    board.cursor.position.x = sockets[cursor]!.x;
    board.cursor.position.y = sockets[cursor]!.y;
  }

  function showHelp(): void {
    board.help.visible = tip !== null && held === null;
    if (!board.help.visible) return;
    const socket = sockets[at[tip!.plug]!]!;
    board.help.position.x = socket.x;
    board.help.position.y = socket.y;
  }

  /** Tutto al suo posto: spinotti nelle prese e cavi dietro di loro. */
  function settle(): void {
    at.forEach((socket, plug) =>
      board.place(plug, sockets[socket]!.x, sockets[socket]!.y, plug === held && !dragging),
    );
    counts = crossingsOf(sockets, at, cables);
    cables.forEach((_, i) => board.wire(i, counts[i]! > 0));
    sockets.forEach((_, socket) => board.open(socket, held !== null && plugAt(socket) < 0));
    tip = suggest(puzzle, at, held ?? undefined);
    showCursor();
    if (calm || idle > PATIENCE) showHelp();
    else board.help.visible = false;
  }

  function describe(): string {
    const plug = plugAt(cursor);
    const bad = cables.reduce(
      (n, [a, b], i) => n + ((a === plug || b === plug) && counts[i]! > 0 ? 1 : 0),
      0,
    );
    return plug < 0
      ? t('mg-cables.empty', { n: cursor + 1 })
      : t('mg-cables.socket', { n: cursor + 1, plug: plug + 1, bad });
  }

  const left = () => t('mg-cables.left', { n: counts.filter((n) => n > 0).length });

  function take(plug: number): void {
    held = plug;
    idle = 0;
    sound('part-pick');
    settle();
  }

  function put(socket: number): void {
    const plug = held!;
    const free = counts.filter((n) => n === 0).length;
    held = null;
    dragging = false;
    const changed = at[plug] !== socket;
    at = move(at, plug, socket);
    cursor = socket;
    if (changed) moves++;
    settle();
    sound('part-place');
    const now = counts.filter((n) => n === 0).length;
    if (now > free) tone(330 + now * 35, 0.25);
    hint(left());
    if (total(counts) === 0)
      finish({ won: true, score: moves, line: t('mg-cables.line', { n: cables.length }) });
  }

  function cancel(): void {
    held = null;
    dragging = false;
    settle();
    hint(left());
  }

  function onKeyDown(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      cursor = neighbour(sockets, cursor, ...arrow);
      showCursor();
      if (held !== null && !dragging) board.place(held, sockets[cursor]!.x, sockets[cursor]!.y, true);
      if (held !== null) cables.forEach(([a, b], i) => (a === held || b === held) && board.wire(i, false));
      hint(describe());
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.repeat) return;
      if (held !== null) put(cursor);
      else if (plugAt(cursor) >= 0) {
        take(plugAt(cursor));
        hint(t('mg-cables.held', { plug: held! + 1 }));
      }
    } else if (event.key === 'Escape' && held !== null) {
      // Con uno spinotto in mano Esc lo rimette, senza chiudere il gioco.
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.12);
  const point = new THREE.Vector3();

  function pointOf(event: PointerEvent): THREE.Vector3 | null {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(pointer, board.camera);
    return ray.ray.intersectPlane(plane, point);
  }

  function nearest(to: THREE.Vector3): number | null {
    let best: number | null = null;
    let distance = grab;
    sockets.forEach((s, i) => {
      const d = Math.hypot(s.x - to.x, s.y - to.y);
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  }

  function onPointerDown(event: PointerEvent): void {
    const to = pointOf(event);
    const socket = to && nearest(to);
    if (socket === null || socket === undefined) return;
    event.preventDefault();
    host.focus();
    if (held !== null) return put(socket);
    if (plugAt(socket) < 0) return;
    host.setPointerCapture(event.pointerId);
    dragging = true;
    // Il dito copre lo spinotto: l'anello della presa d'arrivo si allarga e resta in vista.
    if (event.pointerType === 'touch') board.cursor.scale.setScalar(2.2);
    cursor = socket;
    take(plugAt(socket));
  }

  function onPointerMove(event: PointerEvent): void {
    if (!dragging || held === null) return;
    const to = pointOf(event);
    if (!to) return;
    board.place(held, to.x, to.y, true);
    cables.forEach(([a, b], i) => (a === held || b === held) && board.wire(i, false));
    const socket = nearest(to);
    if (socket !== null) {
      cursor = socket;
      showCursor();
    }
  }

  function onPointerUp(event: PointerEvent): void {
    board.cursor.scale.setScalar(1);
    if (!dragging || held === null) return;
    const to = pointOf(event);
    const socket = to && nearest(to);
    // Lasciato nella sua presa: resta in mano, si posa con un secondo clic.
    if (socket === at[held]) {
      dragging = false;
      settle();
    } else if (socket === null || socket === undefined) cancel();
    else put(socket);
  }

  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  // Il sistema può togliere il dito a metà (una notifica, un gesto del telefono): lo spinotto torna a posto.
  const onPointerCancel = () => {
    board.cursor.scale.setScalar(1);
    if (dragging) cancel();
  };
  host.addEventListener('pointercancel', onPointerCancel);
  settle();
  frame();
  hint(left());

  let aspect = 0;
  return {
    view: { scene: board.scene, camera: board.camera, contact: 0.08 },
    // Nella prova: lo spinotto da prendere, poi la presa dove portarlo.
    spot(gesture) {
      if (gesture !== 'drag' || !tip) return null;
      const socket = sockets[held === null ? at[tip.plug]! : tip.socket]!;
      return spotAt.set(socket.x, socket.y, 0.1);
    },
    update(delta) {
      if (board.camera.aspect !== aspect) {
        aspect = board.camera.aspect;
        frame();
      }
      clock += delta;
      const waited = idle > PATIENCE;
      idle += delta;
      if (!waited && idle > PATIENCE && !calm) {
        showHelp();
        hint(t('mg-cables.try'));
      }
      if (context.reducedMotion) return;
      if (board.help.visible) board.help.scale.setScalar(1 + Math.sin(clock * 4) * 0.08);
      if (held !== null) board.pulse(1 + Math.sin(clock * 5) * 0.12);
    },
    dispose() {
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerCancel);
      unfit();
      board.dispose();
    },
  };
};

export default create;
