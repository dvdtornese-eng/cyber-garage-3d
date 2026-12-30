import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Scene } from 'three';
import type { AreaFactory } from '../../contracts';
import { BENCH_IDS, buildBench } from './benches';
import { buildDecor, codeTexture } from './decor';
import { buildFurniture } from './furniture';
import { Batch, createMaterials } from './kit';
import { buildLights } from './lights';
import { buildRoom } from './room';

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

const createGarage: AreaFactory = async ({ game, definition }) => {
  const scene = new Scene();
  scene.background = new Color('#171c29');
  scene.environment = game.environment('workshop');
  scene.environmentIntensity = 0.55;
  const materials = createMaterials();

  const screens = new Batch(true);
  const halos = new Batch(true);
  const animations: ((time: number) => void)[] = [];
  for (const id of BENCH_IDS) {
    // Il banco di elettronica è sempre acceso; gli altri seguono i contenuti.
    const lit =
      id === 'electronics-bench' ||
      definition.interactables.find((item) => item.id === id)?.availability === 'ready';
    const { node, animate } = buildBench(id, lit, materials, screens, halos);
    scene.add(node);
    if (animate) animations.push(animate);
  }

  const code = codeTexture();
  scene.add(screens.mesh(new MeshBasicMaterial({ map: code })), halos.mesh(materials.halo));

  const decor = buildDecor(materials, game.text('app.name'));
  scene.add(
    ...buildRoom(materials),
    ...buildFurniture(materials),
    ...decor.objects,
    ...buildLights(game.quality.shadowMapSize),
  );

  const leds = new InstancedMesh(new BoxGeometry(0.05, 0.05, 0.03), new MeshBasicMaterial(), LEDS.length);
  const matrix = new Matrix4();
  const colors = LEDS.map(([x, y, z, tint], i) => {
    leds.setMatrixAt(i, matrix.makeTranslation(x, y, z));
    const color = new Color(tint);
    leds.setColorAt(i, color);
    return color;
  });
  scene.add(leds);

  const dim = new Color();
  let time = 0;
  return {
    scene,
    update(delta) {
      if (game.reducedMotion) return;
      time += delta;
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

export default createGarage;
