import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FOV, frameFor, place } from '../../src/minigames/canestro-di-carta/frame';
import {
  ANGLE,
  LEVELS,
  THROW_HEIGHT,
  advance,
  createGame,
  launch,
  reach,
} from '../../src/minigames/canestro-di-carta/logic';

// Finestre di computer e telefoni di traverso, più una quasi quadrata.
const FORMATS = [16 / 9, 16 / 10, 4 / 3, 1000 / 562, 844 / 390, 740 / 360, 2.6];

describe('Canestro di carta: la pallina non esce mai dallo schermo', () => {
  it.each(LEVELS.map((_, i) => i))('livello %i, per ogni angolo, forza e formato', (index) => {
    const level = LEVELS[index]!;
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
    const point = new THREE.Vector3();
    const span = { left: 0, right: 0, top: 0 };
    const pose = { x: 0, y: 0, fov: FOV };
    let worst = 0;
    for (let angle = ANGLE.min; angle <= ANGLE.max; angle += 5)
      for (let force = 0.05; force <= 1.001; force += 0.05)
        for (const clock of level.cart ? [0, 1.1, 3.4] : [0]) {
          const game = createGame(index);
          game.clock = clock;
          reach(game, angle, force, span);
          launch(game, angle, force);
          const path: [number, number][] = [
            [0, THROW_HEIGHT],
            [level.distance - level.cart, 0],
            [level.distance + level.cart, 0],
          ];
          while (!advance(game, 1 / 60)) path.push([game.flight!.x, game.flight!.y]);
          path.push([game.flight!.x, game.flight!.y]);
          for (const ratio of FORMATS)
            for (const rest of [0.98, 1.08]) {
              camera.aspect = ratio;
              place(camera, frameFor(level, span, ratio, rest, 0, 0, pose), 0, 0);
              camera.updateMatrixWorld();
              for (const [x, y] of path) {
                point.set(x, y, 0).project(camera);
                // In alto resta la fascia delle scritte.
                worst = Math.max(worst, Math.abs(point.x) / 0.97, point.y / 0.76, -point.y / 0.99);
              }
            }
        }
    expect(worst).toBeLessThan(1);
  });

  it('un tiro normale non cambia l’inquadratura di partenza', () => {
    const span = reach(createGame(0), 45, 0.25, { left: 0, right: 0, top: 0 });
    const calm = { left: 0, right: 0, top: 0 };
    const pose = { x: 0, y: 0, fov: FOV };
    const before = { ...frameFor(LEVELS[0]!, calm, 16 / 9, 1.08, 0, 0, pose) };
    expect(frameFor(LEVELS[0]!, span, 16 / 9, 1.08, 0, 0, pose)).toEqual(before);
    expect(before.fov).toBe(FOV);
  });
});
