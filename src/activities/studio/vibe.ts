// Vibe coding: lo schermo con la richiesta e il programma, il cartello che segue la regola, i posti da toccare.

import './board.css';
import './vibe.css';
import type { ExperienceInstance, GameContext, Id, SimAction, TextKey, ModelScope } from '../../contracts';
import { touchKey } from '../../explorer/touch';
import { createWorkspace } from '../../explorer/workspace';
import {
  BLOCKS,
  BLOCK_CHOICES,
  DIAGNOSES,
  IMPROVEMENTS,
  REQUESTS,
  SITTERS,
  built,
  counted,
  sign,
  truly,
  type VibeState,
} from '../../simulation/vibe-coding';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { createMirror, type Collect, type Item } from './mirror';

/** Chi occupa i quattro posti, nell'ordine. */
const SEATED = ['npc-ada', 'npc-miro', 'npc-tullio', 'avatar-female'] as const;

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'place':
      return [String(action.block)];
    case 'seat':
      return [`seat-${action.seat}`];
    default:
      return [String(action.card)];
  }
}

export function createVibe(
  body: HTMLElement,
  game: GameContext,
  activityId: Id,
  models: ModelScope,
): ExperienceInstance {
  const t = (key: TextKey) => game.text(key);
  const space = createWorkspace(body, t('vibe.board'));
  space.surface.setAttribute('role', 'group');
  space.surface.tabIndex = -1;

  const act = (action: SimAction) => guide.act(action);
  const can = (type: string) => guide.step()?.actionTypes.includes(type) ?? true;

  const root = make('div', 'vibe mirrored');
  // Lo schermo: la risposta preparata dell'aiutante e il programma riga per riga.
  const screen = make('div', 'vibe-screen cg-display');
  const reply = make('p', 'vibe-reply');
  reply.setAttribute('aria-live', 'polite');
  const lines = make('ol', 'vibe-program');
  screen.append(make('p', 'vibe-helper', t('vibe.helper')), reply, lines);
  screen.addEventListener('dragover', (event) => event.preventDefault());
  screen.addEventListener('drop', (event) => {
    event.preventDefault();
    const block = event.dataTransfer?.getData('text/plain');
    if (block) act({ type: 'place', block });
  });

  // Il cartello e i posti.
  const side = make('div', 'vibe-room');
  const board = make('div', 'vibe-sign');
  board.setAttribute('role', 'status');
  const lamps = (['free', 'busy'] as const).map((id) => {
    const lamp = make('span', `vibe-lamp vibe-${id}`, t(`vibe.sign.${id}`));
    board.append(lamp);
    return [id, lamp] as const;
  });
  const seats = make('div', 'vibe-seats');
  seats.setAttribute('role', 'group');
  seats.setAttribute('aria-label', t('vibe.seats'));
  const chairs = ['sofa', 'sofa', 'stool', 'stool'].map((kind, i) => {
    const seat = button(
      '',
      `seat-${i}`,
      () => {
        const state = guide.state as VibeState;
        if (!can('seat')) return guide.say('activity.not-yet');
        const next = SITTERS[(SITTERS.indexOf(state.seats[i]!) + 1) % SITTERS.length]!;
        act({ type: 'seat', seat: i, who: next });
      },
      `vibe-seat vibe-${kind}`,
    );
    seat.append(make('span', 'vibe-who'), make('span', '', t(`vibe.seat.${kind}`)));
    seats.append(seat);
    return seat;
  });
  side.append(board, seats);

  const tray = make('div', 'studio-tray vibe-cards');
  tray.setAttribute('role', 'group');
  tray.setAttribute('aria-label', t('vibe.tray'));
  root.append(screen, side, tray);
  space.surface.append(root);

  /** Le carte del passo: che cosa offrono e quale azione compie ciascuna. */
  function cards(state: VibeState, type: string | undefined): [string, SimAction][] {
    switch (type) {
      case 'ask':
        return REQUESTS.map((card) => [card, { type: 'ask', card }]);
      case 'place':
        return BLOCK_CHOICES.filter((block) => !state.blocks.includes(block)).map((block) => [
          block,
          { type: 'place', block },
        ]);
      case 'diagnose':
        return DIAGNOSES.map((card) => [card, { type: 'diagnose', card }]);
      case 'improve':
        return IMPROVEMENTS.map((card) => [card, { type: 'improve', card }]);
      default:
        return [];
    }
  }

  function draw(state: VibeState, type: string | undefined, highlights: readonly string[]): void {
    const active = document.activeElement as HTMLElement | null;
    const focused = active && root.contains(active) ? active.dataset.key : undefined;

    const said = built(state)
      ? state.rule === 'people-bags'
        ? 'bags'
        : state.rule === 'always-busy'
          ? 'always'
          : 'built'
      : state.asked
        ? 'asked'
        : 'wait';
    const words = t(`vibe.reply.${said}`);
    if (reply.textContent !== words) reply.textContent = words;

    const variant = { people: '', 'people-bags': '.bags', 'always-busy': '.always' }[state.rule];
    lines.replaceChildren(
      ...BLOCKS.map((block, i) => {
        const placed = i < state.blocks.length;
        const key = block === 'togli' ? `vibe.line.togli${variant}` : `vibe.line.${block}`;
        const line = make('li', placed ? '' : 'vibe-empty', t(placed ? key : 'vibe.line.empty'));
        if (block === 'togli' && variant) line.classList.add('vibe-changed');
        return line;
      }),
    );
    lines.hidden = !state.asked;

    const shown = sign(state);
    for (const [id, lamp] of lamps) lamp.classList.toggle('vibe-on', shown === id);
    board.setAttribute('aria-label', `${t('vibe.sign.label')}: ${t(`vibe.sign.${shown ?? 'off'}`)}`);

    chairs.forEach((seat, i) => {
      const who = state.seats[i]!;
      seat.dataset.who = who;
      seat.disabled = !built(state);
      seat.classList.toggle('studio-hint', highlights.includes(`seat-${i}`));
      seat.setAttribute(
        'aria-label',
        `${seat.lastElementChild!.textContent} ${i + 1}: ${t(`vibe.who.${who}`)}`,
      );
    });

    tray.replaceChildren(
      ...cards(state, type).map(([id, action]) => {
        const note = button(t(`vibe.card.${id}`), `card-${id}`, () => act(action), 'studio-note');
        const card = group('studio-card', note);
        card.dataset.card = id;
        card.classList.toggle('studio-hint', highlights.includes(id));
        if (action.type === 'place') {
          note.draggable = true;
          note.addEventListener('dragstart', (event) => event.dataTransfer?.setData('text/plain', id));
        }
        return card;
      }),
    );
    tray.hidden = tray.childElementCount === 0;

    // Il fuoco resta dov'era; se la carta non c'è più, passa alla prima.
    if (focused !== undefined && !root.contains(document.activeElement))
      (
        root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`) ??
        root.querySelector<HTMLElement>('button:not(:disabled)')
      )?.focus();
  }

  const host = make('div');
  space.side.append(host);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'vibe',
      targets: actionTargets,
      readout(value, moduleIndex) {
        const state = value as VibeState;
        if (moduleIndex < 2) return null;
        return group(
          'cg-activity-readout',
          make('span', '', game.text('vibe.readout.counted', { n: counted(state) })),
          make('span', '', game.text('vibe.readout.truly', { n: truly(state) })),
        );
      },
      selfControls(step) {
        if (!step) return null;
        return group(
          'cg-activity-self',
          make('p', 'cg-activity-touch', t(touchKey(game, `vibe.act.${step.actionTypes[0]}.how`))),
        );
      },
      react(action, outcome) {
        const failed = !outcome.accepted;
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed,
          cue: failed ? 'try-again' : action.type === 'seat' ? 'part-pick' : 'part-place',
        };
      },
      // Il cartello che cambia scritta si sente.
      cue(before, after) {
        const [was, is] = [sign(before as VibeState), sign(after as VibeState)];
        return was !== is && is === 'free' ? 'led-on' : undefined;
      },
      onView({ state, highlights, untouched, step }) {
        const type = step?.actionTypes[0];
        const touchable = !untouched
          ? []
          : type === 'seat'
            ? chairs.map((_, i) => `seat-${i}`)
            : cards(state as VibeState, type).map(([id]) => id);
        draw(state as VibeState, type, [...highlights, ...touchable]);
      },
    },
  );
  guide.start();

  /** Schermo, cartello, posti e carte, per il loro doppio in 3D. */
  const collect: Collect = (measure) => {
    const items: Item[] = [
      { ...measure(screen), kind: 'monitor' },
      { ...measure(side), kind: 'mat' },
      { ...measure(board), kind: 'sign' },
    ];
    for (const [id, lamp] of lamps)
      items.push({
        ...measure(lamp),
        kind: 'lamp',
        state: `${id}:${lamp.classList.contains('vibe-on') ? 'on' : 'off'}`,
      });
    chairs.forEach((seat, i) =>
      items.push({
        ...measure(seat),
        kind: 'seat',
        state: `${i < 2 ? 'sofa' : 'stool'}:${seat.dataset.who}:${i}`,
      }),
    );
    if (!tray.hidden) {
      items.push({ ...measure(tray), kind: 'tray' });
      for (const card of tray.children) items.push({ ...measure(card), kind: 'paper' });
    }
    return items;
  };
  const mirror = createMirror(game, collect);
  // Chi si siede sono persone del Garage, non sagome: arrivano appena il modello è pronto.
  let closed = false;
  SEATED.forEach((id, seat) => {
    void models.load(id).then((model) => {
      if (!closed) mirror.seatFigure(seat, model);
    });
  });

  return {
    view: mirror.view,
    update: () => mirror.update(),
    dispose() {
      closed = true;
      mirror.dispose();
      guide.dispose();
      root.remove();
      space.dispose();
    },
  };
}
