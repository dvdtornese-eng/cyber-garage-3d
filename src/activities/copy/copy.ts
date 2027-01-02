// Banco «Copia»: si blocca l'originale, si fa la copia, si confrontano le impronte.
// Le regole stanno nella simulazione; qui ci sono la scena, i tasti e la guida.

import type { ExperienceFactory, SimAction, TextKey } from '../../contracts';
import type { CopyState } from '../../simulation/copy';
import { commands, createBench, row } from '../bench';
import { make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import {
  actionTargets,
  blockAction,
  changeAction,
  compareAction,
  copyAction,
  editOriginalAction,
  printAction,
} from './commands';
import { createCopyScene, type CopyScene } from './scene';

const ALL_TYPES = ['block', 'copy', 'print', 'compare', 'change'];

export const createCopy: ExperienceFactory = async ({ game, targetId: activityId, panel }) => {
  const t = (key: TextKey) => game.text(key);
  panel.setTitle(t(game.content.activities.get(activityId)!.titleKey));
  const bench = createBench(panel.body, game, 'bench.copy.scene');
  let scene: CopyScene | null = null;
  let last: { state: CopyState; highlights: readonly string[] } | null = null;
  const act = (action: SimAction) => guide.act(action);
  const wanted = (type: string) => (guide.step()?.actionTypes ?? ALL_TYPES).includes(type);

  function draw(): void {
    if (!last) return;
    const { state, highlights } = last;
    if (!scene) {
      const detail = game.quality.level === 'low' ? 'low' : 'high';
      scene = createCopyScene(detail, state, t, game.reducedMotion);
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    scene.set(state);

    const command = commands(act, highlights);
    const parts: HTMLElement[] = [];
    if (wanted('block')) {
      const node = command(t('bench.copy.block'), 'block', blockAction);
      node.setAttribute('aria-pressed', String(state.blocked));
      parts.push(row(t('bench.copy.lock'), node));
    }
    if (wanted('copy'))
      parts.push(row(t('bench.copy.make'), command(t('bench.copy.copy'), 'copy', copyAction, true)));
    if (wanted('print'))
      parts.push(
        row(
          t('bench.copy.print'),
          command(t('bench.copy.print.original'), 'print-original', printAction('original')),
          command(t('bench.copy.print.copy'), 'print-copy', printAction('copy')),
        ),
      );
    if (wanted('compare'))
      parts.push(row(t('bench.copy.check'), command(t('bench.copy.compare'), 'compare', compareAction)));
    if (wanted('change'))
      parts.push(row(t('bench.copy.edit'), command(t('bench.copy.change'), 'change', changeAction)));
    if (wanted('edit-original'))
      parts.push(
        row(
          t('bench.copy.original'),
          command(t('bench.copy.try-original'), 'edit-original', editOriginalAction),
        ),
      );
    bench.show(...parts);
  }

  bench.onPick((ray) => {
    const action = scene?.pick(ray);
    if (action) act(action);
  });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('bench.copy.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: activityId,
      targets: actionTargets,
      celebrate: () => bench.stage.zoom(0.9),
      selfControls(step) {
        // L'ultima mossa giusta del passo: la mossa sbagliata («edit-original») non è un suggerimento.
        const type = step?.actionTypes.filter((kind) => kind !== 'edit-original').at(-1);
        return type ? make('p', 'cg-activity-touch', t(`bench.copy.self.${type}`)) : null;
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
        last = { state: state as CopyState, highlights };
        draw();
      },
    },
  );
  guide.start();

  return {
    view: { scene: bench.stage.scene, camera: bench.stage.camera },
    update(delta) {
      scene?.update(delta);
      bench.stage.update(delta);
    },
    dispose() {
      guide.dispose();
      bench.dispose();
    },
  };
};
