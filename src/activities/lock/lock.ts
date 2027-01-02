// Banco «Serratura»: si sceglie quante rotelle, quali simboli e come è fatta la combinazione, poi si prova.
// Le regole stanno nella simulazione; qui ci sono la scena, i tasti e la guida.

import type { ExperienceFactory, SimAction, TextKey } from '../../contracts';
import type { LockState } from '../../simulation/lock';
import { commands, createBench, row } from '../bench';
import { make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import {
  actionTargets,
  brakeAction,
  pickAction,
  symbolsAction,
  tryAction,
  WHEEL_STEP,
  wheelAction,
} from './commands';
import { createLockScene, type LockScene } from './scene';

export const createLock: ExperienceFactory = async ({ game, targetId: activityId, panel }) => {
  const t = (key: TextKey) => game.text(key);
  panel.setTitle(t(game.content.activities.get(activityId)!.titleKey));
  const bench = createBench(panel.body, game, 'bench.lock.scene');
  let scene: LockScene | null = null;
  let last: { state: LockState; highlights: readonly string[] } | null = null;
  const act = (action: SimAction) => guide.act(action);
  const wanted = (type: string) =>
    (guide.step()?.actionTypes ?? ['wheel', 'symbols', 'pick', 'brake', 'try']).includes(type);

  function draw(): void {
    if (!last) return;
    const { state, highlights } = last;
    if (!scene) {
      const detail = game.quality.level === 'low' ? 'low' : 'high';
      scene = createLockScene(detail, state, t, game.reducedMotion);
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    scene.set(state);

    const command = commands(act, highlights);
    const choice = (label: TextKey, id: string, action: SimAction, on: boolean) => {
      const node = command(t(label), id, action);
      node.setAttribute('aria-pressed', String(on));
      return node;
    };
    const parts: HTMLElement[] = [];
    if (wanted('wheel'))
      parts.push(
        row(
          t('bench.lock.wheels'),
          command(t('bench.lock.more'), 'wheel-more', wheelAction(WHEEL_STEP)),
          command(t('bench.lock.less'), 'wheel-less', wheelAction(-WHEEL_STEP)),
        ),
      );
    if (wanted('symbols'))
      parts.push(
        row(
          t('bench.lock.symbols'),
          choice(
            'bench.lock.symbols.digits',
            'symbols-digits',
            symbolsAction('digits'),
            state.symbols === 'digits',
          ),
          choice(
            'bench.lock.symbols.letters',
            'symbols-letters',
            symbolsAction('letters'),
            state.symbols === 'letters',
          ),
        ),
      );
    if (wanted('pick'))
      parts.push(
        row(
          t('bench.lock.pick'),
          choice('bench.lock.pick.random', 'pick-random', pickAction('random'), state.pick === 'random'),
          choice('bench.lock.pick.common', 'pick-common', pickAction('common'), state.pick === 'common'),
        ),
      );
    if (wanted('brake'))
      parts.push(row(t('bench.lock.brake'), choice('bench.lock.brake', 'brake', brakeAction, state.brake)));
    if (wanted('try'))
      parts.push(row(t('bench.lock.try'), command(t('bench.lock.try'), 'try', tryAction, true)));
    bench.show(...parts);
  }

  bench.onPick((ray) => {
    const action = scene?.pick(ray);
    if (action) act(action);
  });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('bench.lock.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: activityId,
      targets: actionTargets,
      celebrate: () => bench.stage.zoom(0.9),
      selfControls(step) {
        const type = step?.actionTypes.at(-1);
        return type ? make('p', 'cg-activity-touch', t(`bench.lock.self.${type}`)) : null;
      },
      react(action, outcome) {
        if (action.type === 'try') scene?.attempt();
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed: !outcome.accepted,
          cue: outcome.accepted ? 'part-place' : 'try-again',
        };
      },
      onView({ state, highlights }) {
        last = { state: state as LockState, highlights };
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
      guide.dispose();
      bench.dispose();
    },
  };
};
