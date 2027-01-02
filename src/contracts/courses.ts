import type { Id, TextKey, Vec3 } from './common';
import type { Condition } from './conditions';
import type { SaveState } from './save';
import type { InteractionTarget } from './world';

/** Le materie. Il nome sta nel testo `subject.<id>`. Da non confondere con le aree, che sono luoghi. */
export const SUBJECTS = [
  'electronics',
  'robotics',
  'network',
  'printing',
  'drones',
  'ideas',
  'workshop',
  'nature',
  // Il piano di sotto.
  'security',
  'forensics',
  'servers',
  'radio',
  'energy',
  'virtual',
] as const;
export type Subject = (typeof SUBJECTS)[number];

/** Corso: src/content/courses/<id>.ts. Un elenco di cose da fare con una promessa. */
export interface CourseDefinition {
  id: Id;
  subject: Subject;
  level: 'basic' | 'intermediate' | 'advanced';
  /** Posto nel catalogo della materia, da 1. */
  order: number;
  titleKey: TextKey;
  /** «Alla fine sai…». */
  promiseKey: TextKey;
  /** Chi lo segue. */
  guideId: Id;
  requires?: readonly Condition[];
  /** L'ordine è quello consigliato: che cosa si può già fare lo dicono le condizioni di ogni attività. */
  steps: readonly CourseStep[];
  /** Prova finale, fuori da `steps`. Assente: il corso è ancora in costruzione e non si può finire. */
  trialId?: Id;
}

export type CourseStep = { optional?: true } & ({ activityId: Id } | { objectId: Id });

/** Competenza: src/content/skills/<materia>.ts, in un elenco. Il nome è una frase: «So riparare un circuito». */
export interface SkillDefinition {
  id: Id;
  subject: Subject;
  nameKey: TextKey;
}

/**
 * Favore: src/content/favours/<luogo>.ts, in un elenco. Lo chiede una persona, con l'effetto `offer` di un dialogo.
 * È fatto quando è fatto `target`, anche se ci si è arrivati prima che lo chiedessero.
 */
export interface FavourDefinition {
  id: Id;
  /** Chi lo chiede. */
  npcId: Id;
  titleKey: TextKey;
  /** Che cosa serve, in una frase. */
  summaryKey: TextKey;
  target: InteractionTarget;
}

/** Scoperta: src/content/discoveries/<luogo>.ts, in un elenco. Non serve mai per andare avanti in un corso. */
export interface DiscoveryDefinition {
  id: Id;
  titleKey: TextKey;
  /** Indizio mostrato nell'album finché non si trova. */
  clueKey: TextKey;
  storyKey: TextKey;
  trigger: DiscoveryTrigger;
  /** Ciò che la scheda della scoperta propone di aprire. */
  opens?: InteractionTarget;
}

export type DiscoveryTrigger =
  /** La svela un'azione `discover` di una postazione, un dialogo, oppure il codice con `game.discover(id)`. */
  | { kind: 'found' }
  /** Restare in un punto, se serve accovacciati o seduti. */
  | {
      kind: 'stay';
      areaId: Id;
      position: Vec3;
      radius: number;
      posture?: Posture;
      seconds?: number;
    }
  /** Quando le condizioni valgono tutte. */
  | { kind: 'when'; conditions: readonly Condition[] };

export type Posture = 'stand' | 'crouch' | 'sit';

/** Fatto almeno una volta: attività completata, oggetto esplorato, primo livello vinto, scoperta trovata. */
export function isDone(target: InteractionTarget, save: SaveState): boolean {
  switch (target.kind) {
    case 'activity':
      return save.activities[target.activityId]?.completed ?? false;
    case 'explore':
      return save.exploredObjects.includes(target.objectId);
    case 'play':
      return (save.minigames[target.minigameId]?.reached ?? 0) > (target.level ?? 0);
    case 'discover':
      return target.discoveryId in save.discoveries;
    default:
      return false;
  }
}

export const stepTarget = (step: CourseStep): InteractionTarget =>
  'activityId' in step
    ? { kind: 'activity', activityId: step.activityId }
    : { kind: 'explore', objectId: step.objectId };

/** A che punto è un corso. Si calcola sempre, non si salva mai. I passi facoltativi non contano. */
export function courseProgress(course: CourseDefinition, save: SaveState) {
  const needed: CourseStep[] = course.steps.filter((step) => !step.optional);
  if (course.trialId !== undefined) needed.push({ activityId: course.trialId });
  const done = needed.filter((step) => isDone(stepTarget(step), save)).length;
  return { done, total: needed.length, completed: course.trialId !== undefined && done === needed.length };
}
