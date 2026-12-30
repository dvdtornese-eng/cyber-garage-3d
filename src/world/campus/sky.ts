import {
  BufferGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type Scene,
} from 'three';
import type { QualityProfile } from '../../contracts';
import { degreesOf, haze, paintSky } from './surroundings-skyart';

const RADIUS = 60;
/** Direzione del sole: circa 23 gradi sull'orizzonte, di fianco. */
export const SUN = new Vector3(34, 17, 18).normalize();

/** Cupola con la tela stesa sopra: colonne per l'azimut, righe per la quota. */
function dome(columns: number, rows: number): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const up = (degreesOf(j / rows) * Math.PI) / 180;
    for (let i = 0; i <= columns; i++) {
      const turn = (i / columns - 0.5) * Math.PI * 2;
      position.push(
        Math.sin(turn) * Math.cos(up) * RADIUS,
        Math.sin(up) * RADIUS,
        -Math.cos(turn) * Math.cos(up) * RADIUS,
      );
      uv.push(i / columns, j / rows);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const a = j * (columns + 1) + i;
      const b = a + columns + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Cielo dipinto che segue la camera, nebbia del colore della foschia, sole basso di lato. */
export function buildSky(scene: Scene, quality: () => QualityProfile): () => void {
  const art = paintSky(quality().shadowMapSize > 0 ? 4096 : 2048);
  art.generateMipmaps = false;
  art.minFilter = LinearFilter;
  // I triangoli della cupola guardano già verso l'interno.
  const sky = new Mesh(
    dome(48, 20),
    new MeshBasicMaterial({ map: art, fog: false, depthWrite: false, toneMapped: false }),
  );
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  sky.onBeforeRender = (_renderer, _scene, camera) => {
    sky.position.copy(camera.position);
    sky.updateMatrixWorld();
  };

  const fog = new Fog(haze, 45, 120);
  scene.fog = fog;
  scene.background = haze;
  // Meno luce riflessa uguale dappertutto: si leggono il sole caldo e le ombre fredde.
  scene.environmentIntensity = 0.36;

  // Basso e di fianco: scolpisce giunti e montanti. Lontano quanto basta perché il palazzo alto a est
  // stia dentro la mappa delle ombre e lasci una fascia di sole davanti all'ingresso.
  const sun = new DirectionalLight('#ffbd74', 4.6);
  sun.target.position.set(0, 0, -4);
  sun.position.copy(SUN).multiplyScalar(70).add(sun.target.position);
  const { shadowMapSize } = quality();
  if (shadowMapSize > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 22, bottom: -22, near: 5, far: 115 });
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
  }
  scene.add(sky, new HemisphereLight('#94b4ff', '#7d6256', 0.65), sun, sun.target);

  // La qualità può cambiare durante il gioco: nebbia e cielo seguono la distanza di disegno.
  const follow = () => {
    const { drawDistance: distance, level } = quality();
    // Nella qualità alta la tonalità da pellicola schiarisce il cielo: si compensa.
    sky.material.color.setScalar(level === 'high' ? 0.8 : 1);
    fog.far = distance * 1.08;
    fog.near = distance * 0.36;
    sky.scale.setScalar((distance * 0.9) / RADIUS);
  };
  follow();
  return follow;
}
