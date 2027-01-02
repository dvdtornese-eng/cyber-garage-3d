// Ciò che il Libretto mostra, calcolato dal salvataggio e dai contenuti: nessuna grafica e niente di salvato.

import {
  SUBJECTS,
  courseProgress,
  isDone,
  stepTarget,
  type ActivityDefinition,
  type Condition,
  type CourseDefinition,
  type GameContent,
  type Id,
  type InteractionTarget,
  type SaveState,
  type Subject,
} from '../../contracts';
import { meetsAll } from '../../contracts/conditions';
import { roomAt } from '../../contracts/room';
import { followedCourse, nextStep } from '../../contracts/progress';

export type State = 'done' | 'open' | 'closed';

export interface Item {
  target: InteractionTarget;
  nameKey: string;
  state: State;
}

export interface Building {
  course: CourseDefinition;
  windows: Item[];
  /** Passi che mancano; 0 = corso finito. */
  missing: number;
}

export interface District {
  subject: Subject;
  buildings: Building[];
  /** Attività fuori dai corsi: favori accettati, sfide, attività libere. */
  loose: Item[];
}

/** Ciò che serve per arrivare davanti a un'attività: la sua postazione e la stanza in cui sta. `null` se non ha un posto. */
function wayTo(activity: ActivityDefinition, content: GameContent): Condition[] | null {
  for (const area of content.areas.values()) {
    const station = area.interactables.find((item) =>
      activity.stationId
        ? item.id === activity.stationId
        : item.actions.some((action) => action.kind === 'activity' && action.activityId === activity.id),
    );
    if (!station) continue;
    const [x, , z] = station.position;
    const room = roomAt(area.rooms, x, z);
    return [...(room?.requires ?? []), ...(station.requires ?? [])];
  }
  return null;
}

/** Si apre subito dal Libretto: un gioco, o un'attività la cui stanza non è ancora pronta. */
export function opensHere(target: InteractionTarget, content: GameContent): boolean {
  if (target.kind === 'play') return true;
  const activity = target.kind === 'activity' && content.activities.get(target.activityId);
  return !!activity && wayTo(activity, content) === null;
}

const conditionsOf = (activity: ActivityDefinition, content: GameContent): Condition[] => [
  ...(activity.requires ?? []),
  ...(wayTo(activity, content) ?? []),
];

function activityItem(activity: ActivityDefinition, save: SaveState, content: GameContent): Item {
  const done = save.activities[activity.id]?.completed ?? false;
  return {
    target: { kind: 'activity', activityId: activity.id },
    nameKey: activity.titleKey,
    state: done ? 'done' : meetsAll(conditionsOf(activity, content), save, content) ? 'open' : 'closed',
  };
}

function itemOf(target: InteractionTarget, save: SaveState, content: GameContent): Item | null {
  if (target.kind === 'activity') {
    const activity = content.activities.get(target.activityId);
    return activity ? activityItem(activity, save, content) : null;
  }
  if (target.kind === 'explore') {
    const object = content.objects.get(target.objectId);
    return object ? { target, nameKey: object.nameKey, state: isDone(target, save) ? 'done' : 'open' } : null;
  }
  return null;
}

export function districts(save: SaveState, content: GameContent): District[] {
  const courses = [...content.courses.values()].sort((a, b) => a.order - b.order);
  const inCourse = new Set<Id>();
  for (const course of courses) {
    for (const step of course.steps) if ('activityId' in step) inCourse.add(step.activityId);
    if (course.trialId) inCourse.add(course.trialId);
  }
  return SUBJECTS.map((subject) => ({
    subject,
    buildings: courses
      .filter((course) => course.subject === subject)
      .map((course) => {
        const targets = course.steps.map(stepTarget);
        if (course.trialId) targets.push({ kind: 'activity', activityId: course.trialId });
        const progress = courseProgress(course, save);
        return {
          course,
          windows: targets.map((target) => itemOf(target, save, content)).filter((item) => item !== null),
          missing: progress.total - progress.done,
        };
      }),
    loose: [...content.activities.values()]
      .filter((activity) => activity.subject === subject && !inCourse.has(activity.id))
      .map((activity) => activityItem(activity, save, content))
      // Ciò che non è ancora stato chiesto o scoperto non si anticipa.
      .filter((item) => item.state !== 'closed'),
  }));
}

/** «Continua: …»: il prossimo passo del corso seguito, o del primo che si può cominciare. */
export function continueWith(
  save: SaveState,
  content: GameContent,
): { course: CourseDefinition; item: Item } | null {
  const courses = [...content.courses.values()].sort(
    (a, b) => SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject) || a.order - b.order,
  );
  for (const course of [followedCourse(save, content), ...courses]) {
    const target = course && nextStep(course, save, content);
    const item = target && itemOf(target, save, content);
    // Una stanza ancora chiusa non si propone.
    if (course && item && item.state !== 'closed') return { course, item };
  }
  return null;
}

export interface Page {
  activity: ActivityDefinition;
  /** null: finita prima che il gioco ricordasse le date. */
  at: number | null;
}

/** Il diario, dal più recente; ciò che non ha data va in fondo. */
export const diary = (save: SaveState, content: GameContent): Page[] =>
  Object.entries(save.activities)
    .flatMap(([id, progress]) => {
      const activity = content.activities.get(id);
      return activity && progress.completed ? [{ activity, at: progress.lastAt }] : [];
    })
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));

/** I favori accettati e non ancora fatti. */
export const openFavours = (save: SaveState, content: GameContent) =>
  save.favours.flatMap((id) => {
    const favour = content.favours.get(id);
    return favour && !isDone(favour.target, save) ? [favour] : [];
  });

/** I favori chiusi giocando: non sono attività, ma nel Diario hanno la loro riga. */
export const favoursWon = (save: SaveState, content: GameContent) =>
  save.favours.flatMap((id) => {
    const favour = content.favours.get(id);
    return favour?.target.kind === 'play' && isDone(favour.target, save) ? [favour] : [];
  });

/** Di una cosa chiusa si dice quale attività finire prima; null se non dipende da un'attività. */
export function opensAfter(target: InteractionTarget, content: GameContent): string | null {
  if (target.kind !== 'activity') return null;
  const activity = content.activities.get(target.activityId);
  if (!activity) return null;
  const first = conditionsOf(activity, content)
    .flatMap((condition) => (condition.kind === 'any' ? condition.conditions : [condition]))
    .find((condition) => condition.kind === 'activity-completed');
  return first?.kind === 'activity-completed'
    ? (content.activities.get(first.activityId)?.titleKey ?? null)
    : null;
}
