// Ciò che il Libretto, la mappa e i banchi devono sapere allo stesso modo: il prossimo passo, le competenze, che cosa
// si può fare a una postazione. Si calcola dal salvataggio, non si salva.

import type { ActivityDefinition } from './activity';
import type { Id } from './common';
import { meetsAll, type Catalogue } from './conditions';
import { courseProgress, isDone, stepTarget, type CourseDefinition } from './courses';
import type { ActivityProgress, SaveState } from './save';
import { startState, type Simulation } from './simulation';
import type { InteractionTarget } from './world';

/** La prossima cosa da fare in un corso; null se è finito o se ciò che resta è ancora chiuso. */
export function nextStep(
  course: CourseDefinition,
  save: SaveState,
  content: Catalogue,
): InteractionTarget | null {
  if (!meetsAll(course.requires, save, content)) return null;
  const open = (id: Id) => meetsAll(content.activities.get(id)?.requires, save, content);
  const left = course.steps.filter((step) => !step.optional && !isDone(stepTarget(step), save));
  for (const step of left) {
    if ('objectId' in step || open(step.activityId)) return stepTarget(step);
  }
  const { trialId } = course;
  return left.length === 0 && trialId && !save.activities[trialId]?.completed && open(trialId)
    ? { kind: 'activity', activityId: trialId }
    : null;
}

/** Il corso scelto, oppure quello dell'attività lasciata a metà. */
export function followedCourse(save: SaveState, content: Catalogue): CourseDefinition | null {
  const chosen = save.course === null ? undefined : content.courses.get(save.course);
  if (chosen) return chosen;
  const started = (id: Id | undefined) => id !== undefined && save.activities[id]?.completed === false;
  for (const course of content.courses.values())
    if (
      started(course.trialId) ||
      course.steps.some((step) => 'activityId' in step && started(step.activityId))
    )
      return course;
  return null;
}

/** Vista: la insegna una guidata finita. Provata: usata in un caso risolto. Tua: due casi diversi risolti da soli. */
export type SkillState = 'unknown' | 'seen' | 'tried' | 'yours';

export function skillState(skillId: Id, save: SaveState, content: Catalogue): SkillState {
  let state: SkillState = 'unknown';
  let alone = 0;
  for (const id in save.activities) {
    const activity = content.activities.get(id);
    const progress = save.activities[id]!;
    if (!progress.completed || !activity?.skills?.includes(skillId)) continue;
    if ((activity.kind ?? 'guided') === 'guided') {
      if (state === 'unknown') state = 'seen';
      continue;
    }
    state = 'tried';
    if (Object.values(progress.completionMode).every((mode) => mode === 'self')) alone++;
  }
  return alone >= 2 ? 'yours' : state;
}

/**
 * Ciò che una postazione propone oltre alle sue azioni fisse: prima i favori, poi il prossimo passo di ogni
 * corso, poi le attività libere. Un favore che si apre solo dopo il sì lo dice in `requires` (`favour-offered`). Il resto si sceglie dal Libretto: un banco con dieci casi non mostra dieci voci.
 */
export function activitiesAt(stationId: Id, save: SaveState, content: Catalogue): ActivityDefinition[] {
  const favours: ActivityDefinition[] = [];
  const others: ActivityDefinition[] = [];
  const inCourse = new Set<Id>();
  const next = new Set<Id>();
  for (const course of content.courses.values()) {
    for (const step of course.steps) if ('activityId' in step) inCourse.add(step.activityId);
    if (course.trialId) inCourse.add(course.trialId);
    const step = nextStep(course, save, content);
    if (step?.kind === 'activity') next.add(step.activityId);
  }
  for (const activity of content.activities.values()) {
    if (activity.stationId !== stationId || save.activities[activity.id]?.completed) continue;
    if (!meetsAll(activity.requires, save, content)) continue;
    if (activity.kind === 'favour') favours.push(activity);
    else if (next.has(activity.id) || !inCourse.has(activity.id)) others.push(activity);
  }
  return [...favours, ...others];
}

/** Corsi che questa attività ha appena completato. */
export const coursesEndedBy = (activityId: Id, save: SaveState, content: Catalogue): CourseDefinition[] =>
  [...content.courses.values()].filter(
    (course) =>
      (course.trialId === activityId ||
        course.steps.some((step) => 'activityId' in step && step.activityId === activityId)) &&
      courseProgress(course, save).completed,
  );

/** Da capo, per «Rifai»: dal primo passo, con la situazione di partenza. Ciò che è completato resta completato. */
export function restarted(
  activity: ActivityDefinition,
  simulation: Simulation,
  progress: ActivityProgress,
): ActivityProgress {
  const [module] = activity.modules;
  return {
    ...progress,
    activityVersion: activity.version,
    simulationVersion: simulation.version,
    current: { moduleId: module!.id, stepId: module!.steps[0]!.id },
    checkpoint: startState(simulation, activity),
  };
}
