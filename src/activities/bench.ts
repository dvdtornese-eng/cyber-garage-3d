// Lo scheletro delle attività con un banco in 3D: scena sopra, comandi sotto, pannello guidato di fianco.

import './studio/board.css';
import './bench.css';
import * as THREE from 'three';
import type { GameContext, SimAction, TextKey } from '../contracts';
import { createStage, type Stage } from '../explorer/stage';
import { createWorkspace } from '../explorer/workspace';
import { isTouch } from '../explorer/touch';
import { button, make } from './logic/dom';

export interface Bench {
  stage: Stage;
  view: HTMLElement;
  controls: HTMLElement;
  /** La colonna di destra, dove va il pannello guidato. */
  side: HTMLElement;
  /** Il clic sulla scena (non il trascinamento, che gira la vista). */
  onPick(pick: (ray: THREE.Raycaster) => void): void;
  /** Mette i comandi nuovi lasciando il fuoco dov'era. */
  show(...parts: HTMLElement[]): void;
  /** Tasti premuti sulla scena o sui comandi. */
  onKey(handle: (event: KeyboardEvent) => boolean): void;
  dispose(): void;
}

/** Telefono di traverso, col dito: la scena è bassa e il soggetto si inquadra più da vicino. */
export const compactScreen = (): boolean => isTouch() && window.matchMedia('(max-height: 560px)').matches;

/** `closer`: sul telefono, quanto stringere l'inquadratura chiesta dalla scena. */
export function createBench(body: HTMLElement, game: GameContext, sceneKey: TextKey, closer = 1): Bench {
  const space = createWorkspace(body, game.text(sceneKey));
  const root = make('div', 'bench');
  const view = make('div', 'bench-view');
  const controls = make('div', 'studio-tray bench-controls');
  root.append(view, controls);
  space.surface.append(root);
  const stage = createStage({
    element: view,
    canvas: game.canvas,
    environment: (name) => game.environment(name),
    quality: game.quality,
    reducedMotion: game.reducedMotion,
  });
  if (compactScreen()) {
    const frame = stage.frame;
    stage.frame = (center, radius, direction) => frame(center, radius * closer, direction);
  }
  const listeners = new AbortController();
  const { signal } = listeners;

  return {
    stage,
    view,
    controls,
    side: space.side,
    onPick(pick) {
      const raycaster = new THREE.Raycaster();
      let pressed: { x: number; y: number } | null = null;
      view.addEventListener('pointerdown', (event) => (pressed = { x: event.clientX, y: event.clientY }), {
        signal,
      });
      view.addEventListener(
        'pointerup',
        (event) => {
          const moved = pressed ? Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) : Infinity;
          pressed = null;
          if (moved >= 6) return;
          const box = game.canvas.getBoundingClientRect();
          raycaster.setFromCamera(
            new THREE.Vector2(
              ((event.clientX - box.left) / box.width) * 2 - 1,
              -((event.clientY - box.top) / box.height) * 2 + 1,
            ),
            stage.camera,
          );
          pick(raycaster);
        },
        { signal },
      );
    },
    show(...parts) {
      const active = document.activeElement as HTMLElement | null;
      const focused = active && controls.contains(active) ? active.dataset.key : undefined;
      controls.replaceChildren(...parts);
      // Il fuoco resta sul comando; se non si può più usare, passa al disegno.
      if (focused !== undefined)
        (
          controls.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`) ?? space.surface
        ).focus();
    },
    onKey(handle) {
      space.surface.addEventListener(
        'keydown',
        (event) => {
          if (handle(event)) event.preventDefault();
        },
        { signal },
      );
    },
    dispose() {
      listeners.abort();
      stage.dispose();
      root.remove();
      space.dispose();
    },
  };
}

/** Un comando del banco: preme un'azione, si illumina quando la dimostrazione lo indica. */
export function commands(act: (action: SimAction) => void, highlights: readonly string[]) {
  return (label: string, id: string, action: SimAction, primary = false): HTMLButtonElement => {
    const node = button(label, id, () => act(action), primary ? 'cg-btn cg-btn-primary' : 'cg-btn');
    node.classList.toggle('bench-hint', highlights.includes(id));
    return node;
  };
}

/** Comandi che vanno insieme, con il loro nome per chi non vede. */
export function row(label: string, ...children: HTMLElement[]): HTMLDivElement {
  const node = make('div', 'bench-row');
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', label);
  node.append(make('span', 'bench-label', label), ...children);
  return node;
}

/** Un programma a righe con i comandi da aggiungere, come quello del braccio. */
export function program(parts: {
  title: string;
  empty: string;
  lines: string[];
  stopped: number;
  stoppedText: string;
  choices: HTMLElement[];
  choicesLabel: string;
  actions: HTMLElement[];
}): HTMLElement {
  const list = make('ol', 'bench-program cg-display');
  list.setAttribute('aria-label', parts.title);
  parts.lines.forEach((text, i) => {
    const line = make('li', '', text);
    if (i === parts.stopped) {
      line.className = 'bench-stopped';
      line.append(make('strong', '', ` · ${parts.stoppedText}`));
    }
    list.append(line);
  });
  if (parts.lines.length === 0) list.append(make('li', 'bench-empty', parts.empty));
  const choices = make('div', 'bench-choices');
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', parts.choicesLabel);
  choices.append(...parts.choices);
  const actions = make('div', 'bench-row');
  actions.append(...parts.actions);
  const side = make('div', 'bench-side');
  side.append(choices, actions);
  const editor = make('div', 'bench-editor');
  editor.append(list, side);
  return editor;
}
