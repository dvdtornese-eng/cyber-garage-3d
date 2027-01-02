// «Spegni tutto. Ogni tasto cambia anche i vicini.» Un clic, oppure frecce e Spazio. Non si perde.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { count, createGame, HELP_AFTER, helpAt, nearest, press, touched, type Game } from './logic';
import { createLightsScene } from './scene';
import '../anelli-in-volo/sides.css';
import './view.css';

const STEPS: Readonly<Record<string, readonly [row: number, col: number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const create: ShellFactory = (context) => {
  const { level, seed, calm, reducedMotion, host, canvas, t, sound, hint, finish, tone } = context;
  const game: Game = createGame(level, seed);
  const { rows, cols, moves: least } = game.level;
  const view = createLightsScene(context, game.level);
  const counter = make('p', 'lo-count mg-aside');
  host.classList.add('mg-sides');
  host.append(counter);

  let cursor = 0;
  let over = false;
  /** La posizione si dice solo a chi si muove coi tasti: col mouse si vede già. */
  let keys = false;
  /** Il tasto da premere adesso, per la prova guidata. */
  let next = -1;
  const spotAt = new THREE.Vector3();

  const place = (at: number) => ({ row: Math.floor(at / cols) + 1, col: (at % cols) + 1 });
  const suggestion = () => (calm || game.moves >= least + HELP_AFTER ? helpAt(game) : -1);

  function show(): void {
    next = helpAt(game);
    counter.textContent = t('mg-lights.count', { lit: count(game.lit) });
    counter.dataset.moves = String(game.moves);
    view.light(game.lit);
    view.suggest(suggestion());
  }

  /** Come si gioca, o dove si è per chi usa la tastiera; più il consiglio quando c'è. */
  function say(): void {
    const state = t(game.lit & (1 << cursor) ? 'mg-lights.on' : 'mg-lights.off');
    const help = suggestion();
    const words = keys ? t('mg-lights.at', { ...place(cursor), state }) : t('mg-lights.how');
    hint(help < 0 ? words : `${words} ${t('mg-lights.help', place(help))}`);
  }

  /** Il cursore su un tasto, e i bordi su quelli che cambierebbero; -1: nessuno. */
  function aim(at: number): void {
    view.cursor(at);
    view.preview(at < 0 ? 0 : touched(game.level, at));
  }

  function push(at: number): void {
    if (over) return;
    press(game, at);
    if (!reducedMotion) view.dip(at);
    tone(game.lit & (1 << at) ? 620 : 380, 0.07);
    sound('ui-select');
    show();
    if (game.lit) return say();
    over = true;
    aim(-1);
    const line = t(game.moves === least ? 'mg-lights.line' : 'mg-lights.line.more', {
      n: game.moves,
      min: least,
    });
    // Arrivati in fondo al terzo livello si dice che cosa si è scoperto.
    finish({ won: true, score: game.moves, line: level === 2 ? `${line} ${t('mg-lights.lesson')}` : line });
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  /** Il tasto sotto il mouse; -1 se è altrove. */
  const under = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, view.camera);
    const hit = view.pick(ray);
    if (hit >= 0 || event.pointerType !== 'touch') return hit;
    // Il dito è più largo del tasto: vale il più vicino, se non è oltre mezzo passo.
    const pixels = Array.from({ length: rows * cols }, (_, at) => {
      view.keyAt(at, spotAt).project(view.camera);
      return [
        box.left + ((spotAt.x + 1) / 2) * box.width,
        box.top + ((1 - spotAt.y) / 2) * box.height,
      ] as const;
    });
    return nearest(pixels, event.clientX, event.clientY);
  };
  const onDown = (event: PointerEvent) => {
    const at = under(event);
    if (event.button !== 0 || at < 0) return;
    keys = false;
    cursor = at;
    aim(at);
    push(at);
  };
  const onMove = (event: PointerEvent) => {
    const at = under(event);
    if (!over) aim(at);
    if (at >= 0) cursor = at;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    const pushing = event.key === ' ' || event.key === 'Enter';
    if (!step && !pushing) return;
    event.preventDefault();
    if (over) return;
    keys = true;
    if (step) {
      const row = Math.max(0, Math.min(rows - 1, Math.floor(cursor / cols) + step[0]));
      const col = Math.max(0, Math.min(cols - 1, (cursor % cols) + step[1]));
      cursor = row * cols + col;
      say();
    } else if (!event.repeat) push(cursor);
    if (!over) aim(cursor);
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('keydown', onKeyDown);

  show();
  say();

  return {
    view: { scene: view.scene, camera: view.camera },
    spot: (gesture) => (gesture === 'click' && !over && next >= 0 ? view.keyAt(next, spotAt) : null),
    update(delta) {
      view.update(delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('keydown', onKeyDown);
      view.dispose();
    },
  };
};

export default create;
