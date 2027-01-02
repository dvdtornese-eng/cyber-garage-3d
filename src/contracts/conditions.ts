import { courseProgress, isDone, type Subject } from './courses';
import type { Id } from './common';
import type { GameContent } from './content';
import type { SaveState } from './save';

/** Condizioni dichiarative usate da dialoghi, postazioni, stanze, attività, corsi e scoperte. */
export type Condition =
  | { kind: 'flag'; flag: Id; value?: boolean }
  | { kind: 'activity-started'; activityId: Id }
  | { kind: 'activity-completed'; activityId: Id }
  | { kind: 'module-completed'; activityId: Id; moduleId: Id }
  | { kind: 'object-explored'; objectId: Id }
  | { kind: 'course-completed'; courseId: Id }
  /** Il favore è stato offerto, anche se non è ancora fatto. */
  | { kind: 'favour-offered'; favourId: Id }
  | { kind: 'discovered'; discoveryId: Id }
  /** '<area>' oppure '<area>/<stanza o zona>'. */
  | { kind: 'visited'; place: string }
  /** Almeno `levels` livelli vinti (1 se non si dice). */
  | { kind: 'minigame-done'; minigameId: Id; levels?: number }
  /** `subject` vale solo per i casi. Un minigioco conta dal primo livello vinto. */
  | { kind: 'count'; of: 'case' | 'favour' | 'discovery' | 'minigame'; atLeast: number; subject?: Subject }
  | { kind: 'not'; condition: Condition }
  /** Ne basta una. */
  | { kind: 'any'; conditions: readonly Condition[] };

/** I soli contenuti che servono per valutare una condizione. */
export type Catalogue = Pick<GameContent, 'activities' | 'courses' | 'favours'>;

export function meets(condition: Condition, save: SaveState, content: Catalogue): boolean {
  switch (condition.kind) {
    case 'flag':
      return (save.world.flags[condition.flag] ?? false) === (condition.value ?? true);
    case 'activity-started':
      return condition.activityId in save.activities;
    case 'activity-completed':
      return save.activities[condition.activityId]?.completed ?? false;
    case 'module-completed':
      return save.activities[condition.activityId]?.completedModules.includes(condition.moduleId) ?? false;
    case 'object-explored':
      return save.exploredObjects.includes(condition.objectId);
    case 'course-completed': {
      const course = content.courses.get(condition.courseId);
      return course !== undefined && courseProgress(course, save).completed;
    }
    case 'favour-offered':
      return save.favours.includes(condition.favourId);
    case 'discovered':
      return condition.discoveryId in save.discoveries;
    case 'visited':
      return save.visited.includes(condition.place);
    case 'minigame-done':
      return (save.minigames[condition.minigameId]?.reached ?? 0) >= (condition.levels ?? 1);
    case 'count':
      return count(condition, save, content) >= condition.atLeast;
    case 'not':
      return !meets(condition.condition, save, content);
    case 'any':
      return condition.conditions.some((inner) => meets(inner, save, content));
  }
}

function count(
  { of, subject }: Extract<Condition, { kind: 'count' }>,
  save: SaveState,
  { activities, favours }: Catalogue,
): number {
  if (of === 'discovery') return Object.keys(save.discoveries).length;
  let total = 0;
  if (of === 'minigame') {
    for (const id in save.minigames) if (save.minigames[id]!.reached > 0) total++;
    return total;
  }
  if (of === 'favour') {
    for (const favour of favours.values()) if (isDone(favour.target, save)) total++;
    return total;
  }
  for (const id in save.activities) {
    const activity = activities.get(id);
    if (save.activities[id]!.completed && activity?.kind === of && (!subject || activity.subject === subject))
      total++;
  }
  return total;
}

/** Nei moduli c'è la scorciatoia `game.meets(condizioni)`. */
export const meetsAll = (
  conditions: readonly Condition[] | undefined,
  save: SaveState,
  content: Catalogue,
): boolean => (conditions ?? []).every((condition) => meets(condition, save, content));
