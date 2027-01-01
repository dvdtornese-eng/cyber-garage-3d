import { DirectionalLight, HemisphereLight, PointLight, type Object3D } from 'three';
import type { AreaDefinition } from '../../contracts';
import type { Triple } from './kit';

export interface RoomLight {
  color: string;
  intensity: number;
  distance: number;
  /** Dal centro della stanza. */
  at: Triple;
}

/** Poche luci vicine, sempre lo stesso numero: si spostano nella stanza in cui si trova il giocatore. */
const POOL = 3;
const FADE = 0.25;

type Plan = Pick<AreaDefinition['bounds'], 'min' | 'max'>;

/** Luce calda da officina: una sola proietta ombre, sulla stanza in cui si sta o, dall'alto, su tutta la pianta. */
export function buildLights({ bounds }: { bounds: Plan }) {
  const sky = new HemisphereLight('#dbe8ff', '#9a7c60', 0.25);
  const sun = new DirectionalLight('#ffdcae', 2.2);
  const { camera } = sun.shadow;
  camera.far = 40;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 5;
  let framed: Plan | null = null;
  /** La mappa delle ombre ha sempre gli stessi punti: su una stanza sola sono più fitti e l'ombra è più nitida. */
  const frame = (plan: Plan) => {
    if (plan === framed) return;
    framed = plan;
    const { min, max } = plan;
    const x = (min[0] + max[0]) / 2;
    const z = (min[1] + max[1]) / 2;
    sun.position.set(x + 3.5, 11, z + 5);
    sun.target.position.set(x, 0, z);
    camera.right = (max[0] - min[0]) / 2 + 2;
    camera.top = (max[1] - min[1]) / 2 + 3;
    camera.left = -camera.right;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
  };
  frame(bounds);
  let shadowSize = 0;
  const pool = Array.from({ length: POOL }, () => new PointLight('#ffffff', 0, 1, 1.6));
  type Spot = { lights: readonly RoomLight[]; center: readonly [number, number] };
  let wanted: Spot | null = null;
  let shown = null as Spot | null;
  let level = 0;

  const place = () => {
    shown = wanted;
    pool.forEach((light, i) => {
      const source = shown?.lights[i];
      if (!source) return;
      light.color.set(source.color);
      light.distance = source.distance;
      light.position.set(source.at[0] + shown!.center[0], source.at[1], source.at[2] + shown!.center[1]);
    });
  };

  return {
    objects: [sky, sun, sun.target, ...pool] as Object3D[],
    /** Segue la qualità, che può cambiare anche mentre si gioca. 0: niente ombre. */
    shadows(size: number) {
      if (size === shadowSize) return;
      shadowSize = size;
      sun.castShadow = size > 0;
      if (size > 0) sun.shadow.mapSize.set(size, size);
      // three.js rifà la mappa delle ombre, della misura giusta, solo se non ne trova una.
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
    /** Dove cadono le ombre: una stanza, o niente per tutta la pianta. */
    cover: (room?: Plan) => frame(room ?? bounds),
    /** Luci della stanza in cui si entra. */
    show(lights: readonly RoomLight[], center: readonly [number, number]) {
      if (wanted?.lights === lights) return;
      wanted = { lights, center };
      if (!shown) {
        place();
        level = 1;
      }
    },
    update(delta: number) {
      if (shown !== wanted) {
        level = Math.max(0, level - delta / FADE);
        if (level === 0) place();
      } else level = Math.min(1, level + delta / FADE);
      for (let i = 0; i < POOL; i++) pool[i]!.intensity = (shown?.lights[i]?.intensity ?? 0) * level;
    },
  };
}
