// Droni: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/droni.py).
// Qui il drone arancione vola dentro gli anelli e gli schermi mostrano la sua rotta.

import {
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../../../assets/rooms/drones-light.webp?url';
import light from '../../../../assets/rooms/drones-light.json';
import { BUILD_BENCH, CONSOLE } from '../../../../content/rooms/garage-drones';
import { bakedRoom } from '../../baked-room';
import type { RoomFactory } from '../../kit';
import { createFlight, flyAt, HOOP_RADIUS, HOOPS } from './flight';
import { routeTexture } from './screen';

/** Dove droni.py lascia il drone, appoggiato sulle zampe, e quanto distano i motori dal centro. */
const PARKED = [3, 1.65, 1.7] as const;
const ARM = 0.34;

/** Schermo a parete e monitor del pulpito, con la stessa figura. */
function screens(): Mesh {
  const parts = [
    new PlaneGeometry(3.64, 1.56).translate(BUILD_BENCH.x, 3.2, -3.485),
    new PlaneGeometry(0.74, 0.32)
      .rotateY(-Math.PI / 2)
      .translate(-0.022, 0, 0)
      .rotateZ(-0.18)
      .translate(CONSOLE.x + 0.2, 1.2, CONSOLE.z),
  ];
  const mesh = new Mesh(mergeGeometries(parts), new MeshBasicMaterial({ map: routeTexture() }));
  for (const part of parts) part.dispose();
  return mesh;
}

/** Le eliche in moto: quattro dischi appena visibili. */
function rotors(): Mesh {
  const parts = [0, 1, 2, 3].map((i) => {
    const angle = ((i + 0.5) / 4) * Math.PI * 2;
    return new CircleGeometry(ARM * 0.42, 20)
      .rotateX(-Math.PI / 2)
      .translate(Math.cos(angle) * ARM, ARM * 0.59, Math.sin(angle) * ARM);
  });
  const mesh = new Mesh(
    mergeGeometries(parts),
    new MeshBasicMaterial({
      color: '#dcecff',
      transparent: true,
      opacity: 0.28,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  for (const part of parts) part.dispose();
  return mesh;
}

const createDrones: RoomFactory = async (tools) => {
  const monitors = screens();
  const { objects, rim, trim, glass, pieces, moving } = await bakedRoom(
    tools,
    {
      model: 'room-drones',
      light: lightUrl,
      scale: light.scala,
      view: { brightness: 1.15 },
      eye: [-2.6, 1.7, 0.4],
      gloss: 0.12,
      contrast: 0.92,
      tint: '#f6fbff',
    },
    [monitors],
  );

  const drone = new Group();
  drone.position.set(...PARKED);
  drone.updateWorldMatrix(true, false);
  drone.attach(moving.get('volante')!);
  const discs = rotors();
  drone.add(discs);
  drone.rotation.order = 'YXZ';

  const flight = createFlight();
  const place = (time: number): void => {
    flyAt(time, flight);
    drone.position.copy(flight.position);
    // La rotta passa per il centro del corpo, non per le zampe.
    drone.position.y += Math.sin(time * 2.3) * 0.02 - ARM * 0.42;
    drone.rotation.set(flight.pitch, flight.heading, flight.roll);
  };
  place(0);

  // Dopo il primo drone montato il primo anello resta acceso.
  const [first] = HOOPS;
  const lit = new Mesh(
    new TorusGeometry(HOOP_RADIUS * 0.86, 0.022, 8, 48),
    new MeshBasicMaterial({ color: '#9dee2a', toneMapped: false }),
  );
  lit.position.set(...first.at);
  lit.rotation.y = first.turn + Math.PI / 2;
  const watch = (): void => {
    lit.visible = 'l-anello-acceso' in tools.game.save.state.discoveries;
  };
  watch();

  const bench = new Group();
  bench.name = 'drone-bench';
  bench.position.set(BUILD_BENCH.x, 0, BUILD_BENCH.z);
  return {
    objects: [...objects, monitors, drone, lit, bench],
    rim,
    glass,
    pieces,
    facade: 'back',
    trim(view) {
      trim(view);
      discs.visible = view !== 'far';
    },
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#f0f4ff', intensity: 9, distance: 9, at: [-3.8, 3.3, -2.1] },
      { color: '#f0f4ff', intensity: 9, distance: 9, at: [-3.2, 3.3, 1.5] },
      { color: '#e4eeff', intensity: 6, distance: 8, at: [-0.6, 3.1, 0] },
    ],
    watch,
    animate: place,
  };
};

export default createDrones;
