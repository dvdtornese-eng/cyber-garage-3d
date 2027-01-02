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
  type Camera,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import type { QualityProfile } from '../../contracts';
import { degreesOf, haze, paintSky } from './surroundings-skyart';
import { onPhone } from './phone';

const RADIUS = 60;
/** Direzione del sole: circa 23 gradi sull'orizzonte, di fianco. */
export const SUN = new Vector3(34, 17, 18).normalize();
/** Mezza misura dell'area ombreggiata, di traverso e lungo il sole (che, basso, a terra si allunga). */
const SHADE = { across: 20, along: 12, ahead: 12 };
/** Gli assi della mappa delle ombre, per spostarla a passi di un punto e non farla tremolare. */
const RIGHT = new Vector3(0, 1, 0).cross(SUN).normalize();
const UP = SUN.clone().cross(RIGHT);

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

/** La cupola del cielo: segue chi guarda. `width`: punti della tela lungo l'orizzonte. */
export function buildDome(width: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const art = paintSky(width);
  art.generateMipmaps = false;
  // Il profilo della città è disegnato qui: sul telefono tiene più punti degli altri disegni.
  art.userData.phoneSide = 1536;
  art.minFilter = LinearFilter;
  // I triangoli della cupola guardano già verso l'interno.
  const sky = new Mesh(
    dome(48, 20),
    new MeshBasicMaterial({ map: art, fog: false, depthWrite: false, toneMapped: false }),
  );
  sky.frustumCulled = false;
  // Grande finché non si disegna: chi toglie dall'esterno ciò che cade nelle stanze non deve bucare il cielo.
  sky.scale.setScalar(20);
  sky.onBeforeRender = (_renderer, _scene, camera) => {
    sky.scale.setScalar(((camera as PerspectiveCamera).far * 0.9) / RADIUS);
    sky.position.copy(camera.position);
    // Dalle finestre la piazza è spostata rispetto alla stanza: la cupola resta comunque attorno a chi guarda.
    sky.parent?.worldToLocal(sky.position);
    sky.updateMatrixWorld();
  };
  return sky;
}

/** Cielo dipinto che segue la camera, nebbia del colore della foschia, sole basso di lato. */
export function buildSky(scene: Scene, quality: () => QualityProfile, camera: Camera): () => void {
  const sky = buildDome(quality().shadowMapSize > 0 ? 4096 : 2048);
  sky.renderOrder = -1;

  const fog = new Fog(haze, 45, 120);
  scene.fog = fog;
  scene.background = haze;
  // Meno luce riflessa uguale dappertutto: si leggono il sole caldo e le ombre fredde.
  scene.environmentIntensity = 0.36;

  // Basso e di fianco: scolpisce giunti e montanti. Lontano quanto basta perché il palazzo alto a est
  // stia dentro la mappa delle ombre e lasci una fascia di sole davanti all'ingresso.
  const sun = new DirectionalLight('#ffbd74', 4.6);
  const centre = new Vector3();
  const forward = new Vector3();
  // La mappa delle ombre è piccola: copre solo ciò che sta intorno a chi gioca, e lo segue.
  const aim = () => {
    camera.getWorldDirection(forward).setY(0).normalize();
    centre.copy(camera.position).setY(0).addScaledVector(forward, SHADE.ahead);
    const step = (SHADE.across * 2) / sun.shadow.mapSize.x;
    for (const axis of [RIGHT, UP]) {
      const at = centre.dot(axis);
      centre.addScaledVector(axis, Math.round(at / step) * step - at);
    }
    sun.target.position.copy(centre);
    sun.position.copy(SUN).multiplyScalar(70).add(centre);
  };
  const { across, along } = SHADE;
  Object.assign(sun.shadow.camera, {
    left: -across,
    right: across,
    top: along,
    bottom: -along,
    near: 5,
    far: 115,
  });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.03;
  // Oltre 1,5 i pochi campioni di three diventano grana.
  sun.shadow.radius = 1.2;
  // La qualità si cambia anche dal menu: l'ombra si accende, si spegne e cambia misura.
  const shade = () => {
    // Sul telefono, anche alzando la qualità, la mappa delle ombre non passa 1024.
    const size = Math.min(quality().shadowMapSize, onPhone(Infinity, 1024));
    sun.castShadow = size > 0;
    if (size === 0 || size === sun.shadow.mapSize.x) return;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  };
  scene.add(sky, new HemisphereLight('#94b4ff', '#7d6256', 0.65), sun, sun.target);

  // La qualità può cambiare durante il gioco: ombre, nebbia e cielo la seguono.
  const follow = () => {
    shade();
    aim();
    const { drawDistance: distance, level } = quality();
    // Nella qualità alta la tonalità da pellicola schiarisce il cielo: si compensa.
    sky.material.color.setScalar(level === 'high' ? 0.8 : 1);
    fog.far = distance * 1.08;
    fog.near = distance * 0.36;
  };
  follow();
  return follow;
}
