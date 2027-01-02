import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { blankFraming, chooseShot, clutter, frameSpeaker, type Framing } from '../../src/player/framing';
import { surfacesNear } from '../../src/player/sightline';

const SCREENS = [
  { width: 1000, height: 562, wide: 55 },
  { width: 1280, height: 720, wide: 55 },
  { width: 1920, height: 1080, wide: 55 },
];
/** Le persone stanno in piedi o sedute. */
const HEADS: Vec3[] = [
  [2, 1.5, -3],
  [-4, 1.12, 6],
];
const open = () => true;
const EYES = 0.12;

/** Dove finisce un punto sullo schermo: x e y fra -1 e 1, da sinistra e dal basso. */
function onScreen({ position, target, fov }: Framing, aspect: number, point: Vec3): Vector3 {
  const camera = new PerspectiveCamera(fov, aspect, 0.1, 100);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return new Vector3(...point).project(camera);
}

const frame = (head: Vec3, heading: number, screen: (typeof SCREENS)[number], clear = open) =>
  frameSpeaker(blankFraming(), head, heading, chooseShot(head, heading, screen, clear), screen);

describe('l’inquadratura di chi parla', () => {
  it.each(SCREENS)('tiene la testa intera nella parte libera a $width×$height', (screen) => {
    // Il riquadro occupa i 451 pixel di destra; in alto c'è una fascia di 72.
    const right = 1 - (2 * 451) / screen.width;
    const top = 1 - (2 * 72) / screen.height;
    const aspect = screen.width / screen.height;
    for (const head of HEADS)
      for (const heading of [0, 1.6, 3.14, -1.2]) {
        const shot = frame(head, heading, screen);
        const eyes = onScreen(shot, aspect, [head[0], head[1] + EYES, head[2]]);
        expect(eyes.y).toBeCloseTo(1 / 3, 4);
        expect(eyes.x).toBeCloseTo(-451 / screen.width, 4);
        // La testa: larga un quarto di metro, dal mento al cucuzzolo con i capelli.
        for (const dx of [-0.13, 0.13])
          for (const dz of [-0.13, 0.13])
            for (const dy of [-0.02, 0.3]) {
              const point = onScreen(shot, aspect, [head[0] + dx, head[1] + dy, head[2] + dz]);
              expect(point.x).toBeGreaterThan(-1);
              expect(point.x).toBeLessThan(right);
              expect(point.y).toBeGreaterThan(-1);
              expect(point.y).toBeLessThan(top);
            }
        // Sta davanti al viso, non alle spalle.
        const ahead =
          (shot.position[0] - head[0]) * Math.sin(heading) + (shot.position[2] - head[2]) * Math.cos(heading);
        expect(ahead).toBeGreaterThan(0.5);
      }
  });

  it('col telefono in verticale chi parla sta al centro e sopra il riquadro', () => {
    const screen = { width: 390, height: 844, wide: 55 };
    for (const head of HEADS) {
      const eyes = onScreen(frame(head, 0, screen), 390 / 844, [head[0], head[1] + EYES, head[2]]);
      expect(eyes.x).toBeCloseTo(0, 4);
      expect(eyes.y).toBeCloseTo(0.47, 2);
    }
  });

  it('con il riquadro misurato sotto, gli occhi stanno nella parte che resta libera', () => {
    const screen = { width: 667, height: 290, wide: 55, below: 170 };
    const eyes = onScreen(frame(HEADS[0]!, 0, screen), 667 / 290, [
      HEADS[0]![0],
      HEADS[0]![1] + EYES,
      HEADS[0]![2],
    ]);
    // In pixel dall'alto: sopra il riquadro, che comincia a 120.
    expect(((1 - eyes.y) / 2) * 290).toBeLessThan(90);
    expect(eyes.x).toBeCloseTo(0, 4);
  });

  it('dal petto in su: la vita resta fuori', () => {
    const [head] = HEADS as [Vec3];
    const shot = frame(head, 0, SCREENS[1]!);
    expect(onScreen(shot, 16 / 9, [head[0], head[1] - 0.65, head[2]]).y).toBeLessThan(-1);
    expect(onScreen(shot, 16 / 9, [head[0], head[1] - 0.25, head[2]]).y).toBeGreaterThan(-1);
  });

  it('se qualcosa copre il viso si sposta di lato, senza avvicinarsi', () => {
    const [head] = HEADS as [Vec3];
    const screen = SCREENS[1]!;
    const first = chooseShot(head, 0, screen, open);
    const other = chooseShot(head, 0, screen, (position) => position[0] < head[0]);
    expect(frameSpeaker(blankFraming(), head, 0, other, screen).position[0]).toBeLessThan(head[0]);
    expect(other.turn).not.toBe(first.turn);
    expect(other.distance).toBe(first.distance);
  });

  it('contro un muro si avvicina allargando l’obiettivo', () => {
    const [head] = HEADS as [Vec3];
    const screen = SCREENS[1]!;
    const near = (position: Vec3) => Math.hypot(position[0] - head[0], position[2] - head[2]) < 1.5;
    const tight = chooseShot(head, 0, screen, near);
    expect(tight.distance).toBeLessThan(chooseShot(head, 0, screen, open).distance);
    const { fov } = frameSpeaker(blankFraming(), head, 0, tight, screen);
    expect(fov).toBeGreaterThan(35);
    expect(fov).toBeLessThanOrEqual(55);
  });

  it('non si mette dietro a una cosa che copre l’inquadratura, anche se il viso si vede', () => {
    const [head] = HEADS as [Vec3];
    const screen = SCREENS[1]!;
    const first = frame(head, 0, screen);
    // Un paralume fra la camera e chi parla, di fianco e sotto il viso: lo sguardo passa.
    const scene = new Scene();
    const shade = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial());
    shade.position.set(
      head[0] + (first.position[0] - head[0]) * 0.55 + 0.15,
      head[1] - 0.15,
      head[2] + (first.position[2] - head[2]) * 0.55,
    );
    scene.add(shade);
    const around = surfacesNear(scene, head, 2, new Object3D());
    expect(clutter(around, first, head, screen)).toBeGreaterThan(0.1);

    const shot = chooseShot(head, 0, screen, open, (view) => clutter(around, view, head, screen));
    const moved = frameSpeaker(blankFraming(), head, 0, shot, screen);
    expect(clutter(around, moved, head, screen)).toBeLessThanOrEqual(0.05);
  });

  it('ciò che sta dietro a chi parla non conta', () => {
    const [head] = HEADS as [Vec3];
    const screen = SCREENS[1]!;
    const wall = new Mesh(new BoxGeometry(4, 3, 0.1), new MeshBasicMaterial());
    wall.position.set(head[0], head[1], head[2] - 0.6);
    const scene = new Scene().add(wall);
    const around = surfacesNear(scene, head, 2, new Object3D());
    expect(around.length).toBeGreaterThan(0);
    expect(clutter(around, frame(head, 0, screen), head, screen)).toBe(0);
  });
});
