// La scena di una stanza di sotto senza un file suo. Con il modello `sotto-<id>` e il foglio della luce arriva intera
// da Blender; finché mancano è una stanza spoglia, con pareti, pavimento e soffitto.

import { Group } from 'three';
import { bakedRoom } from '../garage/baked-room';
import type { RoomFactory, RoomTools } from '../garage/kit';
import type { RoomLight } from '../garage/lights';
import { buildShell } from '../garage/shell';

/** `src/assets/rooms/sotto-<id>-light.webp` e, accanto, il suo `.json` con il valore pieno. */
const sheets = import.meta.glob<string>('../../assets/rooms/sotto-*-light.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const values = import.meta.glob<{ scala: number }>('../../assets/rooms/sotto-*-light.json', {
  eager: true,
  import: 'default',
});

const lights: readonly RoomLight[] = [{ color: '#eef2ff', intensity: 8, distance: 10, at: [0, 3, 0] }];

/** Punti a terra con il nome che le postazioni evidenziano: il modello cotto è una mesh sola. */
function spots({ definition, room }: RoomTools) {
  const x = (room.min[0] + room.max[0]) / 2;
  const z = (room.min[1] + room.max[1]) / 2;
  return definition.interactables.flatMap(({ highlightNode, position }) => {
    const [px, , pz] = position;
    if (!highlightNode || px < room.min[0] || px > room.max[0] || pz < room.min[1] || pz > room.max[1])
      return [];
    const group = new Group();
    group.name = highlightNode;
    group.position.set(px - x, 0, pz - z);
    return [group];
  });
}

const plainRoom: RoomFactory = async (tools) => {
  const { game, room, materials } = tools;
  const model = `sotto-${room.id}`;
  const light = sheets[`../../assets/rooms/${model}-light.webp`];
  const value = values[`../../assets/rooms/${model}-light.json`];
  if (game.content.models.has(model) && light && value) {
    const { objects, rim, trim, glass } = await bakedRoom(tools, {
      model,
      light,
      scale: value.scala,
      eye: [0, 1.6, 0],
      gloss: 0.12,
      contrast: 1.1,
      tint: '#ffffff',
    });
    return { objects: [...objects, ...spots(tools)], rim, trim, glass, lights };
  }
  const shell = buildShell(
    room,
    {
      floor: { tint: '#5d626d', kind: 'concrete' },
      base: { tint: '#454b59', kind: 'plaster' },
      wall: '#8a8f99',
      line: '#5fb4ff',
      ceiling: '#3a3f4b',
    },
    materials,
  );
  return { objects: [...shell.objects, ...spots(tools)], rim: shell.rim, lights };
};

export default plainRoom;
