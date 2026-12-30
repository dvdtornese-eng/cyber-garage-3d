import { Color, Group, MeshBasicMaterial, MeshStandardMaterial, Scene } from 'three';
import type { AreaFactory } from '../../contracts';
import { withSurfaces } from '../../rendering/surfaces';
import { buildGarage } from './building';
import { buildFountain, buildGlobe } from './features';
import { buildBanners, buildFurniture } from './furniture';
import { buildGround } from './ground';
import { Batch } from './kit';
import { buildSky } from './sky';
import { buildSurroundings } from './surroundings';
import { buildVegetation } from './vegetation';

/** Oltre 1 è luce: nella qualità alta lascia un alone. */
const LAMP = new Color().setScalar(1.7);

const createCampus: AreaFactory = async ({ game }) => {
  const scene = new Scene();
  scene.environment = game.environment('day');
  scene.environmentIntensity = 0.5;
  const world = new Group();
  scene.add(world);
  const followQuality = buildSky(scene, () => game.quality);

  // Tre soli materiali per tutto ciò che sta fermo: pieno, vetro, luci.
  const solid = new Batch();
  const glass = new Batch();
  const glow = new Batch();
  buildGround(world, solid);
  buildGarage(world, solid, glass, glow, game.text('area.garage'));
  buildFurniture(solid, glow);
  const fountain = buildFountain(world, solid, glass, glow);
  const globe = buildGlobe(world);
  const banners = buildBanners(world);
  buildVegetation(world);
  buildSurroundings(world);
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

  let time = 0;
  return {
    scene,
    update(delta) {
      followQuality();
      if (game.reducedMotion) return;
      time += delta;
      globe(time);
      fountain(time);
      banners(time);
    },
  };
};

export default createCampus;
