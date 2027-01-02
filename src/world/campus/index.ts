import { Group, PMREMGenerator, Scene, type WebGLRenderer, type WebGLRenderTarget, Vector3 } from 'three';
import type { AreaFactory } from '../../contracts';
import { buildGarage } from './building';
import { buildFountain, buildGlobe } from './features';
import { buildBanners, buildFurniture } from './furniture';
import { buildBackyard } from './backyard';
import { buildGround } from './ground';
import { buildLawns } from './lawns';
import { Batch } from './kit';
import { buildPark } from './park';
import { buildDrainByte } from './drain-byte';
import { buildFila } from './fila';
import { watchHunts } from './hunts';
import { bikeChain, buildSecrets, droppedPrint } from './secrets';
import { buildAmbient } from './life';
import { buildSky } from './sky';
import { buildSurroundings } from './surroundings';
import { sealBatches, setLivePiazza } from './stage';
import { buildVegetation } from './vegetation';
import { slimTextures } from './phone';

/** La piazza fotografata una volta da davanti all'ingresso: è ciò che vetri e metalli riflettono. */
function photograph(renderer: WebGLRenderer, scene: Scene): WebGLRenderTarget {
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0, 0.5, 200, { size: 128, position: new Vector3(0, 3.5, -10) });
  generator.dispose();
  return target;
}

const createCampus: AreaFactory = async ({ game, models }) => {
  const scene = new Scene();
  scene.environment = game.environment('day');
  scene.environmentIntensity = 0.5;
  const world = new Group();
  scene.add(world);
  const followQuality = buildSky(scene, () => game.quality, game.camera);

  // Tre soli materiali per tutto ciò che sta fermo: pieno, vetro, luci.
  const solid = new Batch();
  const glass = new Batch();
  const glow = new Batch();
  buildGround(world, solid);
  const garage = buildGarage(world, solid, glow, game.text('area.garage'));
  buildFurniture(solid, glow);
  const yard = buildBackyard(world, solid, glow);
  buildLawns(solid, glow);
  const secrets = buildSecrets(world, solid, glow, game.camera.position);
  const print = droppedPrint(world);
  const chain = bikeChain(world);
  const fountain = buildFountain(world, solid, glass, glow);
  const globe = buildGlobe(world);
  const banners = buildBanners(world);
  buildVegetation(world);
  buildSurroundings(world);
  const ambient = buildAmbient(world, game.camera.position);
  buildPark(world, glow);
  sealBatches(world, solid, glass, glow);
  // Prima della fotografia: è il primo disegno della scena.
  slimTextures(scene);

  const probe = photograph(game.renderer, scene);
  for (const material of garage.reflective) {
    material.envMap = probe.texture;
    material.needsUpdate = true;
  }

  const hunts = watchHunts(game);
  const drainByte = buildDrainByte(world, game, models);
  const fila = buildFila(game);
  world.add(fila.group);
  setLivePiazza({ scene, fountain });

  let time = 0;
  return {
    scene,
    dispose() {
      hunts.dispose();
      drainByte.dispose();
      fila.dispose();
      setLivePiazza(null);
      probe.dispose();
    },
    update(delta) {
      followQuality();
      hunts.update(time, delta);
      print.visible = 'il-drone-in-ronda' in game.save.state.discoveries;
      chain('la-catena-caduta' in game.save.state.discoveries);
      drainByte.update(delta);
      if (game.reducedMotion) return;
      time += delta;
      globe(time);
      fountain(time, hunts.jets);
      banners(time);
      garage.update(time);
      ambient(time, delta);
      secrets(time);
      yard(time);
    },
  };
};

export default createCampus;
