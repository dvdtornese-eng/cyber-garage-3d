import type {
  AreaDefinition,
  Condition,
  GameContent,
  Id,
  InteractionAction,
  InteractionTarget,
  Pose,
} from '../contracts';
import { createNavigator } from '../navigation';

const same = (action: InteractionAction, target: InteractionTarget): boolean => {
  switch (target.kind) {
    case 'activity':
      return action.kind === 'activity' && action.activityId === target.activityId;
    case 'explore':
      return action.kind === 'explore' && action.objectId === target.objectId;
    case 'play':
      return action.kind === 'play' && action.minigameId === target.minigameId;
    case 'discover':
      return action.kind === 'discover' && action.discoveryId === target.discoveryId;
    case 'talk':
      return action.kind === 'talk' && action.npcId === target.npcId;
    case 'travel':
      return false;
  }
};

interface Spot {
  area: AreaDefinition;
  /** Uno dei due: la postazione o la persona. */
  interactableId: Id | null;
  npcId: Id | null;
  x: number;
  z: number;
  radius: number;
}

/** La postazione che apre una cosa, oppure la persona con cui parlare. */
export function spotOf(target: InteractionTarget, content: GameContent): Spot | null {
  const stationId: Id | undefined =
    target.kind === 'activity' ? content.activities.get(target.activityId)?.stationId : undefined;
  for (const area of content.areas.values()) {
    const station = area.interactables.find((item) =>
      stationId ? item.id === stationId : item.actions.some((action) => same(action, target)),
    );
    if (station)
      return {
        area,
        interactableId: station.id,
        npcId: null,
        x: station.position[0],
        z: station.position[2],
        radius: station.radius,
      };
    const npc =
      target.kind === 'talk' && area.npcIds.includes(target.npcId) && content.npcs.get(target.npcId);
    if (npc)
      return {
        area,
        interactableId: null,
        npcId: npc.id,
        x: npc.start.position[0],
        z: npc.start.position[2],
        radius: 2,
      };
  }
  return null;
}

/** Dove mettersi, rivolti verso la cosa. null se non c'è, o se a piedi non ci si arriverebbe: un varco è ancora chiuso. */
export function standingBy(
  target: InteractionTarget,
  content: GameContent,
  meets: (conditions: readonly Condition[]) => boolean,
): (Pick<Spot, 'area' | 'interactableId' | 'npcId'> & { pose: Pose }) | null {
  const spot = spotOf(target, content);
  if (!spot) return null;
  const { area, interactableId, npcId, x, z, radius } = spot;
  const navigator = createNavigator(area);
  for (const gate of area.gates ?? [])
    if (!meets(gate.requires)) navigator.setObstacle(gate.id, gate.collider);
  const [fromX, y, fromZ] = area.spawns.default.position;
  const end = navigator.findPath({ x: fromX, z: fromZ }, { x, z }).points.at(-1);
  if (!end) return null;
  const distance = Math.hypot(x - end.x, z - end.z);
  if (distance > radius) return null;
  const heading = distance > 0.01 ? Math.atan2(x - end.x, z - end.z) : area.spawns.default.heading;
  return { area, interactableId, npcId, pose: { position: [end.x, y, end.z], heading } };
}
