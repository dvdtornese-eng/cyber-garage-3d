// Mappa concettuale: la parete con la domanda, i concetti e i fili scritti. Le regole stanno in src/simulation/concept-map.

import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
import { touchKey } from '../../explorer/touch';
import { createWorkspace } from '../../explorer/workspace';
import {
  EXTRA,
  QUESTION,
  WORDS,
  inTray,
  onBoard,
  threads,
  type MapState,
} from '../../simulation/concept-map';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { compact, createBoard, type Card, type Spot } from './board';
import { createMirror } from './mirror';

const SPOTS: Record<string, Spot> = {
  [QUESTION]: { x: 50, y: 14 },
  posti: { x: 16, y: 48 },
  occupati: { x: 50, y: 48 },
  liberi: { x: 84, y: 48 },
  [EXTRA]: { x: 50, y: 82 },
  cartello: { x: 84, y: 82 },
};

/** Sul telefono: colonne più larghe, perché fra due carte stia il cartellino con le forbici. */
export const COMPACT_SPOTS: Record<string, Spot> = {
  [QUESTION]: { x: 50, y: 11 },
  posti: { x: 15, y: 46 },
  occupati: { x: 50, y: 46 },
  liberi: { x: 85, y: 46 },
  [EXTRA]: { x: 35, y: 86 },
  cartello: { x: 85, y: 86 },
};

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'choose':
      return [String(action.card)];
    case 'collect':
      return [String(action.note)];
    case 'relate':
      return [String(action.a), String(action.b)];
    case 'unlink': {
      const [a, , b] = String(action.wire).split('>');
      return [`wire-${a}>${b}`];
    }
    default:
      return [];
  }
}

export function createMap(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey) => game.text(key);
  const space = createWorkspace(body, t('cmap.board'));
  space.surface.setAttribute('role', 'group');
  space.surface.tabIndex = -1;
  space.surface.classList.add('studio-map');
  let picked: string | null = null;
  let word: string | null = null;

  const can = (type: string) => guide.step()?.actionTypes.includes(type) ?? false;
  const act = (action: SimAction) => guide.act(action);

  function relate(a: string, b: string): void {
    picked = null;
    if (!can('relate')) return guide.say('activity.not-yet');
    if (!word) return guide.say('cmap.hint.no-word');
    act({ type: 'relate', a, word, b });
  }

  /** Dal cassetto alla parete: la domanda si sceglie, i concetti si raccolgono. */
  function hang(card: string): void {
    const state = guide.state as MapState;
    act(state.asked ? { type: 'collect', note: card } : { type: 'choose', card });
  }

  const board = createBoard(
    space.surface,
    { board: t('cmap.board'), tray: t('cmap.tray'), pin: t('cmap.act.pin'), cut: t('cmap.act.cut') },
    {
      touch(card) {
        if (guide.busy()) return;
        if (inTray(guide.state as MapState).includes(card)) return hang(card);
        if (!can('relate')) return;
        if (!picked) {
          picked = card;
          return guide.say('cmap.act.pinned');
        }
        if (picked !== card) return relate(picked, card);
        picked = null;
        guide.render();
      },
      drop: hang,
      link: relate,
      unlink(a, b) {
        const wire = threads(guide.state as MapState).find((id) => {
          const [from, , to] = id.split('>');
          return from === a && to === b;
        });
        if (wire) act({ type: 'unlink', wire });
      },
    },
  );

  function cardsOf(state: MapState): Card[] {
    const card = (id: string, place: Card['place']): Card => ({
      id,
      text: t(`cmap.card.${id}`),
      place,
      spot: (compact() ? COMPACT_SPOTS : SPOTS)[id] ?? { x: 50, y: 50 },
      title: id === QUESTION && place === 'board',
    });
    return [...onBoard(state).map((id) => card(id, 'board')), ...inTray(state).map((id) => card(id, 'tray'))];
  }

  const host = make('div');
  space.side.append(host);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'cmap',
      targets: actionTargets,
      readout(shown) {
        const state = shown as MapState;
        return group(
          'cg-activity-readout',
          make('span', '', game.text('cmap.readout.concepts', { n: state.concepts.length })),
          make('span', '', game.text('cmap.readout.sentences', { n: state.relations.length })),
        );
      },
      selfControls(step) {
        if (!step) return null;
        const parts: Node[] = [];
        if (step.actionTypes.includes('relate')) {
          const words = group(
            'cg-activity-row',
            ...WORDS.map((id) =>
              guide.toggle(t(`cmap.word.${id}`), `word-${id}`, word === id, () => {
                word = id;
                guide.render();
              }),
            ),
          );
          words.setAttribute('role', 'group');
          words.setAttribute('aria-label', t('cmap.act.word'));
          parts.push(words);
        }
        parts.push(make('p', 'cg-activity-touch', t(touchKey(game, `cmap.act.${step.actionTypes[0]}.how`))));
        return group('cg-activity-self', ...parts);
      },
      react(action, outcome) {
        const failed = !outcome.accepted;
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed,
          cue: failed ? 'try-again' : action.type === 'collect' ? 'part-pick' : 'part-place',
        };
      },
      onStep() {
        picked = null;
        word = null;
      },
      onView({ state: shown, highlights, untouched, step }) {
        const state = shown as MapState;
        const cutting = step?.actionTypes.includes('unlink') ?? false;
        const type = untouched && !picked ? step?.actionTypes[0] : undefined;
        const touchable =
          type === 'choose' || type === 'collect'
            ? inTray(state)
            : type === 'relate'
              ? onBoard(state).filter((id) => id !== QUESTION)
              : type === 'unlink'
                ? threads(state).map((id) => `wire-${id.split('>')[0]}>${id.split('>')[2]}`)
                : [];
        board.render({
          cards: cardsOf(state),
          threads: threads(state).map((id) => {
            const [a, said, b] = id.split('>') as [string, string, string];
            return { a, b, word: t(`cmap.word.${said}`), cuttable: cutting };
          }),
          linking: step?.actionTypes.includes('relate') ?? false,
          highlights: [...highlights, ...touchable],
          marked: picked ? [picked] : [],
          spare: !step?.actionTypes.some((type) => type === 'choose' || type === 'collect'),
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
