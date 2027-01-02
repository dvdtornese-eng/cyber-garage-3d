// Banco «Che cos'è un'onda»: si accende il trasmettitore, si girano le manopole e si sposta il ricevitore,
// toccando gli oggetti o i tasti sotto. Le regole stanno nella simulazione.

import './wave.css';
import * as THREE from 'three';
import type { ExperienceFactory, SimAction, TextKey } from '../../contracts';
import type { WaveState } from '../../simulation/wave';
import { commands, createBench, row } from '../bench';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import {
  actionKey,
  KNOB_VALUES,
  knobValue,
  nearestNotch,
  NOTCHES,
  notchX,
  pickAction,
  type Knob,
  type Notch,
} from './logic';
import { createWaveScene, type WaveScene } from './scene';

const KNOBS: readonly Knob[] = ['freq', 'amp', 'tune'];

export const createWave: ExperienceFactory = async ({ game, targetId: activityId, panel }) => {
  const t = (key: TextKey, values?: Record<string, string | number>) => game.text(key, values);
  const activity = game.content.activities.get(activityId);
  if (activity) panel.setTitle(t(activity.titleKey));
  const bench = createBench(panel.body, game, 'bench.wave.scene');
  bench.controls.classList.add('wave-controls');
  let scene: WaveScene | null = null;
  let last: { state: WaveState; highlights: readonly string[] } | null = null;
  const act = (action: SimAction) => guide.act(action);

  function draw(): void {
    if (!last) return;
    const { state, highlights } = last;
    if (!scene) {
      scene = createWaveScene(
        game.quality.level === 'low' ? 'low' : 'high',
        state,
        (key) => t(key),
        game.reducedMotion,
      );
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    scene.set(state, highlights);

    const command = commands(act, highlights);
    const choices = (
      name: string,
      type: string,
      values: readonly number[],
      current: number,
    ): HTMLDivElement =>
      row(
        t(`bench.wave.row.${name}`),
        ...values.map((value) => {
          const action = { type, value };
          const node = command(String(value), actionKey(action), action);
          node.setAttribute('aria-label', t(`bench.wave.${name}`, { n: value }));
          node.setAttribute('aria-pressed', String(value === current));
          return node;
        }),
      );

    const on = command(
      t(state.on ? 'bench.wave.power.on' : 'bench.wave.power.off'),
      'wave-power',
      { type: 'power' },
      true,
    );
    on.setAttribute('aria-label', t('bench.wave.power'));
    on.setAttribute('aria-pressed', String(state.on));
    bench.show(
      row(t('bench.wave.power'), on),
      ...KNOBS.map((knob) => choices(knob, knob, KNOB_VALUES[knob], knobValue(state, knob))),
      choices('distance', 'distance', NOTCHES, state.distance),
    );
  }

  bench.onPick((ray) => {
    const hit = scene?.pick(ray);
    const action = hit && last && pickAction(hit, last.state);
    if (action) act(action);
  });

  // Il ricevitore si trascina lungo il binario. In cattura: la vista non deve girare insieme.
  const listeners = new AbortController();
  const { signal } = listeners;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let held: { id: number; x: number; moved: boolean; offset: number } | null = null;

  function aim(event: PointerEvent): void {
    const box = game.canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, bench.stage.camera);
  }

  bench.view.addEventListener(
    'pointerdown',
    (event) => {
      if (!scene || !last || held || guide.busy() || event.button !== 0) return;
      aim(event);
      const hit = scene.pick(raycaster);
      const x = scene.railAt(raycaster);
      if (!hit || !('part' in hit) || hit.part !== 'receiver' || x === null) return;
      bench.stage.setControlsEnabled(false);
      bench.view.setPointerCapture(event.pointerId);
      const offset = notchX(last.state.distance as Notch) - x;
      held = { id: event.pointerId, x: event.clientX, moved: false, offset };
    },
    { capture: true, signal },
  );
  bench.view.addEventListener(
    'pointermove',
    (event) => {
      if (!held || event.pointerId !== held.id) return;
      held.moved ||= Math.abs(event.clientX - held.x) >= 6;
      if (!held.moved) return;
      aim(event);
      const x = scene!.railAt(raycaster);
      if (x !== null) scene!.drag(x + held.offset);
    },
    { signal },
  );
  function release(event: PointerEvent): void {
    if (!held || event.pointerId !== held.id) return;
    const { moved, offset } = held;
    held = null;
    bench.stage.setControlsEnabled(true);
    scene!.drag(null);
    if (!moved || event.type !== 'pointerup' || !last) return;
    aim(event);
    const x = scene!.railAt(raycaster);
    const action = x === null ? null : pickAction({ notch: nearestNotch(x + offset) }, last.state);
    if (action) act(action);
  }
  bench.view.addEventListener('pointerup', release, { signal });
  bench.view.addEventListener('pointercancel', release, { signal });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('bench.wave.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: activityId,
      targets: (action) => [actionKey(action)],
      celebrate: () => bench.stage.zoom(0.9),
      selfControls(step) {
        const type = step?.actionTypes[0];
        return type
          ? group('cg-activity-self', make('p', 'cg-activity-touch', t(`bench.wave.self.${type}`)))
          : null;
      },
      react(_action, outcome) {
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed: !outcome.accepted,
          cue: outcome.accepted ? 'part-place' : 'try-again',
        };
      },
      onView({ state, highlights }) {
        last = { state: state as WaveState, highlights };
        draw();
      },
    },
  );
  guide.start();

  return {
    view: { scene: bench.stage.scene, camera: bench.stage.camera },
    update(delta) {
      bench.stage.update(delta);
      scene?.update(delta);
    },
    dispose() {
      listeners.abort();
      guide.dispose();
      bench.dispose();
    },
  };
};
