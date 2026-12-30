// Officina centrale: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/centrale.py).
// Qui c'è solo ciò che si muove: parete video, ologramma e spie dei server.

import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from 'three';
import lightUrl from '../../../../assets/rooms/hangar-light.webp?url';
import viewUrl from '../../../../assets/rooms/hangar-view.webp?url';
import light from '../../../../assets/rooms/hangar-light.json';
import { BENCH_X, BENCH_Z, ISLAND } from '../../../../content/rooms/garage-hangar';
import { bakedRoom, type WindowPane } from '../../baked-room';
import { seeded, type RoomFactory } from '../../kit';
import { createHologram } from './hologram';
import { titleTexture, waveTexture } from './screen';

const pane = (x: number, mirrored: boolean): WindowPane => ({
  width: 6.6,
  height: 2.95,
  at: [x, 2.625, 8.42],
  turn: Math.PI,
  mirrored,
});

/** Spie sui frontali degli armadi: le misure sono quelle di `server` in centrale.py. */
function serverLights() {
  const random = seeded(23);
  const spots: { at: [number, number, number]; tint: Color; pace: number }[] = [];
  const tints = ['#38d0ff', '#38d0ff', '#8fdc14', '#1f8bff', '#fa9f0b'];
  for (const { x, z, side } of [
    { x: -9.5, z: 5.2, side: 1 },
    { x: 9.5, z: -4.9, side: -1 },
  ])
    for (const rack of [-1, 0, 1])
      for (let row = 0; row < 15; row++)
        for (let i = 0; i < 3; i++)
          spots.push({
            at: [x + side * 0.334, 0.24 + row * 0.122 + 0.02, z + rack * 0.98 + 0.2 + i * 0.03],
            tint: new Color(tints[Math.floor(random() * tints.length)]).multiplyScalar(1.6),
            pace: 0.6 + random() * 2.6,
          });
  const mesh = new InstancedMesh(new BoxGeometry(0.008, 0.012, 0.012), new MeshBasicMaterial(), spots.length);
  const matrix = new Matrix4();
  spots.forEach(({ at, tint }, i) => {
    mesh.setMatrixAt(i, matrix.makeTranslation(...at));
    mesh.setColorAt(i, tint);
  });
  const shade = new Color();
  return {
    mesh,
    animate(time: number) {
      spots.forEach(({ tint, pace }, i) => {
        mesh.setColorAt(
          i,
          shade.copy(tint).multiplyScalar(Math.sin(time * pace * 3 + i * 1.7) > -0.2 ? 1 : 0.12),
        );
      });
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}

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

  const { objects, rim, trim } = await bakedRoom(
    tools,
    {
      model: 'room-hangar',
      light: lightUrl,
      scale: light.scala,
      view: { url: viewUrl, brightness: 1.15, panes: [pane(-5.75, false), pane(5.75, true)] },
      eye: [0, 1.8, 3.4],
    },
    [screen],
  );
  const hologram = createHologram(materials.halo.map!);
  hologram.object.position.set(ISLAND.x, 0.93, ISLAND.z);
  const servers = serverLights();

  return {
    objects: [
      ...objects,
      screen,
      wave,
      hologram.object,
      servers.mesh,
      ...Object.entries(BENCH_X).map(([name, x]) => spot(`${name}-bench`, x, BENCH_Z)),
      spot('campus-door', 0, 7.5),
    ],
    rim,
    trim,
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
    },
  };
};

export default createHangar;
