import { DirectionalLight, HemisphereLight, PointLight, type Object3D } from 'three';
import { BENCH_X, BENCH_Z } from '../../content/areas/garage';

/** Luce calda da officina con accenti ciano: una sola proietta ombre. */
export function buildLights(shadowMapSize: number): Object3D[] {
  const sky = new HemisphereLight('#dbe8ff', '#9a7c60', 0.25);

  const sun = new DirectionalLight('#ffdcae', 2.2);
  sun.position.set(3.5, 11, 5);
  if (shadowMapSize > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    const camera = sun.shadow.camera;
    camera.left = camera.bottom = -13;
    camera.right = camera.top = 13;
    camera.far = 30;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
  }

  const bench = new PointLight('#ffd08a', 9, 6, 1.6);
  bench.position.set(BENCH_X.electronics, 2.4, BENCH_Z + 0.3);
  const screen = new PointLight('#5ee8ff', 14, 9, 1.6);
  screen.position.set(0, 3, -6.6);
  const lounge = new PointLight('#ffb870', 8, 7, 1.6);
  lounge.position.set(6.5, 2.6, 5);

  return [sky, sun, bench, screen, lounge];
}
