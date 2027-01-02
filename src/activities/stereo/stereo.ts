// Banco «Visore»: si guarda con un occhio e poi con l'altro, si tocca la forma che salta,
// si avvicinano e si allontanano le telecamere. Le regole stanno nella simulazione.

import * as THREE from 'three';
import type { ExperienceFactory, SimAction, TextKey } from '../../contracts';
import type { StereoState } from '../../simulation/stereo';
import { commands, createBench, row } from '../bench';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { actionTargets, SEPS, toAction, VIEWS } from './commands';
import { createStereoScene, type StereoScene } from './scene';

export const createStereo: ExperienceFactory = async ({ game, targetId: activityId, panel }) => {
  const t = (key: TextKey) => game.text(key);
  panel.setTitle(t(game.content.activities.get(activityId)!.titleKey));
  const bench = createBench(panel.body, game, 'bench.stereo.scene');
  let scene: StereoScene | null = null;
  let last: { state: StereoState; highlights: readonly string[] } | null = null;
  const act = (action: SimAction) => guide.act(action);
  const types = () => guide.step()?.actionTypes ?? ['eye', 'pick', 'separation'];

  function draw(): void {
    if (!last) return;
    const { state, highlights } = last;
    if (!scene) {
      const detail = game.quality.level === 'low' ? 'low' : 'high';
      scene = createStereoScene(detail, state, (key) => t(key), game.reducedMotion);
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    // Durante la dimostrazione si accende la forma di cui si parla.
    const shown = highlights.find((id) => id.startsWith('item-'))?.slice(5);
    scene.set({ state, chosen: shown ?? state.picked });

    const command = commands(act, highlights);
    const choice = (label: TextKey, id: string, action: SimAction, on: boolean) => {
      const node = command(t(label), id, action);
      node.setAttribute('aria-pressed', String(on));
      return node;
    };
    const parts: HTMLElement[] = [];
    if (types().includes('eye'))
      parts.push(
        row(
          t('bench.stereo.eyes'),
          ...VIEWS.map((eye) =>
            choice(`bench.stereo.eye.${eye}`, `eye-${eye}`, toAction({ eye }), state.view === eye),
          ),
        ),
      );
    if (types().includes('pick'))
      parts.push(
        row(
          t('bench.stereo.shapes'),
          ...state.objects.map(({ id }) =>
            choice(`bench.stereo.shape.${id}`, `item-${id}`, toAction({ shape: id }), state.picked === id),
          ),
        ),
      );
    if (types().includes('separation'))
      parts.push(
        row(
          t('bench.stereo.sep'),
          ...SEPS.map((sep) =>
            choice(`bench.stereo.separation.${sep}`, `sep-${sep}`, toAction({ sep }), state.sep === sep),
          ),
        ),
      );
    bench.show(...parts);
  }

  bench.onPick((ray) => {
    const hit = scene?.pick(ray);
    // La tacca su cui si sta già non è un gesto nuovo.
    if (hit && !('sep' in hit && hit.sep === last?.state.sep)) act(toAction(hit));
  });

  // Il cursore si trascina con mouse o dito: intanto la vista non gira.
  const listeners = new AbortController();
  const { signal } = listeners;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragging: number | null = null;
  function aim(event: PointerEvent): THREE.Raycaster {
    const box = game.canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, bench.stage.camera);
    return raycaster;
  }
  function release(event: PointerEvent): void {
    if (event.pointerId !== dragging) return;
    dragging = null;
    bench.stage.setControlsEnabled(true);
    const sep = scene!.drag(aim(event));
    if (event.type === 'pointerup' && sep !== last?.state.sep) act(toAction({ sep }));
    // Lasciato dov'era, o rifiutato: il cursore torna alla sua tacca.
    draw();
  }
  bench.view.addEventListener(
    'pointerdown',
    (event) => {
      if (dragging !== null || !types().includes('separation') || !scene?.grabs(aim(event))) return;
      dragging = event.pointerId;
      bench.stage.setControlsEnabled(false);
      bench.view.setPointerCapture(event.pointerId);
    },
    // In cattura: prima che la vista cominci a girare.
    { signal, capture: true },
  );
  bench.view.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === dragging) scene!.drag(aim(event));
    },
    { signal },
  );
  bench.view.addEventListener('pointerup', release, { signal });
  bench.view.addEventListener('pointercancel', release, { signal });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('bench.stereo.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: activityId,
      targets: actionTargets,
      celebrate: () => bench.stage.zoom(0.9),
      selfControls(step) {
        const type = step?.actionTypes.at(-1);
        return type
          ? group('cg-activity-self', make('p', 'cg-activity-touch', t(`bench.stereo.self.${type}`)))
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
        last = { state: state as StereoState, highlights };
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
