// Chi passa nella piazza visto dalle finestre: figure leggere (circa 400 triangoli) che fanno il loro giro.

import {
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';
import { Batch } from './kit';

/** Anello a pista: due tratti dritti lunghi `straight` uniti da due mezzi giri. */
interface Round {
  x: number;
  z: number;
  straight: number;
  radius: number;
  /** I tratti dritti vanno lungo X o lungo Z. */
  along: 'x' | 'z';
  speed: number;
  start: number;
}

export const ROUNDS: readonly (Round & { coat: string; skin: string; hair: string; bag?: string })[] = [
  // Davanti: mai a meno di 12 metri dai vetri, da vicino sono solo sagome.
  {
    x: 10,
    z: 2,
    straight: 0,
    radius: 4.8,
    along: 'x',
    speed: 0.8,
    start: 17,
    coat: '#a8492f',
    skin: '#8d5f45',
    hair: '#17120f',
  },
  {
    x: 1.8,
    z: 2,
    straight: 14,
    radius: 0.9,
    along: 'z',
    speed: 1.2,
    start: 11,
    coat: '#34487a',
    skin: '#e0ac8a',
    hair: '#6a4026',
    bag: '#3b4652',
  },
  // Sul retro, davanti alla tettoia di carico.
  {
    x: 3,
    z: -38.5,
    straight: 13,
    radius: 0.5,
    along: 'x',
    speed: 0.9,
    start: 2,
    coat: '#6f8a45',
    skin: '#b57e5e',
    hair: '#3a2a22',
    bag: '#a8492f',
  },
];

/** Dove si trova chi ha fatto `walked` metri, e da che parte guarda. */
export function onRound({ x, z, straight, radius, along }: Round, walked: number): [number, number, number] {
  const turn = Math.PI * radius;
  let s = walked % (2 * straight + 2 * turn);
  let u: number;
  let v: number;
  let du: number;
  let dv: number;
  if (s < straight) [u, v, du, dv] = [s - straight / 2, -radius, 1, 0];
  else if ((s -= straight) < turn) {
    const a = s / radius;
    [u, v, du, dv] = [straight / 2 + Math.sin(a) * radius, -Math.cos(a) * radius, Math.cos(a), Math.sin(a)];
  } else if ((s -= turn) < straight) [u, v, du, dv] = [straight / 2 - s, radius, -1, 0];
  else {
    const a = (s - straight) / radius;
    [u, v, du, dv] = [-straight / 2 - Math.sin(a) * radius, Math.cos(a) * radius, -Math.cos(a), -Math.sin(a)];
  }
  return along === 'x' ? [x + u, z + v, Math.atan2(du, dv)] : [x + v, z + u, Math.atan2(dv, du)];
}

const TROUSERS = '#2b2f3a';
const SHOES = '#d9d4c8';

/** A copia unica, come il drone: le finestre tolgono i triangoli di ciò che sta fermo, non di chi cammina. */
function part(batch: Batch): InstancedMesh {
  const { geometry, material } = batch.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  return new InstancedMesh(geometry, material, 1);
}

function person({ coat, skin, hair, bag }: (typeof ROUNDS)[number]) {
  const figure = new Group();
  const torso = new Batch();
  torso.add(new CapsuleGeometry(0.19, 0.34, 2, 8).scale(1.1, 1, 0.75), coat, 0, 1.17, 0);
  torso.add(new IcosahedronGeometry(0.135, 1), skin, 0, 1.66, 0);
  torso.add(
    new SphereGeometry(0.148, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.35),
    hair,
    0,
    1.675,
    -0.008,
  );
  for (const side of [-1, 1]) {
    torso.add(new CylinderGeometry(0.052, 0.038, 0.6, 5).rotateZ(side * 0.09), coat, side * 0.27, 1.1, 0);
    torso.add(new IcosahedronGeometry(0.043, 0), skin, side * 0.3, 0.77, 0);
  }
  if (bag) torso.box(0.3, 0.4, 0.14, bag, 0, 1.2, -0.21);
  const body = new Group().add(part(torso));

  const legs = [-1, 1].map((side) => {
    const leg = new Batch();
    leg.cylinder(0.075, 0.055, 0.78, TROUSERS, 0, -0.39, 0, 6);
    leg.box(0.11, 0.08, 0.24, SHOES, 0, -0.8, 0.04);
    const hip = new Group().add(part(leg));
    hip.position.set(side * 0.095, 0.84, 0);
    return hip;
  });
  figure.add(body, ...legs);
  return { figure, legs };
}

export function buildPassersby(world: Group): (time: number) => void {
  const people = ROUNDS.map((round) => ({ round, ...person(round) }));
  world.add(...people.map((p) => p.figure));
  const walk = (time: number) => {
    for (const { round, figure, legs } of people) {
      const walked = round.start + time * round.speed;
      const [x, z, heading] = onRound(round, walked);
      // Un passo ogni 70 cm.
      const step = (walked / 1.4) * Math.PI * 2;
      figure.position.set(x, Math.abs(Math.cos(step)) * 0.035, z);
      figure.rotation.y = heading;
      legs[0]!.rotation.x = Math.sin(step) * 0.42;
      legs[1]!.rotation.x = -Math.sin(step) * 0.42;
    }
  };
  walk(0);
  return walk;
}
