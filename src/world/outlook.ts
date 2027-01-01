// L'esterno che si vede dalle finestre del Garage: gli stessi pezzi della piazza, in versione leggera.

import { Group, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { OutlookFactory } from '../contracts';
import { underTheSun } from '../rendering/daylight';
import { buildFountain, buildGlobe } from './campus/features';
import { buildBanners, buildFurniture } from './campus/furniture';
import { buildGround } from './campus/ground';
import { Batch } from './campus/kit';
import { buildPark } from './campus/park';
import { buildBackyard, buildCourt } from './campus/backyard';
import { buildPassersby } from './campus/passersby';
import { buildDome, SUN } from './campus/sky';
import { buildSurroundings } from './campus/surroundings';
import { buildVegetation } from './campus/vegetation';

/** Da qui in poi, verso sud, bastano alberi semplici. */
const SIMPLE_TREES = -2;

const createOutlook: OutlookFactory = () => {
  const object = new Group();
  const details = new Group();
  details.name = 'details';
  object.add(details);

  /** Ogni pezzo in un gruppo col suo nome: si sa quanto pesa. */
  const part = <T>(name: string, build: (group: Group) => T, into: Group = object): T => {
    const group = new Group();
    group.name = name;
    into.add(group);
    return build(group);
  };

  const solid = new Batch();
  const glow = new Batch();
  part('ground', (g) => buildGround(g, solid, details));
  const fountain = part('fountain', (g) => buildFountain(g, solid, solid, glow));
  const globe = part('globe', buildGlobe);
  part('surroundings', buildSurroundings);
  const yard = part('backyard', (g) => {
    return buildBackyard(g, solid, glow, buildCourt(solid, glow));
  });
  object.add(solid.mesh(new MeshStandardMaterial({ vertexColors: true })));

  const furniture = new Batch();
  buildFurniture(furniture, glow);
  const banners = part('banners', buildBanners, details);
  part('vegetation', (g) => buildVegetation(g, SIMPLE_TREES), details);
  part('park', (g) => buildPark(g, glow, true), details);
  const passersby = part('passersby', buildPassersby, details);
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
      yard(time);
      passersby(time);
    },
  };
};

export default createOutlook;
