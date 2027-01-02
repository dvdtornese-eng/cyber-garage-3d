// Second brain: collega la bacheca e il pannello guidato. Le regole stanno in src/simulation/second-brain.

import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
import { touchKey } from '../../explorer/touch';
import { createWorkspace } from '../../explorer/workspace';
import {
  CUTS,
  LONG_NOTE,
  PIECES,
  SEAT_CHOICES,
  TRAY,
  linkId,
  onBoard,
  type BrainState,
} from '../../simulation/second-brain';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { compact, createBoard, type Card, type Spot } from './board';
import { createMirror } from './mirror';

/** Dove si appende ogni foglietto: le coppie da collegare stanno affiancate, il filo non copre le parole. */
const SPOTS: Record<string, Spot> = {
  posti: { x: 20, y: 22 },
  zaino: { x: 53, y: 22 },
  orari: { x: 84, y: 26 },
  abitudini: { x: 20, y: 62 },
  rocco: { x: 53, y: 62 },
  cartello: { x: 83, y: 68 },
  [LONG_NOTE]: { x: 65, y: 70 },
};

/** Sul telefono la bacheca è bassa: due colonne, e a destra la nota lunga finché è intera. */
export const COMPACT_SPOTS: Record<string, Spot> = {
  orari: { x: 27, y: 18 },
  posti: { x: 27, y: 51 },
  abitudini: { x: 27, y: 84 },
  cartello: { x: 73, y: 18 },
  zaino: { x: 73, y: 51 },
  rocco: { x: 73, y: 84 },
  [LONG_NOTE]: { x: 72, y: 50 },
};

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'collect':
    case 'follow':
      return [String(action.note)];
    case 'cut':
      return [`cut-${action.at}`];
    case 'link':
      return [String(action.a), String(action.b)];
    default:
      return [];
  }
}

export function createBrain(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey) => game.text(key);
  const space = createWorkspace(body, t('brain.board'));
  space.surface.setAttribute('role', 'group');
  space.surface.tabIndex = -1;
  /** Primo foglietto scelto per tirare un filo. */
  let picked: string | null = null;

  const can = (type: string) => guide.step()?.actionTypes.includes(type) ?? type === 'link';
  const act = (action: SimAction) => guide.act(action);

  function link(a: string, b: string): void {
    picked = null;
    if (!can('link')) return guide.say('activity.not-yet');
    act({ type: 'link', a, b });
  }

  const board = createBoard(
    space.surface,
    {
      board: t('brain.board'),
      tray: t('brain.tray'),
      pin: t('brain.act.pin'),
      cut: t('brain.act.cut'),
    },
    {
      touch(note) {
        if (guide.busy()) return;
        const state = guide.state as BrainState;
        if (!state.board.includes(note) && TRAY.includes(note as (typeof TRAY)[number]))
          return act({ type: 'collect', note });
        if (can('follow')) return act({ type: 'follow', note });
        if (!can('link')) return;
        if (!picked) {
          picked = note;
          return guide.say('brain.act.pinned');
        }
        if (picked !== note) return link(picked, note);
        picked = null;
        guide.render();
      },
      drop: (note) => act({ type: 'collect', note }),
      link,
      cut: (at) => act({ type: 'cut', at }),
    },
  );

  function cardsOf(state: BrainState): Card[] {
    const up = onBoard(state);
    const card = (id: string, place: Card['place']): Card => ({
      id,
      text: id === LONG_NOTE ? '' : t(`brain.note.${id}`),
      place,
      spot: (compact() ? COMPACT_SPOTS : SPOTS)[id] ?? { x: 50, y: 50 },
      ...(id === LONG_NOTE && {
        pieces: PIECES.map((_, i) => ({
          text: t(`brain.long.${i + 1}`),
          cut: state.cuts.includes(CUTS[i]!),
        })),
      }),
    });
    return [
      ...up.map((id) => card(id, 'board')),
      ...TRAY.filter((id) => !up.includes(id)).map((id) => card(id, 'tray')),
    ];
  }

  function howTo(): TextKey {
    const type = guide.step()?.actionTypes[0];
    if (type === 'collect' || type === 'cut' || type === 'follow') return `brain.act.${type}.how`;
    return 'brain.act.link.how';
  }

  const host = make('div');
  space.side.append(host);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'brain',
      targets: actionTargets,
      readout(shown) {
        const state = shown as BrainState;
        return group(
          'cg-activity-readout',
          make('span', '', game.text('brain.readout.notes', { n: onBoard(state).length })),
          make('span', '', game.text('brain.readout.links', { n: state.links.length })),
          ...(state.seats === null
            ? []
            : [make('span', '', game.text('brain.readout.seats', { n: state.seats }))]),
        );
      },
      selfControls(step) {
        const parts: Node[] = [make('p', 'cg-activity-touch', t(touchKey(game, howTo())))];
        if (step?.actionTypes.includes('answer')) {
          const choices = group(
            'cg-activity-row',
            ...SEAT_CHOICES.map((seats) =>
              button(game.text('brain.act.answer', { n: seats }), `answer-${seats}`, () =>
                act({ type: 'answer', seats }),
              ),
            ),
          );
          choices.setAttribute('role', 'group');
          choices.setAttribute('aria-label', t('brain.act.answer.group'));
          parts.splice(0, 1, choices);
        }
        return group('cg-activity-self', ...parts);
      },
      react(action, outcome) {
        const failed = !outcome.accepted;
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed,
          cue: failed ? 'try-again' : action.type === 'link' ? 'part-place' : 'part-pick',
        };
      },
      onStep() {
        picked = null;
      },
      onView({ state: shown, highlights, untouched, step }) {
        const state = shown as BrainState;
        // Appese o tirate a scelta: si indica tutto ciò che si tocca, mai la risposta.
        const type = untouched && !picked ? step?.actionTypes[0] : undefined;
        const touchable =
          type === 'collect'
            ? TRAY.filter((id) => !onBoard(state).includes(id))
            : type === 'link'
              ? onBoard(state)
              : [];
        const followed = new Set(state.path.slice(1).map((note, i) => linkId(state.path[i]!, note)));
        board.render({
          cards: cardsOf(state),
          threads: state.links.map((id) => {
            const [a, b] = id.split('+') as [string, string];
            return { a, b, followed: followed.has(id) };
          }),
          linking: step ? step.actionTypes.includes('link') : true,
          highlights: [...highlights, ...touchable],
          marked: picked ? [picked] : state.path,
          spare: !step?.actionTypes.includes('collect'),
        });
      },
    },
  );
  guide.start();
  const mirror = createMirror(game, board.collect);

  return {
    view: mirror.view,
    update: () => mirror.update(),
    dispose() {
      mirror.dispose();
      guide.dispose();
      board.dispose();
      space.dispose();
    },
  };
}
