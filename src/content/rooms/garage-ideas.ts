import type { InteractableDefinition, RoomDefinition, Vec3 } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena.
export const TABLE = { x: -0.4, z: 0, radius: 1 };
/** Scrivanie contro la parete nord. */
export const DESKS = [
  { x: -1.7, z: -5.3, w: 2.2, d: 0.9 },
  { x: 2, z: -5.3, w: 2.2, d: 0.9 },
] as const;
export const CHAIRS = [
  [-1.7, -4.6],
  [2, -4.35],
] as const;
export const CHAIR_RADIUS = 0.3;
/** Le cuffie sul loro supporto, sulla prima scrivania. */
export const HEADPHONES = [DESKS[0].x + 0.92, -5.45] as const;
/** La lampada dell'ombra, sul piano del tavolo dalla parte delle vetrate. */
export const LAMP = { x: TABLE.x + 0.15, z: TABLE.z + 0.78 };
/** La parete delle mappe è quella a ovest. */
export const WALL_MAP = { x: -4.95, y: 1.75, z: 0, w: 5.6, h: 2.1 };
export const SOFA = { x: -2, z: 5.2, w: 2.6, d: 0.9 };
export const POUFS = [
  [0.4, 4.4],
  [-3.9, 3.9],
] as const;
export const POUF_RADIUS = 0.42;
export const BOOKCASE = { x: 2.9, z: 5.65, w: 3, d: 0.5 };
export const PLANTS = [
  [0.15, -5.55],
  [4.5, -5.5],
  [-4.5, 5.5],
] as const;

const soon = (id: string, position: Vec3, radius: number, labelHeight: number): InteractableDefinition => ({
  id,
  labelKey: `station.${id}`,
  position,
  radius,
  labelHeight,
  highlightNode: id,
  availability: 'soon',
  actions: [],
});

export default {
  id: 'ideas',
  areaId: 'garage',
  nameKey: 'room.garage.ideas',
  center: [-15.4, 0],
  size: [10, 12],
  doors: [{ to: 'hangar', side: 'east', at: 0, width: 2.6 }],
  colliders: [
    { kind: 'circle', center: [TABLE.x, TABLE.z], radius: TABLE.radius },
    ...[...DESKS, SOFA, BOOKCASE].map(({ x, z, w, d }) => ({
      kind: 'box' as const,
      center: [x, z] as const,
      size: [w, d] as const,
    })),
    ...CHAIRS.map((center) => ({ kind: 'circle' as const, center, radius: CHAIR_RADIUS })),
    ...POUFS.map((center) => ({ kind: 'circle' as const, center, radius: POUF_RADIUS })),
    ...PLANTS.map((center) => ({ kind: 'circle' as const, center, radius: 0.35 })),
  ],
  interactables: [
    {
      ...soon('second-brain', [TABLE.x, 0, TABLE.z], 2, 2),
      availability: 'ready',
      actions: [{ labelKey: 'brain.open', kind: 'activity', activityId: 'second-brain' }],
    },
    {
      // Compare dopo il giro del tavolo.
      id: 'shadow-lamp',
      labelKey: 'station.shadow-lamp',
      position: [LAMP.x + 0.2, 0, LAMP.z + 0.55],
      radius: 0.9,
      labelHeight: 1.35,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'il-giro-del-tavolo' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'l-ombra-giusta' }],
    },
    {
      ...soon('concept-wall', [-4.6, 0, 0], 1.9, 2),
      availability: 'ready',
      actions: [
        { labelKey: 'cmap.open', kind: 'activity', activityId: 'concept-map' },
        { labelKey: 'mg-conti.title', kind: 'play', minigameId: 'i-conti-non-tornano' },
      ],
    },
    {
      ...soon('code-desk', [-1.7, 0, -5.1], 2, 1.7),
      availability: 'ready',
      actions: [{ labelKey: 'vibe.open', kind: 'activity', activityId: 'vibe-coding' }],
    },
    {
      id: 'headphones',
      labelKey: 'station.headphones',
      position: [HEADPHONES[0], 0, HEADPHONES[1] + 0.55],
      radius: 0.8,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'le-cuffie-dello-studio' } }],
      actions: [
        { labelKey: 'action.wear-headphones', kind: 'discover', discoveryId: 'le-cuffie-dello-studio' },
      ],
    },
  ],
  npcIds: ['amal-studio'],
} satisfies RoomDefinition;
