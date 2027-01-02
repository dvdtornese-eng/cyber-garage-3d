// Attività guidata con il banco 3D: il pannello decide, qui si mostra e si raccolgono i gesti.

import * as THREE from 'three';
import type { ExperienceFactory, ObjectBuilder } from '../contracts';
import { createSpot } from '../explorer/briefing';
import { createStage } from '../explorer/stage';
import { createViewer, type Viewer } from '../explorer/viewer';
import { createWorkspace } from '../explorer/workspace';
import { simulateState } from '../simulation/electronics';
import { createActivityPanel, type ActivityScene } from './logic/panel';
import { createBench } from './scenes/bench';
import './activities.css';

const builders = import.meta.glob('../explorer/builders/*.ts', { eager: true, import: 'default' }) as Record<
  string,
  ObjectBuilder | ((detail: 'high' | 'low') => ReturnType<ObjectBuilder>)
>;

const BENCH_VIEW = new THREE.Vector3(0.05, 1.15, 0.85);
const BOARD_VIEW = new THREE.Vector3(0, 0.9, 1);

const factory: ExperienceFactory = async ({ game, targetId, target, models, panel }) => {
  const activity = game.content.activities.get(targetId);
  if (activity && activity.simulationId !== 'electronics')
    return (await import('./studio')).default({ game, targetId, target, models, panel });
  if (activity?.simulationId !== 'electronics') throw new Error(`Manca il banco per «${targetId}»`);
  const object = activity.objectId ? game.content.objects.get(activity.objectId) : undefined;

  const space = createWorkspace(panel.body, game.text(activity.titleKey));
  const stage = createStage({
    element: space.surface,
    canvas: game.canvas,
    environment: (name) => game.environment(name),
    quality: game.quality,
    reducedMotion: game.reducedMotion,
  });

  // La scheda da conoscere nei primi passi.
  let board: Viewer | null = null;
  if (object?.model.kind === 'code') {
    const model = builders[`../explorer/builders/${object.model.builder}.ts`]?.(
      game.quality.level === 'low' ? 'low' : 'high',
    );
    if (model) board = createViewer(object, model, game.reducedMotion);
  }
  if (board) stage.scene.add(board.group);

  const host = document.createElement('div');
  const help = document.createElement('p');
  help.className = 'bench-keys';
  space.side.append(host, help);
  panel.setTitle(game.text(activity.titleKey));

  let controls: ReturnType<typeof createActivityPanel> | null = null;
  const bench = createBench({
    element: space.surface,
    viewport: game.canvas,
    camera: stage.camera,
    reducedMotion: game.reducedMotion,
    text: (key) => game.text(key),
    holdCamera: (hold) => stage.setControlsEnabled(!hold),
    intents: {
      pickTerminal: (terminal) => controls?.pickTerminal(terminal),
      switchPower: () => controls?.switchPower(),
      chooseTool: (tool, ohms) => controls?.chooseTool(tool, ohms),
    },
  });
  // I comandi del banco valgono solo quando il banco si vede.
  const benchRoot = new THREE.Group();
  stage.scene.add(benchRoot);

  let view: ActivityScene['view'] | null = null;
  // Sulla scheda il cerchio che pulsa segna la parte da toccare.
  const spot = createSpot(space.surface);
  space.surface.classList.toggle('mg-still', game.reducedMotion);
  let touch: string | null = null;
  const touchAt = new THREE.Vector3();
  const touchPixel: [number, number] = [0, 0];
  function placeSpot(): void {
    if (view !== 'board' || !board || !touch || !board.partCenter(touch, touchAt)) return spot.at(null);
    stage.camera.updateMatrixWorld();
    touchAt.project(stage.camera);
    const canvas = game.canvas.getBoundingClientRect();
    const area = space.surface.getBoundingClientRect();
    touchPixel[0] = canvas.left + ((touchAt.x + 1) / 2) * canvas.width - area.left;
    touchPixel[1] = canvas.top + ((1 - touchAt.y) / 2) * canvas.height - area.top;
    spot.at(touchPixel);
  }
  function frame(): void {
    if (view === 'board' && board) {
      const sphere = board.bounds(false);
      stage.frame(sphere.center, sphere.radius * 1.15, BOARD_VIEW);
    } else stage.frame(bench.bounds.center, bench.bounds.radius, BENCH_VIEW);
  }

  function show(scene: ActivityScene): void {
    const next = board ? scene.view : 'bench';
    bench.setState(scene.state, simulateState(scene.state).brightness, scene.highlights, scene);
    if (board) {
      const part = object!.parts.find((item) => scene.highlights.includes(item.id))?.id;
      touch = scene.demo ? null : (part ?? null);
      board.select((scene.demo ? part : null) ?? scene.state.selectedPart ?? null);
    }
    if (next === view) return;
    view = next;
    if (board) board.group.visible = next === 'board';
    // Nascosto e staccato: non si disegna e non si tocca.
    if (next === 'bench') benchRoot.add(bench.group);
    else bench.group.removeFromParent();
    bench.setActive(next === 'bench');
    help.textContent = game.text(next === 'bench' ? 'bench.keys' : 'bench.look');
    frame();
  }

  controls = createActivityPanel(host, {
    game,
    activityId: targetId,
    onScene: show,
    onCelebrate: () => stage.zoom(0.8),
  });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const listeners = new AbortController();
  let pressed: { x: number; y: number } | null = null;
  space.surface.addEventListener(
    'pointerdown',
    (event) => (pressed = { x: event.clientX, y: event.clientY }),
    {
      signal: listeners.signal,
    },
  );
  space.surface.addEventListener(
    'pointerup',
    (event) => {
      const moved = pressed ? Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) : Infinity;
      pressed = null;
      if (view !== 'board' || !board || moved >= 6) return;
      const box = game.canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, stage.camera);
      const part = board.pick(raycaster);
      if (part) controls?.selectPart(part);
    },
    { signal: listeners.signal },
  );

  return {
    view: stage.view,
    update(delta) {
      stage.update(delta);
      bench.update(delta);
      board?.update(delta);
      placeSpot();
    },
    dispose() {
      listeners.abort();
      controls?.dispose();
      spot.dispose();
      bench.dispose();
      board?.dispose();
      stage.dispose();
      space.dispose();
    },
  };
};

export default factory;
