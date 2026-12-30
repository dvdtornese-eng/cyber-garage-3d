import {
  BackSide,
  BufferAttribute,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Scene,
} from 'three';
import type { QualityProfile } from '../../contracts';

const HORIZON = '#cfe6f2';
const ZENITH = '#4f98e0';
const RADIUS = 60;

/** Cielo sfumato che segue la camera, nebbia dello stesso colore dell'orizzonte, sole del pomeriggio. */
export function buildSky(scene: Scene, quality: () => QualityProfile): () => void {
  const geometry = new SphereGeometry(RADIUS, 24, 16);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const horizon = new Color(HORIZON);
  const zenith = new Color(ZENITH);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const up = Math.max(0, position.getY(i) / RADIUS);
    color.lerpColors(horizon, zenith, Math.min(1, up * 2.2) ** 0.8).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const sky = new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }),
  );
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  sky.onBeforeRender = (_renderer, _scene, camera) => {
    sky.position.copy(camera.position);
    sky.updateMatrixWorld();
  };

  const fog = new Fog(HORIZON, 45, 120);
  scene.fog = fog;
  scene.background = horizon;

  const sun = new DirectionalLight('#ffe2b4', 3.4);
  sun.position.set(20, 30, 24);
  sun.target.position.set(0, 0, -4);
  const { shadowMapSize } = quality();
  if (shadowMapSize > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 5, far: 85 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
  }
  scene.add(sky, new HemisphereLight('#dcefff', '#a89a78', 0.25), sun, sun.target);

  // La qualità può cambiare durante il gioco: nebbia e cielo seguono la distanza di disegno.
  const follow = () => {
    const distance = quality().drawDistance;
    fog.far = distance * 1.08;
    fog.near = distance * 0.36;
    sky.scale.setScalar((distance * 0.9) / RADIUS);
  };
  follow();
  return follow;
}
