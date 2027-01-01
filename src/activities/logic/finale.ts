// «Hai finito»: la scheda che prende il posto del pannello quando un'attività riesce.

import type { GameContext, Id, InteractionTarget } from '../../contracts';
import { coursesEndedBy, followedCourse, nextStep } from '../../contracts/progress';
import { button, group, make } from './dom';

/** Stanze e attività con un requisito, già aperte: la differenza fra prima e dopo è ciò che si è aperto. */
export function openThings(game: GameContext): Map<string, { kind: 'room' | 'activity'; name: string }> {
  const open = new Map<string, { kind: 'room' | 'activity'; name: string }>();
  for (const area of game.content.areas.values())
    for (const room of area.rooms ?? [])
      if (room.requires?.length && game.meets(room.requires))
        open.set(`room:${area.id}/${room.id}`, { kind: 'room', name: game.text(room.nameKey) });
  for (const activity of game.content.activities.values())
    if (activity.requires?.length && game.meets(activity.requires))
      open.set(`activity:${activity.id}`, { kind: 'activity', name: game.text(activity.titleKey) });
  return open;
}

/** I nomi di ciò che si è aperto: le stanze bastano; senza stanze nuove, le attività. */
export function openedSince(game: GameContext, before: ReadonlyMap<string, unknown>): string[] {
  const added = [...openThings(game)].filter(([id]) => !before.has(id)).map(([, thing]) => thing);
  const rooms = added.filter((thing) => thing.kind === 'room');
  return (rooms.length ? rooms : added).map((thing) => thing.name);
}

/** La prossima cosa del corso di questa attività, se c'è. */
export function following(
  game: GameContext,
  activityId: Id,
): { target: InteractionTarget; name: string } | null {
  const save = game.save.state;
  const { content } = game;
  const own = [...content.courses.values()].find(
    (course) =>
      course.trialId === activityId ||
      course.steps.some((step) => 'activityId' in step && step.activityId === activityId),
  );
  const chosen = save.course === null ? undefined : content.courses.get(save.course);
  for (const course of [chosen, own, followedCourse(save, content)]) {
    const target = course && nextStep(course, save, content);
    if (target?.kind === 'activity')
      return { target, name: game.text(content.activities.get(target.activityId)!.titleKey) };
    if (target?.kind === 'explore')
      return { target, name: game.text(content.objects.get(target.objectId)!.nameKey) };
  }
  return null;
}

export interface FinaleOptions {
  game: GameContext;
  activityId: Id;
  opened: readonly string[];
  /** La prima volta che si finisce: solo allora si annuncia il corso. */
  first: boolean;
  exit(): void;
  next(target: InteractionTarget): void;
  stay(): void;
}

export function createFinale(options: FinaleOptions): { element: HTMLElement; main: HTMLButtonElement } {
  const { game, activityId, opened } = options;
  const t = (key: string, values?: Record<string, string>) => game.text(key, values);
  const activity = game.content.activities.get(activityId)!;

  const words = make('div', 'cg-finale-words cg-display');
  words.append(make('h4', '', t(activity.titleKey)));
  // «Hai fatto» c'è se l'attività ha il suo testo `<id>.did`.
  if (game.content.texts.has(`${activityId}.did`)) {
    const did = make('p', '', ` ${t(`${activityId}.did`)}`);
    did.prepend(make('strong', '', t('finale.did')));
    words.append(did);
  }
  if (activity.learnedKeys?.length) {
    const list = make('ul');
    list.append(...activity.learnedKeys.map((key) => make('li', '', t(key))));
    words.append(make('strong', '', t('finale.know')), list);
  }
  if (opened.length)
    words.append(
      make('p', 'cg-finale-news', t('finale.opened', { names: new Intl.ListFormat('it').format(opened) })),
    );
  if (options.first)
    for (const course of coursesEndedBy(activityId, game.save.state, game.content))
      words.append(make('p', 'cg-finale-news', t('finale.course', { title: t(course.titleKey) })));

  // Il timbro: ciò che si è finito è già nel Libretto.
  words.append(make('p', 'cg-finale-stamp', t('finale.stamped')));

  const inGarage = game.save.state.location?.areaId === 'garage';
  const main = button(
    t(inGarage ? 'finale.back' : 'finale.exit'),
    'finale-exit',
    options.exit,
    'cg-btn cg-btn-primary',
  );
  const others = group('cg-activity-row');
  const next = following(game, activityId);
  if (next)
    others.append(
      button(
        t(next.target.kind === 'explore' ? 'finale.next.explore' : 'finale.next', { title: next.name }),
        'finale-next',
        () => options.next(next.target),
      ),
    );
  others.append(
    button(t('journal.open'), 'finale-journal', () => {
      game.events.emit('journal:open', {});
      options.exit();
    }),
    button(t('finale.stay'), 'finale-stay', options.stay),
  );

  return { element: group('cg-finale', words, main, others), main };
}
