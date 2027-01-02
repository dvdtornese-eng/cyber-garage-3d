// Laboratorio di elettronica: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/elettronica.py).

import {
  AdditiveBlending,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../../../assets/rooms/electronics-light.webp?url';
import light from '../../../../assets/rooms/electronics-light.json';
import { LED_BENCH, POWER_BOX } from '../../../../content/rooms/garage-electronics';
import { leafCard } from '../../../campus/furniture-pergola';
import { canvasTexture } from '../../../campus/kit';
import { bakedRoom } from '../../baked-room';
import type { RoomFactory } from '../../kit';

const createElectronics: RoomFactory = async (tools) => {
  const { objects, rim, trim, glass, pieces } = await bakedRoom(tools, {
    model: 'room-electronics',
    light: lightUrl,
    scale: light.scala,
    // Vetri e cortile stanno nel modello: qui resta la tinta dei vetri mentre si fotografano i riflessi.
    view: { brightness: 0.95 },
    eye: [0, 1.5, 0.4],
    gloss: 0.12,
    contrast: 1.3,
    tint: '#fff6ea',
  });

  // Il rampicante del cortile: nel modello ci sono le schede, le foglie si disegnano qui.
  const ivy = objects[0]!.getObjectByName('vertici-cortile-foglie') as Mesh<
    BufferGeometry,
    MeshStandardMaterial
  >;
  ivy.material.map = canvasTexture(256, 256, leafCard);

  // Alone del LED acceso sulla basetta.
  const glow = new Sprite(
    new SpriteMaterial({
      map: tools.materials.halo.map,
      color: '#ff3a20',
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.set(-0.004, 1.008, -3.34);
  glow.scale.setScalar(0.16);

  // Dalle feritoie del quadro elettrico esce una luce calda.
  const slots = new Mesh(
    mergeGeometries([0.112, 0].map((y) => new PlaneGeometry(0.17, 0.045).translate(0, y, 0))),
    new MeshBasicMaterial(),
  );
  slots.position.set(POWER_BOX.x, POWER_BOX.y, POWER_BOX.z);
  slots.rotation.y = -Math.PI / 2;
  const spill = new Sprite(
    new SpriteMaterial({ map: tools.materials.halo.map, blending: AdditiveBlending, depthWrite: false }),
  );
  spill.position.set(POWER_BOX.x - 0.25, POWER_BOX.y + 0.05, POWER_BOX.z);
  spill.scale.setScalar(1.1);
  const box = new Group();
  box.name = 'power-box';
  box.position.set(POWER_BOX.x, 0, POWER_BOX.z);

  // Solo l'anello a terra: la stanza è una mesh unica, il banco non si evidenzia da solo.
  const bench = new Group();
  bench.name = 'electronics-bench';
  bench.position.set(LED_BENCH.x, 0, LED_BENCH.z);

  return {
    objects: [...objects, bench, glow, box, slots, spill],
    rim,
    trim,
    glass,
    pieces,
    // Sopra il muretto del cortile si vede la piazza vera.
    facade: 'back',
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#fff0de', intensity: 5, distance: 7, at: [0, 2.7, -1.9] },
      { color: '#ffe6cc', intensity: 4, distance: 7, at: [2.35, 2.3, 0.95] },
      { color: '#ffe6cc', intensity: 5, distance: 8, at: [-3.6, 2.2, 0.4] },
    ],
    animate(time) {
      const warmth = tools.game.reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(time * 1.9) * Math.sin(time * 0.7);
      slots.material.color.set('#ffb04a').multiplyScalar(2.2 * warmth);
      spill.material.color.set('#ff9a3c').multiplyScalar(0.55 * warmth);
    },
  };
};

export default createElectronics;
