import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { BENCH_X, BENCH_Z } from '../../../../content/rooms/garage-hangar';
import { Batch, codeTexture, type RoomFactory } from '../../kit';
import { buildShell, HEIGHT } from '../../shell';
import { BENCH_IDS, buildBench } from './benches';
import { buildDecor } from './decor';
import { buildFurniture } from './furniture';

const PI = Math.PI;

/** Spie che lampeggiano: [x, y, z, colore]. */
const LEDS: [number, number, number, string][] = [
  // Fila sotto il maxischermo e sotto la ventola.
  ...[-2.4, -2.2, -2, 2, 2.2, 2.4].map((x, i): [number, number, number, string] => [
    x,
    1.45,
    -8.085,
    i % 2 ? '#7dff9a' : '#5ee8ff',
  ]),
  ...[-0.18, 0, 0.18].map((x): [number, number, number, string] => [x + 7.4, 0.98, -8.085, '#ffb35c']),
  // Isola.
  ...[-1.3, -1.18, -1.06].map((x): [number, number, number, string] => [x, 0.73, 1.57, '#7dff9a']),
  ...[1.06, 1.18, 1.3].map((x): [number, number, number, string] => [x, 0.73, 0.43, '#ffb35c']),
];

/** Capriate e neon: tutto sopra i 4,5 m, dove la camera non arriva. */
function roof(solid: Batch, glow: Batch): void {
  const steel = '#333a48';
  for (const z of [-6.4, -4, -1.2, 1.6, 4.4, 6.8]) {
    solid.box([20.2, 0.1, 0.12], steel, [0, 4.55, z]);
    solid.box([20.2, 0.08, 0.1], steel, [0, 5.0, z]);
    for (let x = -10; x < 10; x += 1.25) {
      const lean = ((x + 10) / 1.25) % 2 ? 1 : -1;
      solid.box([0.06, 0.6, 0.06], steel, [x + 0.625, 4.77, z], [0, 0, lean * 0.92]);
    }
  }
  for (const x of [-6.5, 0, 6.5]) solid.box([0.18, 0.14, 16.2], steel, [x, 4.96, 0]);
  for (const x of [-4, 4])
    for (const z of [-5.2, 0.2, 5.6]) glow.plane(2.2, 0.35, '#fff1d4', [x, HEIGHT - 0.01, z], [PI / 2, 0, 0]);
}

/** Segnaletica a terra: la zona dei banchi, i passaggi e il tappeto dei divani. */
function marks(batch: Batch): void {
  const paint = (w: number, d: number, x: number, z: number, tint: string) =>
    batch.plane(w, d, tint, [x, 0.005, z], [-PI / 2, 0, 0]);
  for (const x of [-6, -2, 2, 6]) {
    paint(2.9, 0.07, x, -2.05, '#d9a13f');
    for (const side of [-1.45, 1.45]) paint(0.07, 1.2, x + side, -2.69, '#d9a13f');
  }
  for (let z = 3.2; z <= 6.8; z += 0.9) for (const x of [-1.1, 1.1]) paint(0.1, 0.5, x, z, '#3fb6c9');
  for (let x = -9.4; x <= -3; x += 0.9) for (const z of [-1.1, 1.1]) paint(0.5, 0.1, x, z, '#3fb6c9');
  batch.plane(5.2, 3.6, '#54657c', [7.3, 0.005, 5.7], [-PI / 2, 0, 0], 'fabric');
}

const createHangar: RoomFactory = async ({ game, definition, room, materials }) => {
  const shell = buildShell(
    room,
    {
      floor: { tint: '#98958f', kind: 'concrete' },
      base: { tint: '#4a5a73', kind: 'brick' },
      wall: '#cfc2ad',
      line: '#2fb8cc',
      ceiling: '#6d6257',
      windows: { north: [-7.4, 7.4], west: [-6, 6], east: [-6, -2, 2, 6], south: [-6, -2.6, 2.6, 6] },
    },
    materials,
  );
  const screens = new Batch(true);
  const halos = new Batch(true);
  const animations: ((time: number) => void)[] = [];
  const benches = BENCH_IDS.map((id) => {
    // Il banco di elettronica è sempre acceso; gli altri seguono i contenuti.
    const lit =
      id === 'electronics-bench' ||
      definition.interactables.find((item) => item.id === id)?.availability === 'ready';
    const { node, animate } = buildBench(id, lit, materials, screens, halos);
    if (animate) animations.push(animate);
    return node;
  });
  const code = codeTexture();
  const solid = new Batch();
  const glow = new Batch();
  roof(solid, glow);
  marks(solid);
  const decor = buildDecor(room, materials, game.text('app.name'));

  const leds = new InstancedMesh(new BoxGeometry(0.05, 0.05, 0.03), new MeshBasicMaterial(), LEDS.length);
  const matrix = new Matrix4();
  const colors = LEDS.map(([x, y, z, tint], i) => {
    leds.setMatrixAt(i, matrix.makeTranslation(x, y, z));
    const color = new Color(tint);
    leds.setColorAt(i, color);
    return color;
  });
  const dim = new Color();

  return {
    objects: [
      ...shell.objects,
      ...benches,
      screens.mesh(new MeshBasicMaterial({ map: code })),
      halos.mesh(materials.halo),
      solid.mesh(materials.matte, 'receive'),
      glow.mesh(materials.glow),
      ...decor.objects,
      ...buildFurniture(materials),
      leds,
    ],
    rim: shell.rim,
    lights: [
      { color: '#ffd08a', intensity: 9, distance: 6, at: [BENCH_X.electronics, 2.4, BENCH_Z + 0.3] },
      { color: '#5ee8ff', intensity: 14, distance: 9, at: [0, 3, -6.6] },
      { color: '#ffb870', intensity: 8, distance: 7, at: [6.5, 2.6, 5] },
    ],
    animate(time) {
      for (let i = 0; i < colors.length; i++) {
        const on = Math.sin(time * (1.3 + (i % 4) * 0.45) + i * 2.1) > -0.35;
        leds.setColorAt(i, dim.copy(colors[i]!).multiplyScalar(on ? 1 : 0.18));
      }
      leds.instanceColor!.needsUpdate = true;
      code.offset.y = Math.floor(time * 3) / 16;
      decor.animate(time);
      for (const animate of animations) animate(time);
    },
  };
};

export default createHangar;
