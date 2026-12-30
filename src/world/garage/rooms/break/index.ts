// Area pausa: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/pausa.py).
// Qui si aggiungono le scritte, che vengono dai testi, e il panorama oltre le finestre.

import {
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
  type Material,
} from 'three';
import lightUrl from '../../../../assets/rooms/break-light.webp?url';
import light from '../../../../assets/rooms/break-light.json';
import viewUrl from '../../../../assets/rooms/electronics-view.webp?url';
import { CUT_HEIGHT } from '../../../../contracts';
import { wallSpans } from '../../../../content/join-rooms';
import { MACHINES } from '../../../../content/rooms/garage-break';
import { withBakedLight } from '../../../../rendering/baked';
import { withSurfaces } from '../../../../rendering/surfaces';
import { Batch, canvasTexture, type RoomFactory, type Triple } from '../../kit';
import { wallsOf } from '../../shell';
import { neonTubes } from './neon';

const PI = Math.PI;
const CYAN = '#4fd8f0';
const LIME = '#c6f56a';
/** Più cupi delle scritte: il materiale acceso li schiarisce e il colore del tubo si perderebbe. */
const NEON = { cyan: '#14a9d6', lime: '#7cc414' };
/** Finestre come in pausa.py: centro, larghezza e altezze. */
const WINDOW = { bottom: 1.02, top: 3.05 };
const WINDOWS = [
  { at: [-2.5, 6.42], turn: PI, width: 2.2 },
  { at: [2.5, 6.42], turn: PI, width: 2.2 },
  { at: [5.42, 3.9], turn: -PI / 2, width: 1.9 },
] as const;

/** Una scritta accesa su un pannello trasparente: le testate dei distributori. */
function label(text: string, color: string, at: Triple): Mesh {
  const texture = canvasTexture(512, 108, (c) => {
    const { width, height } = c.canvas;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 20;
    c.font = '700 66px system-ui, sans-serif';
    c.fillText(text, width / 2, height / 2, width * 0.92);
  });
  const mesh = new Mesh(
    new PlaneGeometry(1.05, 0.22),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.set(...at);
  return mesh;
}

const createBreak: RoomFactory = async ({ game, room, materials, models }) => {
  const loader = new TextureLoader();
  const [{ root }, sheet, view] = await Promise.all([
    models.load('room-break'),
    loader.loadAsync(lightUrl),
    loader.loadAsync(viewUrl),
  ]);
  sheet.flipY = false;
  sheet.channel = 1;
  sheet.anisotropy = 4;
  sheet.colorSpace = view.colorSpace = SRGBColorSpace;

  const baked: MeshStandardMaterial[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node.name === 'luci') {
      node.material = materials.glow;
      return;
    }
    const source = node.material as Material;
    const painted = node.name.endsWith('colori');
    const material = painted
      ? withSurfaces(new MeshStandardMaterial({ vertexColors: true }))
      : (source.clone() as MeshStandardMaterial);
    if (painted) node.geometry.setAttribute('surface', node.geometry.getAttribute('_surface'));
    node.material = withBakedLight(material, light.scala, node.name.startsWith('foglio') ? sheet : undefined);
    node.receiveShadow = true;
    baked.push(material);
  });

  const outside = new Group();
  const garden = new MeshBasicMaterial({ map: view });
  garden.color.setScalar(0.95);
  for (const { at, turn, width } of WINDOWS) {
    const mesh = new Mesh(new PlaneGeometry(width, WINDOW.top - WINDOW.bottom), garden);
    mesh.position.set(at[0], (WINDOW.top + WINDOW.bottom) / 2, at[1]);
    mesh.rotation.y = turn;
    outside.add(mesh);
  }

  // Le due insegne al neon sulla parete est: i supporti e il loro alone sono già nella stanza.
  const neon = new Batch();
  const tube = (key: string, height: number, radius: number, tint: string, at: Triple) => {
    for (const piece of neonTubes(game.text(key), height, radius)) neon.add(piece, tint, at, [0, -PI / 2, 0]);
  };
  tube('room.garage.break.sign', 0.36, 0.016, NEON.cyan, [4.98, 3.33, 1.1]);
  tube('room.garage.break.menu', 0.19, 0.009, NEON.lime, [4.98, 2.5, -2.2]);

  const [drinks, snacks] = MACHINES;
  const labels = [drinks, snacks].map((machine, i) =>
    label(game.text(i ? 'room.garage.break.snacks' : 'room.garage.break.drinks'), i ? LIME : CYAN, [
      machine.x,
      1.86,
      machine.z + machine.d / 2 + 0.012,
    ]),
  );

  // Bordo dei muri tagliati nella vista dall'alto.
  const walls = wallsOf(room);
  const edge = new Batch();
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const wall = walls[side];
    const turned = side === 'east' || side === 'west';
    const middle = (room.min[turned ? 1 : 0] + room.max[turned ? 1 : 0]) / 2;
    for (const [from, to] of wallSpans(room, side)) {
      const start = Math.max(from - middle, -wall.length / 2);
      const end = Math.min(to - middle, wall.length / 2);
      const at = wall.at(((start + end) / 2) * wall.sign, CUT_HEIGHT - 0.01, -0.1);
      edge.plane(turned ? 0.2 : end - start + 0.2, turned ? end - start + 0.2 : 0.2, '#e9e3d6', at, [
        -PI / 2,
        0,
        0,
      ]);
    }
  }
  const rim = edge.mesh(materials.matte);
  rim.visible = false;

  const reflections = game.photograph([root, outside], [0, 1.5, 0.4]);
  for (const material of baked) material.envMap = reflections;

  return {
    objects: [root, outside, rim, neon.mesh(materials.glow), ...labels],
    rim,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#fff0de', intensity: 5, distance: 7, at: [0.2, 2.6, 0.7] },
      { color: '#ffe6cc', intensity: 4, distance: 7, at: [2.6, 2.6, 3.95] },
      { color: '#dff4ff', intensity: 4, distance: 7, at: [-0.3, 2.2, -4] },
    ],
  };
};

export default createBreak;
