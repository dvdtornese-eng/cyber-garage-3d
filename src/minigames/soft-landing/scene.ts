// Il portatile lasciato acceso sul tavolo, da vicino: lo schermo è la tela del gioco.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ShellContext } from '../shell/types';
import { createStage, keepWidth, painted } from '../shell/stage';

const WIDTH = 2.5;
const HEIGHT = 1.4;
/** Quanto è inclinato indietro lo schermo. */
const LEAN = 0.16;

/** Tasti con il bordo smussato e un filo di luce fra l'uno e l'altro. */
const keyboard = () =>
  painted(512, 256, (c) => {
    c.fillStyle = '#4c4942';
    c.fillRect(0, 0, 512, 256);
    // Il fondo sotto i tasti lascia passare la luce.
    c.fillStyle = '#9a6f35';
    c.fillRect(8, 6, 496, 172);
    const cap = (x: number, y: number, w: number, h: number) => {
      const face = c.createLinearGradient(0, y, 0, y + h);
      face.addColorStop(0, '#45413a');
      face.addColorStop(0.18, '#2a2723');
      face.addColorStop(1, '#171512');
      c.fillStyle = face;
      c.beginPath();
      c.roundRect(x, y, w, h, 5);
      c.fill();
    };
    const wide = (496 - 13 * 3) / 13;
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < 13; col++) cap(9.5 + col * (wide + 3), 8 + row * 34, wide, 31);
    // La barra spaziatrice e il riquadro del tocco.
    c.fillStyle = '#4c4942';
    c.fillRect(136, 142, 240, 36);
    c.fillStyle = '#9a6f35';
    c.fillRect(138, 142, 236, 36);
    cap(141, 145, 230, 30);
    cap(176, 188, 160, 60);
  });

export function createLaptopScene(
  context: Pick<ShellContext, 'environment' | 'quality'>,
  display: HTMLCanvasElement,
) {
  const stage = createStage(context);
  const { camera, scene, mesh, standard, keep } = stage;
  camera.position.set(0, 1.5, 3.85);
  camera.lookAt(0, 0.8, -0.2);
  // Lo schermo del portatile si deve vedere tutto.
  keepWidth(scene, camera, 1.28);

  const metal = standard('#8d8a83', 0.35, 0.85);
  const dark = standard('#1a1815', 0.4, 0.5);

  mesh(new RoundedBoxGeometry(WIDTH + 0.16, 0.08, 1.15, 3, 0.03), metal, [0, 0.04, 0.22]);
  const keys = mesh(
    new THREE.PlaneGeometry(WIDTH - 0.08, 0.95),
    new THREE.MeshStandardMaterial({ map: keep(keyboard()), roughness: 0.6 }),
    [0, 0.082, 0.24],
  );
  keys.rotation.x = -Math.PI / 2;

  const lid = new THREE.Group();
  lid.position.set(0, 0.08, -0.36);
  lid.rotation.x = -LEAN;
  scene.add(lid);
  mesh(
    new RoundedBoxGeometry(WIDTH + 0.16, HEIGHT + 0.16, 0.06, 3, 0.025),
    dark,
    [0, HEIGHT / 2 + 0.07, -0.035],
    lid,
  );

  const picture = keep(new THREE.CanvasTexture(display));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  const screen = mesh(
    new THREE.PlaneGeometry(WIDTH, HEIGHT),
    new THREE.MeshBasicMaterial({ map: picture, toneMapped: false }),
    [0, HEIGHT / 2 + 0.07, 0.001],
    lid,
  );
  screen.castShadow = screen.receiveShadow = false;
  // La spia della fotocamera.
  mesh(
    new THREE.CircleGeometry(0.012, 16),
    new THREE.MeshBasicMaterial({ color: '#8fdc14', toneMapped: false }),
    [0, HEIGHT + 0.11, 0.001],
    lid,
  );
  // Lo schermo acceso schiarisce la tastiera.
  const spill = new THREE.PointLight('#ffb25a', 0.5, 2, 2);
  spill.position.set(0, 0.55, 0.05);
  scene.add(spill);

  return {
    scene,
    camera,
    /** Dove sta nella scena un punto dello schermo, dato in parti della larghezza e dell'altezza. */
    point(u: number, v: number, into: THREE.Vector3): THREE.Vector3 {
      into.set((u - 0.5) * WIDTH, (0.5 - v) * HEIGHT, 0);
      screen.updateWorldMatrix(true, false);
      return screen.localToWorld(into);
    },
    /** Da chiamare quando la tela è stata ridisegnata. */
    refresh(): void {
      picture.needsUpdate = true;
    },
    dispose(): void {
      stage.dispose();
    },
  };
}
