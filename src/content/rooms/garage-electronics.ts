import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza: le stesse misure stanno in scripts/stanze/elettronica.py.
const box = (x: number, z: number, w: number, d: number): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});
const circle = (x: number, z: number, radius: number): Collider => ({
  kind: 'circle',
  center: [x, z],
  radius,
});

/** Il banco del LED, al centro della parete nord. */
export const LED_BENCH = { x: 0, z: -3.5, w: 3.5, d: 0.95 };

/** Il quadro elettrico sul muro est, con lo sportello aperto: centro dell'interno. */
export const POWER_BOX = { x: 4.98, y: 1.75, z: -2.9 };

export default {
  id: 'electronics',
  areaId: 'garage',
  nameKey: 'room.garage.electronics',
  center: [-4.9, -12.4],
  size: [10, 8],
  doors: [{ to: 'hangar', side: 'south', at: 0, width: 2.2 }],
  colliders: [
    box(LED_BENCH.x, LED_BENCH.z, LED_BENCH.w, LED_BENCH.d),
    // Scaffali, cassettiera e carrello lungo la parete nord.
    box(-3.32, -3.75, 2.4, 0.6),
    box(2.65, -3.75, 1.2, 0.65),
    box(4.1, -3.6, 1.2, 0.75),
    // Banco sotto le finestre e mobile basso.
    box(-4.66, -0.35, 0.8, 4.4),
    box(4.78, 0.35, 0.55, 2.4),
    // Tavolo di montaggio.
    box(2.35, 0.95, 2.1, 1.05),
    circle(1.75, 1.95, 0.24),
    circle(2.95, 1.9, 0.24),
    circle(0.15, -2.55, 0.24),
    circle(-3.75, 0.55, 0.24),
    // Angolo della lettura.
    circle(-3.7, 2.95, 0.48),
    circle(-2.7, 3.35, 0.28),
    circle(-4.6, 3.55, 0.35),
    circle(4.55, 3.5, 0.35),
  ],
  interactables: [
    {
      id: 'electronics-bench',
      labelKey: 'station.electronics-bench',
      position: [LED_BENCH.x, 0, LED_BENCH.z + 0.3],
      radius: 1.9,
      labelHeight: 1.65,
      highlightNode: 'electronics-bench',
      availability: 'ready',
      actions: [
        { labelKey: 'action.explore-board', kind: 'explore', objectId: 'electronics-board' },
        { labelKey: 'action.build-circuit', kind: 'activity', activityId: 'led-circuit' },
        { labelKey: 'action.play-fault', kind: 'play', minigameId: 'un-guasto-solo' },
      ],
    },
    {
      // Si fa notare solo a LED acceso.
      id: 'scope',
      labelKey: 'station.scope',
      position: [1.5, 0, -2.7],
      radius: 0.8,
      availability: 'ready',
      secret: true,
      requires: [
        { kind: 'activity-completed', activityId: 'led-circuit' },
        { kind: 'not', condition: { kind: 'discovered', discoveryId: 'l-oscilloscopio-saluta' } },
      ],
      actions: [{ labelKey: 'action.look-scope', kind: 'discover', discoveryId: 'l-oscilloscopio-saluta' }],
    },
    {
      id: 'power-box',
      labelKey: 'station.power-box',
      position: [4.6, 0, POWER_BOX.z],
      radius: 1.5,
      labelHeight: 2.25,
      highlightNode: 'power-box',
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'untangle' }],
    },
  ],
  npcIds: ['ada'],
} satisfies RoomDefinition;
