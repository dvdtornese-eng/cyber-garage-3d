// Pezzi comuni ai banchi che si muovono: flussi di frecce, cose che si accendono, colonne a tacche.

import * as THREE from 'three';
import { softDisc, type Vec } from '../../explorer/kit';

export interface Flow {
  mesh: THREE.InstancedMesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>;
  /** Dove sono le frecce a quell'istante; `speed` in giri al secondo. */
  run(time: number, speed: number): void;
}

const SAMPLES = 120;

/** Frecce che corrono lungo un percorso: aria, corrente. */
export function createFlow(path: readonly Vec[], color: number, count = 9, size = 0.07): Flow {
  const curve = new THREE.CatmullRomCurve3(
    path.map((point) => new THREE.Vector3(...point)),
    false,
    'centripetal',
  );
  const geometry = new THREE.ConeGeometry(size, size * 2.6, 10);
  geometry.rotateX(Math.PI / 2);
  const mesh: Flow['mesh'] = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    count,
  );
  mesh.frustumCulled = false;
  const front = new THREE.Vector3(0, 0, 1);
  const spots = curve.getSpacedPoints(SAMPLES);
  const turns = spots.map((_, i) =>
    new THREE.Quaternion().setFromUnitVectors(front, curve.getTangentAt(i / SAMPLES)),
  );
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const run = (time: number, speed: number) => {
    for (let i = 0; i < count; i++) {
      const at = (((i / count + time * speed) % 1) + 1) % 1;
      const spot = Math.round(at * SAMPLES);
      // Nascono e spariscono piccole, così agli estremi non saltano.
      scale.setScalar(Math.min(1, at * 7, (1 - at) * 7));
      mesh.setMatrixAt(i, matrix.compose(spots[spot]!, turns[spot]!, scale));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  run(0, 0);
  return { mesh, run };
}

export interface Glow {
  group: THREE.Group;
  /** Da 0, spento, a 1. */
  set(level: number, color?: number): void;
}

/** Una cosa che fa luce, con il suo alone se `halo` è più di zero. */
export function createGlow(
  geometry: THREE.BufferGeometry,
  color: number,
  at: Vec,
  halo = 0,
  off = 0x2a2622,
): Glow {
  const group = new THREE.Group();
  group.position.set(...at);
  const material = new THREE.MeshStandardMaterial({ color: off, emissive: color, roughness: 0.35 });
  const mesh = new THREE.Mesh(geometry, material);
  group.add(mesh);
  let sprite: THREE.Sprite | null = null;
  if (halo) {
    sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softDisc(0xffffff, 0.55),
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    sprite.scale.set(halo, halo, 1);
    sprite.raycast = () => {};
    group.add(sprite);
  }
  return {
    group,
    set(level, next) {
      if (next !== undefined) {
        material.emissive.set(next);
        sprite?.material.color.set(next);
      }
      material.emissiveIntensity = level * 1.7;
      if (sprite) {
        sprite.visible = level > 0.02;
        sprite.material.opacity = level * 0.8;
      }
    },
  };
}

export interface Notches {
  mesh: THREE.InstancedMesh;
  /** Quante tacche accese, da 0 a 1, e di che colore. */
  set(level: number, color: number): void;
}

/** Una colonna di tacche luminose, dal basso in alto. */
export function createNotches(count: number, width: number, height: number, at: Vec): Notches {
  const step = height / count;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(width, step * 0.68, 0.03),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    count,
  );
  mesh.position.set(...at);
  const matrix = new THREE.Matrix4();
  const shade = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.makeTranslation(0, (i + 0.5) * step, 0));
  const set = (level: number, color: number) => {
    for (let i = 0; i < count; i++)
      mesh.setColorAt(i, shade.set(i < Math.round(level * count) ? color : 0x20261a));
    mesh.instanceColor!.needsUpdate = true;
  };
  set(0, 0);
  return { mesh, set };
}

export const ease = (u: number): number => u * u * (3 - 2 * u);
export const mix = (from: number, to: number, u: number): number => from + (to - from) * u;
