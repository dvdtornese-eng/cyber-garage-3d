import { Box3, Color, Group, Mesh, Plane, Scene, Vector3 } from 'three';
import { CUT_HEIGHT, roomAt, type AreaFactory } from '../../contracts';
import { createSight } from './sight';
import { createMaterials, type RoomFactory, type View } from './kit';
import { buildLights } from './lights';
import { createShutter } from './shutter';
import { createLookout, outerWalls, panesOf, placeOutside } from './windows';
import { underTheSun } from '../../rendering/daylight';
import { SUN } from '../campus/sky';
import createOutlook from '../outlook';

const files = import.meta.glob<RoomFactory>('./rooms/*/index.ts', { import: 'default' });
/** Sopra ogni soffitto: non taglia niente. */
const WHOLE = 20;
/** Oltre queste distanze dalla camera i puntini, e poi i dettagli, di una stanza non si distinguono, in metri. */
const CLOSE = 5.5;
const DISTANT = 10;
const REMOTE = 18;
/** Lo stesso per la vista dall'alto con tutta la pianta. */
const OVERVIEW = 11;
/** Chi sta su una soglia sporge nella stanza accanto, in metri. */
const BODY = 0.6;
/** Oltre questa distanza dal vetro i dettagli della piazza non si disegnano, in metri. */
const CLEAR = 14;
/** Oltre l'orizzonte che si vede dalle finestre, in metri. */
const OUTSIDE = 130;

const createGarage: AreaFactory = async ({ game, definition, models }) => {
  const scene = new Scene();
  scene.background = new Color('#1d1a16');
  scene.environment = game.environment('workshop');
  scene.environmentIntensity = 0.55;
  const materials = createMaterials();
  const lights = buildLights(definition);
  lights.shadows(game.quality.shadowMapSize);
  scene.add(...lights.objects);

  const places = definition.rooms ?? [];
  const rooms = await Promise.all(
    places.map(async (room) => {
      const load = files[`./rooms/${room.id}/index.ts`];
      if (!load) throw new Error(`Manca src/world/garage/rooms/${room.id}/index.ts`);
      const create = await load();
      const instance = await create({ game, definition, room, materials, models });
      const center = [(room.min[0] + room.max[0]) / 2, (room.min[1] + room.max[1]) / 2] as const;
      const group = new Group().add(...instance.objects);
      group.name = `room-${room.id}`;
      group.position.set(center[0], 0, center[1]);
      scene.add(group);
      const box = new Box3(
        new Vector3(room.min[0], 0, room.min[1]),
        new Vector3(room.max[0], CUT_HEIGHT, room.max[1]),
      );
      const panes = (instance.glass ?? []).flatMap(panesOf);
      return { id: room.id, center, box, panes, view: undefined as View | undefined, group, ...instance };
    }),
  );

  // Saracinesche dei varchi ancora chiusi.
  const shutter = createShutter();
  const gates = (definition.gates ?? []).map(({ id, collider, requires }) => {
    const object = shutter(collider);
    object.name = id;
    scene.add(object);
    return { object, requires };
  });

  const cutaway = new Plane(new Vector3(0, -1, 0), WHOLE);
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const material of [node.material].flat()) material.clippingPlanes = [cutaway];
  });

  // Dopo il piano di taglio, che non lo riguarda: nella vista dall'alto non si disegna affatto.
  const outlook = await createOutlook(game);
  // Un gradino sotto i pavimenti.
  outlook.object.position.y = -0.1;
  const place = placeOutside(outlook.object, places);
  const walls = outerWalls(places);
  underTheSun(walls, SUN);
  const outside = new Group().add(outlook.object, walls);
  // Dopo le stanze: si dipinge solo ciò che i vetri lasciano vedere.
  outside.renderOrder = 1;
  scene.add(outside);
  const lookout = createLookout();

  const sight = createSight(places, (id) => game.meets(places.find((place) => place.id === id)?.requires));
  let time = 0;
  /** Stanze in vista; null: tutte, dall'alto. */
  let seen: ReadonlyMap<string, number> | null = null;
  return {
    scene,
    cutaway,
    reach: OUTSIDE,
    sees: (x, z) =>
      !seen ||
      places.some(
        ({ id, min, max }) =>
          seen!.has(id) && x > min[0] - BODY && x < max[0] + BODY && z > min[1] - BODY && z < max[1] + BODY,
      ),
    update(delta) {
      const player = game.locate({ kind: 'player' });
      const here = player && roomAt(places, player[0], player[2]);
      const current = here ? rooms.find((room) => room.id === here.id) : undefined;
      if (current) lights.show(current.lights, current.center);
      lights.shadows(game.quality.shadowMapSize);
      lights.update(delta);
      const cut = cutaway.constant <= CUT_HEIGHT + 0.05;
      lights.cover(cut || !here ? undefined : here);
      seen = cut ? null : sight.look(game.camera);
      // Con la camera dietro un muro della stanza, che da lì non si disegna, le porte non limitano più la vista.
      const { x, z } = game.camera.position;
      const narrowed = seen && here && roomAt([here], x, z);
      // A qualità bassa ciò che non è nella stanza si semplifica a metà distanza.
      const coarse = game.quality.level === 'low' ? 2 : 1;
      for (const room of rooms) {
        const away =
          coarse * Math.max(room.box.distanceToPoint(game.camera.position), seen?.get(room.id) ?? 0);
        const view = cut
          ? away < OVERVIEW
            ? 'near'
            : 'far'
          : away < CLOSE
            ? 'inside'
            : away < DISTANT
              ? 'across'
              : away < REMOTE
                ? 'distant'
                : 'remote';
        if (view !== room.view) room.trim?.(view);
        room.view = view;
        room.rim.visible = cut;
        for (const glass of room.glass ?? []) glass.visible = !cut;
        room.group.visible = !seen || seen.has(room.id);
        if (room.group.visible)
          for (const { mesh, box } of room.pieces ?? [])
            mesh.visible = mesh.geometry.drawRange.count > 0 && (!narrowed || sight.through(room.id, box));
      }
      const { distance, facade } = lookout(game.camera, rooms, sight.through);
      outside.visible = !cut && distance < Infinity;
      outlook.details.visible = coarse * distance < CLEAR;
      if (outside.visible) place(facade);
      for (const { object, requires } of gates) object.visible = !game.meets(requires);
      for (const room of rooms) room.watch?.();
      if (game.reducedMotion) return;
      time += delta;
      if (outside.visible) outlook.update?.(time);
      for (const room of rooms) room.animate?.(time);
    },
  };
};

export default createGarage;
