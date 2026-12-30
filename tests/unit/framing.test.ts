import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { frameSpeaker, type Framing } from '../../src/player/framing';

const HEAD: Vec3 = [2, 1.45, -3];
const open = () => Infinity;

/** Dove finisce un punto sullo schermo: x e y fra -1 e 1, da sinistra e dal basso. */
function onScreen({ position, target, fov }: Framing, point: Vec3): Vector3 {
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 100);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return new Vector3(...point).project(camera);
}

const distance = ({ position }: Framing) => Math.hypot(position[0] - HEAD[0], position[2] - HEAD[2]);

describe('l’inquadratura di chi parla', () => {
  it.each([0, 1.6, 3.14, -1.2])('tiene il viso in alto, a sinistra del riquadro (verso %f)', (heading) => {
    const shot = frameSpeaker(HEAD, heading, open, 55);
    const face = onScreen(shot, [HEAD[0], HEAD[1] + 0.12, HEAD[2]]);
    expect(face.x).toBeLessThan(0);
    expect(face.x).toBeGreaterThan(-0.5);
    expect(face.y).toBeGreaterThan(0.1);
    expect(face.y).toBeLessThan(0.5);
    // Sta davanti al viso, non alle spalle.
    const ahead =
      (shot.position[0] - HEAD[0]) * Math.sin(heading) + (shot.position[2] - HEAD[2]) * Math.cos(heading);
    expect(ahead).toBeGreaterThan(1);
  });

  it('dal petto in su: la vita resta fuori', () => {
    const shot = frameSpeaker(HEAD, 0, open, 55);
    expect(onScreen(shot, [HEAD[0], HEAD[1] - 0.65, HEAD[2]]).y).toBeLessThan(-1);
    expect(onScreen(shot, [HEAD[0], HEAD[1] - 0.25, HEAD[2]]).y).toBeGreaterThan(-1);
  });

  it('sceglie il lato libero, e contro un muro si avvicina allargando l’obiettivo', () => {
    const wide = frameSpeaker(HEAD, 0, open, 55);
    const leftOnly = frameSpeaker(HEAD, 0, (dx) => (dx < 0 ? 4 : 0.5), 55);
    expect(leftOnly.position[0]).toBeLessThan(HEAD[0]);
    const tight = frameSpeaker(HEAD, 0, () => 1, 55);
    expect(distance(tight)).toBeLessThan(distance(wide));
    expect(tight.fov).toBeGreaterThan(wide.fov);
    expect(tight.fov).toBeLessThanOrEqual(55);
  });
});
