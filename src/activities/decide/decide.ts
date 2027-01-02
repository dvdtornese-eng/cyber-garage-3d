// Banco «Decidi»: si legge, si sceglie, si vede che cosa succede. Le regole stanno nella simulazione.

import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
import { currentRound, type DecideState } from '../../simulation/decide';
import { commands, compactScreen, createBench, row } from '../bench';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { createDecideScene, type DecideScene, type Facts } from './scene';

/** Dopo una scelta giusta la scena resta a mostrarla, poi passa alla domanda dopo. */
const PAYOFF_SECONDS = 2;

export const actionTargets = (action: SimAction): string[] => [`${action.type}-${action.id}`];

export function createDecide(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey) => game.text(key);
  const bench = createBench(body, game, 'decide.scene', 0.75);
  let scene: DecideScene | null = null;
  type Round = ReturnType<typeof currentRound>;
  let before: Round | null = null;
  let later: (() => void) | null = null;
  let hold = 0;
  const act = (action: SimAction) => {
    // Chi va avanti subito non aspetta.
    hold = 0;
    guide.act(action);
  };

  function draw(state: DecideState, highlights: readonly string[]): void {
    if (!scene) {
      scene = createDecideScene(
        game.quality.level === 'low' ? 'low' : 'high',
        state.look,
        game.reducedMotion,
      );
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    // A giri si vede solo quello di adesso.
    const { readings, choices } = currentRound(state);
    // Sullo schermo, ciò che si è letto: senza il nome, che è già nella frase.
    const screen = readings.map((item) =>
      state.seen.includes(item.id) ? t(item.valueKey) : `${t(item.nameKey)}: ${t('decide.unread')}`,
    );
    const facts = (from: Round): Facts => {
      const chosen = from.choices.find((item) => item.id === state.chosen);
      return {
        cards: from.readings.map((item) => ({
          id: item.id,
          name: t(item.nameKey),
          value: state.seen.includes(item.id) ? t(item.valueKey) : '',
        })),
        right: chosen ? chosen.right : null,
      };
    };
    const round = { readings, choices };
    const show = () => scene?.set(state.mood, screen, state.seen, facts(round));
    if (before && before.choices[0]?.id !== choices[0]?.id) {
      scene.set(state.mood, screen, state.seen, facts(before));
      later = show;
      hold = PAYOFF_SECONDS;
    } else if (hold > 0) later = show;
    else show();
    before = round;
    bench.view.dataset.mood = state.mood;
    bench.view.setAttribute('aria-label', `${t('decide.scene')}: ${screen.join('. ')}`);

    const types = guide.step()?.actionTypes ?? ['read', 'choose'];
    const command = commands(act, highlights);
    const parts: HTMLElement[] = [];
    // Sul telefono lo schermo nella scena è troppo piccolo: ciò che si è letto si ripete sopra i comandi.
    const small = compactScreen();
    const heard = state.readings.filter((item) => state.seen.includes(item.id));
    if (small && heard.length > 0) {
      const words = heard.map((item) => make('span', '', t(item.valueKey)));
      const line = make('p', 'bench-screen cg-display');
      line.append(...words);
      parts.push(line);
    }
    // Lette tutte, per scegliere non servono più i loro tasti.
    const allRead = heard.length === state.readings.length;
    if (types.includes('read') && !(small && allRead && types.includes('choose')))
      parts.push(
        row(
          t('decide.readings'),
          ...readings.map((item) =>
            command(t(item.nameKey), `read-${item.id}`, { type: 'read', id: item.id }),
          ),
        ),
      );
    if (types.includes('choose'))
      parts.push(
        row(
          t('decide.choices'),
          ...choices.map((item) => {
            const node = command(t(item.nameKey), `choose-${item.id}`, { type: 'choose', id: item.id });
            node.setAttribute('aria-pressed', String(state.chosen === item.id));
            return node;
          }),
        ),
      );
    bench.show(...parts);
  }

  // Il cartellino si legge anche toccandolo, quando il passo lo chiede.
  bench.onPick((ray) => {
    const action = scene?.pick?.(ray);
    if (action && (guide.step()?.actionTypes ?? ['read']).includes('read')) act(action);
  });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('decide.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: activityId,
      targets: actionTargets,
      celebrate: () => bench.stage.zoom(0.85),
      selfControls(step) {
        if (!step) return null;
        const type = step.actionTypes.includes('choose') ? 'choose' : 'read';
        return group('cg-activity-self', make('p', 'cg-activity-touch', t(`decide.self.${type}`)));
      },
      react(action, outcome) {
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        const wrong =
          action.type === 'choose' &&
          !(outcome.session.state as DecideState).choices.find((item) => item.id === action.id)?.right;
        return {
          feedback: key ? [t(key)] : [],
          failed: wrong,
          cue: wrong ? 'try-again' : 'part-pick',
        };
      },
      onView({ state, highlights }) {
        draw(state as DecideState, highlights);
      },
    },
  );
  guide.start();

  return {
    view: { scene: bench.stage.scene, camera: bench.stage.camera },
    update(delta) {
      if (later && (hold -= delta) <= 0) {
        hold = 0;
        later();
        later = null;
      }
      scene?.update(delta);
      bench.stage.update(delta);
    },
    dispose() {
      guide.dispose();
      bench.dispose();
    },
  };
}
