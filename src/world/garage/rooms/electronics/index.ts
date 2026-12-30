// Laboratorio di elettronica: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/elettronica.py).

import { AdditiveBlending, Group, Sprite, SpriteMaterial } from 'three';
import lightUrl from '../../../../assets/rooms/electronics-light.webp?url';
import viewUrl from '../../../../assets/rooms/electronics-view.webp?url';
import light from '../../../../assets/rooms/electronics-light.json';
import { LED_BENCH } from '../../../../content/rooms/garage-electronics';
import { bakedRoom } from '../../baked-room';
import type { RoomFactory } from '../../kit';

/** Finestre a ovest: centro lungo la parete, larghezza e altezze come in elettronica.py. */
const PANE = { width: 2.3, height: 2.03, turn: Math.PI / 2 };

const createElectronics: RoomFactory = async (tools) => {
  const { objects, rim, trim } = await bakedRoom(tools, {
    model: 'room-electronics',
    light: lightUrl,
    scale: light.scala,
    view: {
      url: viewUrl,
      brightness: 0.95,
      panes: [-1.95, 1.35].map((z) => ({ ...PANE, at: [-5.42, 2.035, z] as const })),
    },
    eye: [0, 1.5, 0.4],
  });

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

  // Solo l'anello a terra: la stanza è una mesh unica, il banco non si evidenzia da solo.
  const bench = new Group();
  bench.name = 'electronics-bench';
  bench.position.set(LED_BENCH.x, 0, LED_BENCH.z);

  return {
    objects: [...objects, bench, glow],
    rim,
    trim,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#fff0de', intensity: 5, distance: 7, at: [0, 2.7, -1.9] },
      { color: '#ffe6cc', intensity: 4, distance: 7, at: [2.35, 2.3, 0.95] },
      { color: '#ffe6cc', intensity: 5, distance: 8, at: [-3.6, 2.2, 0.4] },
    ],
  };
};

export default createElectronics;
