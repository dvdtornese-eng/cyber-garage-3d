// Un tavolo di legno nella sera, con le luci fuori fuoco: il posto in cui si guarda da vicino l'oggetto di un gioco.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ShellContext } from './types';

/** Numeri sempre uguali: venature e lampioni non cambiano da una partita all'altra. */
export const scatter = (i: number) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;

export function painted(
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (c) draw(c);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const dusk = () =>
  painted(512, 320, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, '#1d2440');
    sky.addColorStop(0.5, '#6d4c60');
    sky.addColorStop(0.72, '#bd815c');
    sky.addColorStop(1, '#262220');
    c.fillStyle = sky;
    c.fillRect(0, 0, 512, 320);
    for (let i = 0; i < 14; i++) {
      const x = scatter(i) * 512;
      const y = 120 + scatter(i + 40) * 100;
      const r = 12 + scatter(i + 80) * 30;
      const light = c.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, i % 4 ? 'rgba(255,200,120,0.75)' : 'rgba(120,215,235,0.6)');
      light.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = light;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });

/** Il legno chiaro dei banchi: assi di toni un poco diversi, ciascuna con la sua venatura. */
const wood = () =>
  painted(512, 512, (c) => {
    const tones = ['#907763', '#846c59', '#987e69', '#8a725f', '#7f6755'];
    for (let plank = 0; plank < 5; plank++) {
      const top = plank * 102.4;
      c.globalAlpha = 1;
      c.fillStyle = tones[plank]!;
      c.fillRect(0, top, 512, 103);
      c.strokeStyle = '#5f432c';
      for (let i = 0; i < 16; i++) {
        const seed = plank * 31 + i;
        const y = top + 4 + scatter(seed) * 94;
        const from = scatter(seed + 200) * 360 - 60;
        const long = 130 + scatter(seed + 400) * 330;
        c.globalAlpha = 0.12 + scatter(seed + 7) * 0.3;
        c.lineWidth = 0.8 + scatter(seed + 11) * 2;
        c.beginPath();
        c.moveTo(from, y);
        c.bezierCurveTo(
          from + long / 3,
          y + scatter(seed + 3) * 12 - 6,
          from + long / 1.5,
          y,
          from + long,
          y,
        );
        c.stroke();
      }
      c.globalAlpha = 0.55;
      c.fillStyle = '#3f2a18';
      c.fillRect(0, top, 512, 2);
      // La testata fra due tavole, in un punto diverso per ogni asse.
      c.fillRect(60 + scatter(plank + 50) * 390, top, 2, 102);
    }
  });

/**
 * Nelle finestre più strette di `design` l'inquadratura si allarga: ai lati non si perde niente. Vale dal primo
 * disegno, quindi anche dietro la regola.
 */
export function keepWidth(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  design = 1.6,
  changed?: (narrow: boolean) => void,
): void {
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  let aspect = 0;
  scene.onBeforeRender = () => {
    if (camera.aspect === aspect) return;
    aspect = camera.aspect;
    const wide = Math.max(1, design / aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangent * wide));
    changed?.(wide > 1);
    camera.updateProjectionMatrix();
  };
}

export type Stage = ReturnType<typeof createStage>;

/** `bare`: solo luci e camera, per i giochi che portano dietro il posto vero. */
export function createStage(context: Pick<ShellContext, 'environment' | 'quality'>, bare = false) {
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T): T => (owned.push(item), item);

  const scene = new THREE.Scene();
  scene.background = bare ? new THREE.Color('#16110e') : keep(dusk());
  scene.environment = context.environment('workshop');
  scene.environmentIntensity = 0.6;
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 30);

  scene.add(new THREE.HemisphereLight('#cfd8ff', '#3a2a1c', 0.6));
  const sun = new THREE.DirectionalLight('#ffd2a4', 2.4);
  sun.position.set(-2.4, 3.2, 2.4);
  // In qualità bassa niente ombre: sui computer modesti contano i fotogrammi.
  sun.castShadow = context.quality.shadowMapSize > 0;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 10 });
  sun.shadow.bias = -0.0004;
  keep(sun);
  const rim = new THREE.DirectionalLight('#6fd0ea', 1.1);
  rim.position.set(2.6, 1.6, -2.2);
  scene.add(sun, rim);

  function mesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: readonly [number, number, number],
    parent: THREE.Object3D = scene,
  ): THREE.Mesh {
    const node = new THREE.Mesh(keep(geometry), keep(material));
    node.position.set(...at);
    node.castShadow = node.receiveShadow = true;
    parent.add(node);
    return node;
  }

  const standard = (color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0) =>
    keep(new THREE.MeshStandardMaterial({ color, roughness, metalness }));

  // Il piano del tavolo: la sua faccia di sopra sta a quota zero.
  if (!bare) {
    const planks = keep(wood());
    mesh(
      new RoundedBoxGeometry(5.4, 0.16, 3, 3, 0.05),
      new THREE.MeshStandardMaterial({ map: planks, roughness: 0.55 }),
      [0, -0.08, 0],
    );
  }

  return {
    scene,
    camera,
    keep,
    mesh,
    standard,
    dispose(): void {
      for (const item of owned) item.dispose();
      owned.length = 0;
    },
  };
}
