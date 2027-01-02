// Studio idee e codice: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/idee.py).
// Qui ci sono le figure di lavagna e schermi e la rete di appunti che gira sul tavolo.

import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import lightUrl from '../../../../assets/rooms/ideas-light.webp?url';
import light from '../../../../assets/rooms/ideas-light.json';
import { DESKS, LAMP, TABLE, WALL_MAP } from '../../../../content/rooms/garage-ideas';
import { bakedRoom } from '../../baked-room';
import { Batch, codeTexture, type RoomFactory } from '../../kit';
import { createLamp } from './lamp';
import { tableLap } from './lap';
import { createNetwork } from './network';
import { editorTexture, mapTexture, sketchTexture } from './screens';

/** Punto di una postazione: la stanza è una mesh unica, quindi si evidenzia l'anello a terra. */
function spot(name: string, x: number, z: number): Group {
  const group = new Group();
  group.name = name;
  group.position.set(x, 0, z);
  return group;
}

const createIdeas: RoomFactory = async (tools) => {
  const { game, materials, room } = tools;
  const [codeDesk, sketchDesk] = DESKS;
  const board = new Mesh(
    new PlaneGeometry(WALL_MAP.w, WALL_MAP.h),
    new MeshBasicMaterial({
      map: mapTexture(
        game.text('ideas.map.idea'),
        ['notes', 'links', 'project', 'code', 'try', 'friends'].map((id) => game.text(`ideas.map.${id}`)),
      ),
    }),
  );
  board.rotation.y = Math.PI / 2;
  board.position.set(-4.974, WALL_MAP.y, WALL_MAP.z);

  // Gli schermi stanno dove li mette `scrivania` in idee.py.
  const wide = [
    { desk: codeDesk, map: editorTexture() },
    { desk: sketchDesk, map: sketchTexture() },
  ].map(({ desk, map }) => {
    const screen = new Mesh(new PlaneGeometry(1.08, 0.46), new MeshBasicMaterial({ map }));
    screen.position.set(desk.x - 0.12, 1.12, desk.z - 0.1545);
    return screen;
  });
  const code = codeTexture();
  const side = new Batch(true);
  for (const { x, z } of DESKS)
    side.plane(
      0.33,
      0.57,
      '#ffffff',
      [x + 0.77 - Math.sin(0.5) * 0.0155, 1.1, z - 0.1 + Math.cos(0.5) * 0.0155],
      [0, -0.5, 0],
    );
  const tall = side.mesh(new MeshBasicMaterial({ map: code, vertexColors: true }));

  const { objects, rim, trim, glass, pieces } = await bakedRoom(
    tools,
    {
      model: 'room-ideas',
      light: lightUrl,
      scale: light.scala,
      view: { brightness: 1.15 },
      eye: [0.6, 1.6, 0.6],
      gloss: 0.12,
      contrast: 1.1,
      tint: '#fffaf0',
    },
    [board],
  );
  const network = createNetwork(materials.halo.map!);
  network.position.set(TABLE.x, 1.5, TABLE.z);

  // Chi fa tutto il giro del tavolo trova la lampada dell'ombra.
  const lamp = createLamp(materials);
  lamp.position.set(LAMP.x, 0.836, LAMP.z);
  const tableX = (room.min[0] + room.max[0]) / 2 + TABLE.x;
  const tableZ = (room.min[1] + room.max[1]) / 2 + TABLE.z;
  const visited = new Set<number>();
  function watch(): void {
    const found = 'il-giro-del-tavolo' in game.save.state.discoveries;
    lamp.visible = found;
    if (found || game.mode !== 'world') return;
    const player = game.locate({ kind: 'player' });
    if (player && tableLap(visited, player[0] - tableX, player[2] - tableZ))
      game.discover('il-giro-del-tavolo');
  }
  watch();

  return {
    objects: [
      ...objects,
      board,
      ...wide,
      tall,
      network,
      lamp,
      spot('second-brain', TABLE.x, TABLE.z),
      spot('concept-wall', -4.6, 0),
      spot('code-desk', codeDesk.x, codeDesk.z + 0.2),
    ],
    rim,
    trim,
    glass,
    pieces,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#ffeacb', intensity: 8, distance: 8, at: [TABLE.x, 2.9, TABLE.z] },
      { color: '#fff0da', intensity: 6, distance: 7, at: [-0.6, 3, -4] },
      { color: '#ffdcb0', intensity: 6, distance: 7, at: [-1.6, 2.4, 4] },
    ],
    watch,
    animate(time) {
      network.rotation.y = time * 0.25;
      network.position.y = 1.5 + Math.sin(time * 1.1) * 0.03;
      code.offset.y = Math.floor(time * 2) / 16;
    },
  };
};

export default createIdeas;
