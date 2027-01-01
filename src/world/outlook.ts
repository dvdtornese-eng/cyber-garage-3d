// L'esterno che si vede dalle finestre del Garage: gli stessi pezzi della piazza, in versione leggera.

import { Group, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { OutlookFactory } from '../contracts';
import { underTheSun } from '../rendering/daylight';
import { buildFountain, buildGlobe } from './campus/features';
import { buildBanners, buildFurniture } from './campus/furniture';
import { buildGround } from './campus/ground';
import { Batch } from './campus/kit';
import { buildPark } from './campus/park';
import { buildDome, SUN } from './campus/sky';
import { buildSurroundings } from './campus/surroundings';
import { buildVegetation } from './campus/vegetation';

/** Da qui in poi, verso sud, bastano alberi semplici. */
const SIMPLE_TREES = -2;

const createOutlook: OutlookFactory = () => {
  const object = new Group();
  const details = new Group();
  object.add(details);

  const solid = new Batch();
  const glow = new Batch();
  buildGround(object, solid, details);
  const fountain = buildFountain(object, solid, solid, glow);
  const globe = buildGlobe(object);
  buildSurroundings(object);
  object.add(solid.mesh(new MeshStandardMaterial({ vertexColors: true })));

  const furniture = new Batch();
  buildFurniture(furniture, glow);
  const banners = buildBanners(details);
  buildVegetation(details, SIMPLE_TREES);
  buildPark(details, glow);
  details.add(
    furniture.mesh(new MeshStandardMaterial({ vertexColors: true })),
    glow.mesh(new MeshBasicMaterial({ vertexColors: true })),
  );
  underTheSun(object, SUN);

  const sky = buildDome(2048);
  // Per ultimo: si dipinge solo dove non c'è altro.
  sky.renderOrder = 1;
  object.add(sky);

  return {
    object,
    details,
    update(time) {
      globe(time);
      fountain(time);
      banners(time);
    },
  };
};

export default createOutlook;
