// Banco «Server»: si accende la macchina, si avviano i servizi e si fa chiedere agli apparecchi.
// Le regole stanno nella simulazione, le richieste arrivano dall'attività (`setup`).

import type { ExperienceFactory, SimAction, TextKey } from '../../contracts';
import type { ServerDeskState, ServerService } from '../../simulation/server-desk';
import { commands, createBench, row } from '../bench';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { actionFor, answerTo, isServed, sentBetween, targetOf, type ServerPick } from './commands';
import { createServerScene, type ServerScene } from './scene';

export const createServer: ExperienceFactory = async ({ game, targetId, panel }) => {
  const activity = game.content.activities.get(targetId);
  if (!activity) throw new Error(`Manca l’attività «${targetId}»`);
  panel.setTitle(game.text(activity.titleKey));
  const t = (key: string, values?: Record<string, string>) =>
    game.text(`bench.server-desk.${key}` as TextKey, values);
  const bench = createBench(panel.body, game, 'bench.server-desk.scene');
  let scene: ServerScene | null = null;
  let last: ServerDeskState | null = null;
  let highlights: readonly string[] = [];
  let beat = '';
  /** La pallina del gesto appena fatto è già partita. */
  let sent = false;
  const act = (action: SimAction) => guide.act(action);

  function draw(state: ServerDeskState): void {
    if (!scene) {
      scene = createServerScene(
        game.quality.level === 'low' ? 'low' : 'high',
        state,
        {
          server: t('label.server'),
          pages: t('label.pages'),
          time: t('label.time'),
          page: t('screen.page'),
          clock: t('screen.time'),
          device: (client) => t(`device.${client}`),
        },
        game.reducedMotion,
      );
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    scene.set(state, highlights[0] ?? '');

    const command = commands(act, highlights);
    const toggle = (label: string, pick: ServerPick, on: boolean) => {
      const action = actionFor(pick);
      const node = command(label, targetOf(action), action);
      node.setAttribute('aria-pressed', String(on));
      return node;
    };
    const service = (id: ServerService) =>
      toggle(t(`service.${id}`), { kind: 'service', service: id }, state.services[id]);
    bench.show(
      row(
        t('row.server'),
        toggle(t(state.power ? 'power.on' : 'power.off'), { kind: 'power' }, state.power),
        service('pages'),
        service('time'),
      ),
      row(
        t('row.clients'),
        ...state.requests.map((request) => {
          const action = actionFor({ kind: 'client', request: request.id });
          const node = command(request.nome, targetOf(action), action);
          // A chi non vede la scena si dice chi ha già avuto risposta.
          if (isServed(state, request.id))
            node.setAttribute('aria-label', t('served', { name: request.nome }));
          return node;
        }),
      ),
    );
  }

  bench.onPick((ray) => {
    const hit = scene?.pick(ray);
    if (hit) act(actionFor(hit));
  });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId: targetId },
    {
      prefix: targetId,
      targets: (action) => [targetOf(action)],
      celebrate: () => bench.stage.zoom(0.85),
      selfControls(step) {
        const type = step?.actionTypes[0];
        return type ? group('cg-activity-self', make('p', 'cg-activity-touch', t(`self.${type}`))) : null;
      },
      react(action, outcome) {
        // Ogni richiesta fatta dal giocatore parte, anche se il server non saprà rispondere.
        if (action.type === 'ask' && last && outcome.feedbackKey !== 'activity.not-yet') {
          const id = String(action.id);
          scene?.send(id, answerTo(last, id));
          sent = true;
        }
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [game.text(key)] : [],
          failed: !outcome.accepted,
          cue: outcome.accepted ? 'part-place' : 'try-again',
        };
      },
      onView(view) {
        const state = view.state as ServerDeskState;
        const previous = last;
        last = state;
        highlights = view.highlights;
        draw(state);
        // Durante la dimostrazione parte la richiesta indicata, una volta sola per battuta.
        const shown = view.demo ? (highlights[0] ?? '') : '';
        if (view.demo) {
          if (shown !== beat && shown.startsWith('ask-')) {
            const id = shown.slice(4);
            scene?.send(id, answerTo(state, id));
          }
        } else if (previous && !sent) {
          for (const id of sentBetween(previous, state)) scene?.send(id, answerTo(state, id));
        }
        beat = shown;
        sent = false;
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
