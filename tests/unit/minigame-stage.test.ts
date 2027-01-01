import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { keepWidth } from '../../src/minigames/shell/stage';

/** Quanto si vede di lato, a un metro dalla camera. */
const side = (camera: THREE.PerspectiveCamera) =>
  Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;

describe('L’inquadratura dei giochi', () => {
  it('in una finestra quasi quadrata ai lati si vede quanto in quella larga', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 16 / 9);
    keepWidth(scene, camera, 1.3);
    const render = () => (scene.onBeforeRender as unknown as () => void)();

    render();
    expect(camera.fov).toBeCloseTo(30);

    camera.aspect = 899 / 925;
    render();
    expect(camera.fov).toBeGreaterThan(30);
    expect(side(camera)).toBeCloseTo(Math.tan(THREE.MathUtils.degToRad(15)) * 1.3);

    camera.aspect = 2;
    render();
    expect(camera.fov).toBeCloseTo(30);
  });
});
