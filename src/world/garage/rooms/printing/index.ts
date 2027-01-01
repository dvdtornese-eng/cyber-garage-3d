// Stampa 3D: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/stampa.py).
// Qui si muove la testina della stampante grande, e la parte di vaso che manca è disegnata di luce.

import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import lightUrl from '../../../../assets/rooms/printing-light.webp?url';
import light from '../../../../assets/rooms/printing-light.json';
import { PRINTER, TEST_BENCH } from '../../../../content/rooms/garage-printing';
import { bakedRoom } from '../../baked-room';
import { Batch, type RoomFactory } from '../../kit';
import { layersTexture } from './screen';
import { DONE, missingLayers, TALL, vaseRadius } from './vase';

/** Radianti al secondo della testina lungo il bordo. */
const SPEED = 0.55;

const createPrinting: RoomFactory = async (tools) => {
  const screen = new Mesh(new PlaneGeometry(3.24, 1.74), new MeshBasicMaterial({ map: layersTexture() }));
  screen.position.set(-1.95, 2.95, -4.985);

  const { objects, rim, trim, glass } = await bakedRoom(
    tools,
    {
      model: 'room-printing',
      light: lightUrl,
      scale: light.scala,
      view: {
        brightness: 1.15,
        panes: [-2.75, 0.6].map((z, i) => ({
          width: 2.85,
          height: 2.75,
          at: [-4.42, 2.825, z] as const,
          turn: Math.PI / 2,
          mirrored: i === 1,
        })),
      },
      eye: [-1.2, 1.7, 1.6],
      gloss: 0.22,
      contrast: 1.1,
      tint: '#fbf7ff',
    },
    [screen],
  );

  const top = PRINTER.bed + DONE * TALL;
  const beam = new Batch()
    .box([PRINTER.rail * 2, 0.05, 0.05], '#9aa5b8', [0, 0, 0])
    .box([0.07, 0.08, 0.11], '#2b3038', [-PRINTER.rail, 0, 0])
    .box([0.07, 0.08, 0.11], '#2b3038', [PRINTER.rail, 0, 0])
    .mesh(tools.materials.matte);
  beam.position.y = 1.52;
  const head = new Batch()
    .soft([0.15, 0.17, 0.15], '#fa9f0b', [0, 1.5, 0], 0.02)
    .box([0.1, 0.05, 0.1], '#2b3038', [0, 1.395, 0])
    .add(new CylinderGeometry(0.026, 0.006, 0.105, 10), '#d7b35a', [0, top + 0.055, 0])
    .mesh(tools.materials.matte);
  const layers = missingLayers();
  layers.position.y = PRINTER.bed;
  const printer = new Group().add(beam, head, layers);
  printer.position.set(PRINTER.x, 0, PRINTER.z);

  const bench = new Group();
  bench.name = 'printing-bench';
  bench.position.set(TEST_BENCH.x, 0, TEST_BENCH.z);
  return {
    objects: [...objects, screen, printer, bench],
    rim,
    glass,
    facade: 'back',
    trim(view) {
      trim(view);
      beam.visible = head.visible = view !== 'far';
    },
    // Illuminano solo i personaggi e la testina: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#f0f4ff', intensity: 9, distance: 9, at: [0.2, 3.3, 2.4] },
      { color: '#f0f4ff', intensity: 8, distance: 9, at: [2.6, 3.3, -1] },
      { color: '#dfeaff', intensity: 7, distance: 8, at: [-2.4, 3.1, -1.5] },
    ],
    animate(time) {
      const angle = (time * SPEED) % (Math.PI * 2);
      const radius = vaseRadius(DONE, angle) - 0.02;
      beam.position.z = head.position.z = -radius * Math.sin(angle);
      head.position.x = radius * Math.cos(angle);
    },
  };
};

export default createPrinting;
