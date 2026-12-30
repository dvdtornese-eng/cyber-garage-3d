import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Plane, Scene, Vector3 } from 'three';
import { CUT_HEIGHT, meetsAll, roomAt, type AreaFactory } from '../../contracts';
import { createSight } from './sight';
import { createMaterials, type RoomFactory, type View } from './kit';
import { buildLights } from './lights';

const files = import.meta.glob<RoomFactory>('./rooms/*/index.ts', { import: 'default' });
/** Sopra ogni soffitto: non taglia niente. */
const WHOLE = 20;
/** Dall'alto, sotto questa quota si distinguono i dettagli più piccoli. */
const CLOSE = 16;

const createGarage: AreaFactory = async ({ game, definition, models }) => {
  const scene = new Scene();
  scene.background = new Color('#1d1a16');
  scene.environment = game.environment('workshop');
  scene.environmentIntensity = 0.55;
  const materials = createMaterials();
  const lights = buildLights(definition, game.quality.shadowMapSize);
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
      return { id: room.id, center, group, ...instance };
    }),
  );

  // Saracinesche dei varchi ancora chiusi.
  const shutter = new MeshStandardMaterial({ color: '#3a4254', roughness: 0.5, metalness: 0.7 });
  const gates = (definition.gates ?? []).map((gate) => {
    const [w, d] = gate.collider.kind === 'box' ? gate.collider.size : [1, 1];
    const mesh = new Mesh(new BoxGeometry(w, 2.9, d), shutter);
    mesh.position.set(gate.collider.center[0], 1.45, gate.collider.center[1]);
    mesh.name = gate.id;
    scene.add(mesh);
    return { mesh, requires: gate.requires };
  });

  const cutaway = new Plane(new Vector3(0, -1, 0), WHOLE);
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const material of [node.material].flat()) material.clippingPlanes = [cutaway];
  });

  const sight = createSight(places);
  let time = 0;
  let view: View = 'inside';
  return {
    scene,
    cutaway,
    update(delta) {
      const player = game.locate({ kind: 'player' });
      const here = player && roomAt(places, player[0], player[2]);
      const current = here ? rooms.find((room) => room.id === here.id) : undefined;
      if (current) lights.show(current.lights, current.center);
      lights.update(delta);
      const cut = cutaway.constant <= CUT_HEIGHT + 0.05;
      const seen = cut ? null : sight(game.camera);
      const next = !cut ? 'inside' : game.camera.position.y < CLOSE ? 'near' : 'far';
      if (next !== view) for (const room of rooms) room.trim?.(next);
      view = next;
      for (const room of rooms) {
        room.rim.visible = cut;
        room.group.visible = !seen || seen.has(room.id);
      }
      for (const { mesh, requires } of gates) mesh.visible = !meetsAll(requires, game.save.state);
      if (game.reducedMotion) return;
      time += delta;
      for (const room of rooms) room.animate?.(time);
    },
  };
};

export default createGarage;
