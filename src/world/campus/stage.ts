// La piazza come fondale per i giochi all'aperto: quella già costruita oppure, rigiocando dal Libretto da
// un'altra zona, una messa in piedi per l'occasione con gli stessi pezzi.

import {
  Color,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Scene,
  type Camera,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { disposeTree } from '../../rendering/dispose';
import { withSurfaces } from '../../rendering/surfaces';
import { buildFountain, buildGlobe } from './features';
import { buildBanners, buildFurniture } from './furniture';
import { buildGarage } from './building';
import { buildGround } from './ground';
import { Batch } from './kit';
import { buildPark } from './park';
import { buildSky } from './sky';
import { buildSurroundings } from './surroundings';
import { buildVegetation } from './vegetation';

/** La tinta delle lampade: oltre il bianco, così nella qualità alta hanno l'alone. */
const LAMP = new Color().setScalar(1.7);

type Fountain = (time: number, reach?: number) => void;

let live: { scene: Scene; fountain: Fountain } | null = null;

/** La zona piazza si annuncia quando è pronta e si ritira quando si butta. */
export function setLivePiazza(piazza: typeof live): void {
  live = piazza;
}

export interface PiazzaStage {
  scene: Scene;
  fountain: Fountain;
  /** Alla chiusura del gioco: rimette l'acqua com'era, o butta ciò che è stato costruito. */
  release(): void;
}

/** Tre soli materiali per tutto ciò che sta fermo: pieno, vetro, luci. */
export function sealBatches(world: Group, solid: Batch, glass: Batch, glow: Batch): void {
  world.add(
    solid.mesh(withSurfaces(new MeshStandardMaterial({ vertexColors: true }))),
    glass.mesh(
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.18,
        metalness: 0.15,
        emissive: '#16405e',
        flatShading: true,
      }),
      'receive',
    ),
    glow.mesh(new MeshBasicMaterial({ vertexColors: true, color: LAMP }), 'none'),
  );
}

export function piazzaStage(setup: {
  camera: Camera;
  quality: QualityProfile;
  reflections: Texture;
  t(key: TextKey): string;
}): PiazzaStage {
  if (live) {
    const { scene, fountain } = live;
    return { scene, fountain, release: () => fountain(0) };
  }
  const scene = new Scene();
  scene.environment = setup.reflections;
  const world = new Group();
  scene.add(world);
  buildSky(scene, () => setup.quality, setup.camera)();
  const solid = new Batch();
  const glass = new Batch();
  const glow = new Batch();
  buildGround(world, solid);
  buildGarage(world, solid, glow, setup.t('area.garage'));
  buildFurniture(solid, glow);
  const fountain = buildFountain(world, solid, glass, glow);
  buildGlobe(world);
  buildBanners(world);
  buildVegetation(world);
  buildSurroundings(world);
  buildPark(world, glow);
  sealBatches(world, solid, glass, glow);
  return { scene, fountain, release: () => disposeTree(scene) };
}
