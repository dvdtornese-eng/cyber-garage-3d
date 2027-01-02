// Officina centrale: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/centrale.py).
// Qui c'è solo ciò che si muove: parete video, ologramma, spie dei server e fari del rover.

import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import lightUrl from '../../../../assets/rooms/hangar-light.webp?url';
import light from '../../../../assets/rooms/hangar-light.json';
import { BENCH_X, BENCH_Z, ISLAND, ROVER } from '../../../../content/rooms/garage-hangar';
import { bakedRoom } from '../../baked-room';
import type { RoomFactory } from '../../kit';
import { createServerLights } from '../../server-lights';
import { createHologram } from './hologram';
import { liftTexture, titleTexture, waveTexture } from './screen';

/** Prima spia di ogni armadio: le misure sono quelle di `server` in centrale.py. */
const RACKS = [{ x: 9.5, z: -4.9, side: -1 }].flatMap(({ x, z, side }) =>
  [-1, 0, 1].map((i) => ({ x: x + side * 0.334, z: z + i * 0.98 + 0.2, along: 'z' as const })),
);

/** Punto di una postazione: la stanza è una mesh unica, quindi si evidenzia l'anello a terra. */
function spot(name: string, x: number, z: number): Group {
  const group = new Group();
  group.name = name;
  group.position.set(x, 0, z);
  return group;
}

const createHangar: RoomFactory = async (tools) => {
  const { game, materials } = tools;
  const screen = new Mesh(
    new PlaneGeometry(5.8, 2.8),
    new MeshBasicMaterial({ map: titleTexture(game.text('app.name')) }),
  );
  screen.position.set(0.6, 3, -7.995);
  const waveMap = waveTexture();
  const wave = new Mesh(
    new PlaneGeometry(5.2, 0.5),
    new MeshBasicMaterial({ map: waveMap, transparent: true, blending: AdditiveBlending, depthWrite: false }),
  );
  wave.position.set(0.6, 1.98, -7.985);
  // Sopra la porta dell'ascensore (centrale.py), sulla parete ovest.
  const sign = new Mesh(
    new PlaneGeometry(1.92, 0.3),
    new MeshBasicMaterial({ map: liftTexture(game.text('sign.lift')) }),
  );
  sign.position.set(-9.93, 2.92, 5.2);
  sign.rotation.y = Math.PI / 2;

  const { objects, rim, trim, glass, pieces } = await bakedRoom(
    tools,
    {
      model: 'room-hangar',
      light: lightUrl,
      scale: light.scala,
      // I vetri stanno nel modello.
      view: { brightness: 1.15 },
      eye: [0, 1.8, 3.4],
      gloss: 0.2,
      contrast: 1.15,
      tint: '#fff0dc',
    },
    [screen, sign],
  );
  const hologram = createHologram(materials.halo.map!);
  hologram.object.position.set(ISLAND.x, 0.93, ISLAND.z);
  const servers = createServerLights(RACKS);
  // I fari del rover chiamano: tre lampi e una pausa.
  const lamps = new Sprite(
    new SpriteMaterial({
      map: materials.halo.map,
      color: '#c8ff5a',
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  lamps.position.set(ROVER.x, 0.44, ROVER.z + 0.5);
  lamps.scale.set(1.1, 0.6, 1);

  return {
    objects: [
      ...objects,
      screen,
      wave,
      sign,
      hologram.object,
      servers.mesh,
      lamps,
      ...Object.entries(BENCH_X).map(([name, x]) => spot(`${name}-bench`, x, BENCH_Z)),
      spot('campus-door', 0, 7.5),
      spot('ascensore', -9.4, 5.2),
      spot('rover', ROVER.x, ROVER.z),
    ],
    rim,
    trim,
    glass,
    pieces,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#f1f5ff', intensity: 9, distance: 9, at: [2, 3, -3.4] },
      { color: '#dfeaff', intensity: 9, distance: 10, at: [0, 3.1, 2.6] },
      { color: '#fff0dc', intensity: 8, distance: 9, at: [6.4, 2.9, 5] },
    ],
    animate(time) {
      waveMap.offset.x = (time * 0.06) % 1;
      hologram.animate(time);
      servers.animate(time);
      const beat = time % 3.4;
      lamps.visible = game.reducedMotion || (beat < 1.1 && beat % 0.38 < 0.2);
    },
  };
};

export default createHangar;
