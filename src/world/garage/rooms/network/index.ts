// Sicurezza e reti: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/rete.py).
// Qui girano il lucchetto di luce e le spie dei server, e gli schermi prendono la loro figura.

import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../../../assets/rooms/network-light.webp?url';
import light from '../../../../assets/rooms/network-light.json';
import { DESKS, NET_BENCH, PEDESTAL, RACKS } from '../../../../content/rooms/garage-network';
import { bakedRoom } from '../../baked-room';
import type { RoomFactory } from '../../kit';
import { createServerLights } from '../../server-lights';
import { createPadlock } from './padlock';
import { deskTexture, mapTexture } from './screens';

/** I tre monitor in una mesh sola: ognuno guarda il suo terzo dell'immagine. */
function deskScreens(): Mesh {
  const parts = DESKS.map(({ x, z, turn }, i) => {
    const plane = new PlaneGeometry(0.98, 0.42).translate(0, 1.14, -0.1835).rotateY(turn).translate(x, 0, z);
    const uv = plane.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + i) / 3);
    return plane;
  });
  const mesh = new Mesh(mergeGeometries(parts), new MeshBasicMaterial({ map: deskTexture() }));
  for (const part of parts) part.dispose();
  return mesh;
}

const createNetworkRoom: RoomFactory = async (tools) => {
  const screen = new Mesh(new PlaneGeometry(5.24, 1.98), new MeshBasicMaterial({ map: mapTexture() }));
  screen.position.set(0.4, 3, -3.985);
  const desks = deskScreens();

  const { objects, rim, trim, glass } = await bakedRoom(
    tools,
    {
      model: 'room-network',
      light: lightUrl,
      scale: light.scala,
      view: {
        screened: true,
        brightness: 1.15,
        panes: [{ width: 3.6, height: 2.8, at: [5.17, 2.7, -0.4], turn: -Math.PI / 2, mirrored: true }],
      },
      eye: [-1, 1.7, 0.4],
      gloss: 0.36,
      contrast: 1.35,
      tint: '#dfeaff',
    },
    [screen, desks],
  );
  const padlock = createPadlock(tools.materials.halo.map!);
  padlock.object.position.set(PEDESTAL.x, 1.32, PEDESTAL.z);
  const servers = createServerLights(
    Array.from({ length: RACKS.count }, (_, i) => ({
      x: RACKS.x + (i - (RACKS.count - 1) / 2) * RACKS.step + 0.2,
      z: RACKS.z - 0.356,
      along: 'x' as const,
    })),
  );
  const bench = new Group();
  bench.name = 'network-bench';
  bench.position.set(NET_BENCH.x, 0, NET_BENCH.z);
  return {
    objects: [...objects, screen, desks, padlock.object, servers.mesh, bench],
    rim,
    glass,
    facade: 'back',
    trim(view) {
      trim(view);
      padlock.simplify(view === 'far');
    },
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#f0f4ff', intensity: 9, distance: 9, at: [0, 3.2, 0.7] },
      { color: '#9fd4ff', intensity: 7, distance: 8, at: [0.7, 2.4, 2.2] },
      { color: '#ffe6c8', intensity: 5, distance: 7, at: [3.4, 2.7, -0.4] },
    ],
    animate(time) {
      padlock.animate(time);
      servers.animate(time);
    },
  };
};

export default createNetworkRoom;
