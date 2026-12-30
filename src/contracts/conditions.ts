import type { Id } from './common';
import type { SaveState } from './save';

/** Condizioni dichiarative usate da dialoghi, postazioni e attività. */
export type Condition =
  | { kind: 'flag'; flag: Id; value?: boolean }
  | { kind: 'activity-started'; activityId: Id }
  | { kind: 'activity-completed'; activityId: Id }
  | { kind: 'module-completed'; activityId: Id; moduleId: Id }
  | { kind: 'object-explored'; objectId: Id }
  | { kind: 'not'; condition: Condition };

export function meets(condition: Condition, save: SaveState): boolean {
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
    case 'not':
      return !meets(condition.condition, save);
  }
}

export const meetsAll = (conditions: readonly Condition[] | undefined, save: SaveState): boolean =>
  (conditions ?? []).every((condition) => meets(condition, save));
