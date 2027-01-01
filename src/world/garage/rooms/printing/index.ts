// Stampa 3D: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/stampa.py).
// Qui si muove la testina della stampante grande, e la parte di vaso che manca è disegnata di luce.

import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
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
  // Ciò che si vede solo da vicino: ventolina sul fronte, viti agli angoli e il cavo che sale.
  const small = new Batch()
    .cyl(0.047, 0.047, 0.012, '#20242b', [0, 1.488, 0.079], [Math.PI / 2, 0, 0], 20)
    .cyl(0.013, 0.013, 0.01, '#c9ced6', [0, 1.488, 0.089], [Math.PI / 2, 0, 0], 12);
  for (let blade = 0; blade < 5; blade++) {
    const turn = (blade / 5) * Math.PI * 2;
    small.box(
      [0.03, 0.011, 0.003],
      '#6d7683',
      [0.027 * Math.cos(turn), 1.488 + 0.027 * Math.sin(turn), 0.086],
      [0, 0, turn + 0.5],
    );
  }
  for (const x of [-0.052, 0.052]) {
    for (const y of [1.44, 1.548]) {
      small.cyl(0.008, 0.008, 0.008, '#c9ced6', [x, y, 0.077], [Math.PI / 2, 0, 0], 10);
    }
  }
  const wire = new CatmullRomCurve3(
    [
      [0.03, 1.58, -0.03],
      [0.07, 1.68, -0.05],
      [0.17, 1.7, -0.05],
      [0.25, 1.62, -0.03],
      [0.28, 1.54, -0.02],
    ].map((point) => new Vector3(...point)),
  );
  const details = small.add(new TubeGeometry(wire, 14, 0.008, 5), '#1d2025').mesh(tools.materials.matte);
  head.add(details);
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
      details.visible = view !== 'far' && view !== 'distant';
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
