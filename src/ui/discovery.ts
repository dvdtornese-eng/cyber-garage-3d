// Che cosa si è scoperto e che cosa è ancora chiuso. Senza DOM: si prova in node.
// I posti scoperti stanno nel salvataggio, in `visited`, come '<area>/<zona>'.
import {
  meets,
  type AreaDefinition,
  type Catalogue,
  type Condition,
  type GameContent,
  type GameContext,
  type Id,
  type PlacedRoom,
  type SaveState,
  type TextKey,
} from '../contracts';

export interface Zone {
  id: Id;
  nameKey: TextKey;
  min: readonly [x: number, z: number];
  max: readonly [x: number, z: number];
  /** Assente: si può entrare da subito. */
  requires?: readonly Condition[];
}

/** Zone delle aree all'aperto: coprono tutto il terreno. Le aree con stanze usano le stanze. */
export const ZONES: Readonly<Record<Id, readonly Zone[]>> = {
  campus: [
    { id: 'ingresso', nameKey: 'ui.zone.ingresso', min: [-13, -30], max: [18, -14] },
    { id: 'prato', nameKey: 'ui.zone.prato', min: [-30, -30], max: [-13, -14] },
    { id: 'globo', nameKey: 'ui.zone.globo', min: [-30, -14], max: [-5, 3] },
    { id: 'relax', nameKey: 'ui.zone.relax', min: [-30, 3], max: [-5, 30] },
    { id: 'viale', nameKey: 'ui.zone.viale', min: [-5, -14], max: [5, 30] },
    { id: 'fontana', nameKey: 'ui.zone.fontana', min: [5, -14], max: [18, 30] },
    { id: 'boschetto', nameKey: 'ui.zone.boschetto', min: [18, -30], max: [30, 30] },
  ],
};

export const placeKey = (areaId: Id, zoneId: Id): string => `${areaId}/${zoneId}`;

/** La prima zona che contiene il punto. */
export const zoneAt = <T extends Zone | PlacedRoom>(zones: readonly T[], x: number, z: number): T | null =>
  zones.find(({ min, max }) => x >= min[0] && x <= max[0] && z >= min[1] && z <= max[1]) ?? null;

export const isKnown = (save: Readonly<SaveState>, areaId: Id, zoneId: Id): boolean =>
  save.visited.includes(placeKey(areaId, zoneId));

/** Le condizioni che mancano; vuoto se è aperto. */
export const missing = (
  requires: readonly Condition[] | undefined,
  save: Readonly<SaveState>,
  content: Catalogue,
): Condition[] => (requires ?? []).filter((condition) => !meets(condition, save, content));

/** Che cosa fare per aprire, in parole. */
export function requirementText(
  condition: Condition,
  content: Pick<GameContent, 'activities' | 'objects' | 'courses'>,
  t: GameContext['text'],
): string {
  if (condition.kind === 'activity-completed' || condition.kind === 'activity-started') {
    const activity = content.activities.get(condition.activityId);
    if (activity)
      return t(condition.kind === 'activity-completed' ? 'ui.need.activity' : 'ui.need.start', {
        title: t(activity.titleKey),
      });
  }
  if (condition.kind === 'module-completed') {
    const activity = content.activities.get(condition.activityId);
    const module = activity?.modules.find((item) => item.id === condition.moduleId);
    if (activity && module)
      return t('ui.need.module', { module: t(module.titleKey), title: t(activity.titleKey) });
  }
  if (condition.kind === 'object-explored') {
    const object = content.objects.get(condition.objectId);
    if (object) return t('ui.need.object', { title: t(object.nameKey) });
  }
  if (condition.kind === 'course-completed') {
    const course = content.courses.get(condition.courseId);
    if (course) return t('ui.need.activity', { title: t(course.titleKey) });
  }
  if (condition.kind === 'count') return t(`ui.need.count.${condition.of}`, { n: condition.atLeast });
  // Le frasi cominciano tutte con «Si apre»: dalla seconda in poi non si ripete.
  if (condition.kind === 'any')
    return condition.conditions
      .map((inner) => requirementText(inner, content, t))
      .map((text, index) => (index === 0 ? text : text.replace(/^Si apre /, '')))
      .join(t('ui.need.or'));
  return t('ui.need.later');
}

/** Tutte le stanze e le zone ancora chiuse, per accorgersi di quando si aprono. */
export function lockedPlaces(
  areas: Iterable<AreaDefinition>,
  save: Readonly<SaveState>,
  content: Catalogue,
): Map<string, TextKey> {
  const locked = new Map<string, TextKey>();
  for (const area of areas)
    for (const zone of ZONES[area.id] ?? area.rooms ?? [])
      if (missing(zone.requires, save, content).length > 0)
        locked.set(placeKey(area.id, zone.id), zone.nameKey);
  return locked;
}
