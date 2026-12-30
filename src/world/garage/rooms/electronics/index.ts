// Laboratorio di elettronica: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/elettronica.py).

import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Material,
} from 'three';
import lightUrl from '../../../../assets/rooms/electronics-light.webp?url';
import viewUrl from '../../../../assets/rooms/electronics-view.webp?url';
import light from '../../../../assets/rooms/electronics-light.json';
import { CUT_HEIGHT } from '../../../../contracts';
import { wallSpans } from '../../../../content/join-rooms';
import { LED_BENCH } from '../../../../content/rooms/garage-electronics';
import { withBakedLight } from '../../../../rendering/baked';
import { withSurfaces } from '../../../../rendering/surfaces';
import { Batch, type RoomFactory } from '../../kit';
import { wallsOf } from '../../shell';

/** Finestre a ovest: centro lungo la parete, larghezza e altezze come in elettronica.py. */
const WINDOWS = [-1.95, 1.35] as const;
const WINDOW = { width: 2.3, bottom: 1.02, top: 3.05 };

const createElectronics: RoomFactory = async ({ game, room, materials, models }) => {
  const loader = new TextureLoader();
  const [{ root }, sheet, view] = await Promise.all([
    models.load('room-electronics'),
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
  const pane = new PlaneGeometry(WINDOW.width, WINDOW.top - WINDOW.bottom);
  const garden = new MeshBasicMaterial({ map: view });
  garden.color.setScalar(0.95);
  for (const z of WINDOWS) {
    const mesh = new Mesh(pane, garden);
    mesh.position.set(-5.42, (WINDOW.top + WINDOW.bottom) / 2, z);
    mesh.rotation.y = Math.PI / 2;
    outside.add(mesh);
  }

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
        -Math.PI / 2,
        0,
        0,
      ]);
    }
  }
  const rim = edge.mesh(materials.matte);
  rim.visible = false;

  // Alone del LED acceso sulla basetta.
  const glow = new Sprite(
    new SpriteMaterial({
      map: materials.halo.map,
      color: '#ff3a20',
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.set(-0.004, 1.008, -3.34);
  glow.scale.setScalar(0.16);

  const reflections = game.photograph([root, outside], [0, 1.5, 0.4]);
  for (const material of baked) material.envMap = reflections;

  // Solo l'anello a terra: la stanza è una mesh unica, il banco non si evidenzia da solo.
  const bench = new Group();
  bench.name = 'electronics-bench';
  bench.position.set(LED_BENCH.x, 0, LED_BENCH.z);

  return {
    objects: [root, outside, rim, bench, glow],
    rim,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#fff0de', intensity: 5, distance: 7, at: [0, 2.7, -1.9] },
      { color: '#ffe6cc', intensity: 4, distance: 7, at: [2.35, 2.3, 0.95] },
      { color: '#ffe6cc', intensity: 5, distance: 8, at: [-3.6, 2.2, 0.4] },
    ],
  };
};

export default createElectronics;
