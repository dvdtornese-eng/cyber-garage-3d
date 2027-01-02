// La bici del gioco, in metri: guarda verso +X, le ruote poggiano a y = 0, i pedali sono all'origine.
// La trasmissione sta a parte: la stessa forma fa la bici e il primo piano che la ingrandisce.

import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { merge, paint } from '../../world/campus/kit';
import { FRONT, REAR, RING, SPROCKET, WHEEL, type Gear } from './logic';

const TEAL = '#1f9bb5';
const RUBBER = '#1b1d21';
const ALU = '#c3cad2';
const STEEL = '#7d858f';
const LEATHER = '#6e4526';
const LIME = '#a8f030';

export const CRANK = 0.165;
export const BB_Y = 0.3;
export const SADDLE = [-0.2, 0.9] as const;
export const GRIP = [0.46, 1.04, 0.22] as const;
/** Quanto sta in fuori il pedale. */
export const PEDAL_Z = 0.13;
/** I piani della catena: il pignone grande sta verso la ruota. */
const PLANE: Readonly<Record<Gear, number>> = { 1: 0.05, 2: 0.067, 3: 0.084 };
const RING_Z = 0.067;
const LINKS = 46;

export interface Kit {
  /** Vernice e metallo, con i colori nei vertici. */
  solid: MeshStandardMaterial;
  link: MeshStandardMaterial;
  mark: MeshBasicMaterial;
  keep<T extends BufferGeometry | Material>(item: T): T;
}

export function createKit(): Kit & { dispose(): void } {
  const owned: { dispose(): void }[] = [];
  const keep = <T extends BufferGeometry | Material>(item: T): T => (owned.push(item), item);
  return {
    keep,
    solid: keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35 })),
    link: keep(new MeshStandardMaterial({ roughness: 0.3, metalness: 0.6 })),
    mark: keep(new MeshBasicMaterial({ color: LIME, fog: false })),
    dispose(): void {
      for (const item of owned) item.dispose();
      owned.length = 0;
    },
  };
}

const UP = new Vector3(0, 1, 0);

/** Un tubo dritto da `a` a `b`. */
function rod(
  a: readonly number[],
  b: readonly number[],
  radius: number,
  color: string,
  sides = 7,
): BufferGeometry {
  const from = new Vector3(a[0], a[1], a[2]);
  const to = new Vector3(b[0], b[1], b[2]);
  const along = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, along.length(), sides);
  const turn = new Object3D();
  turn.quaternion.setFromUnitVectors(UP, along.normalize());
  geometry.applyQuaternion(turn.quaternion);
  return paint(
    geometry.translate((a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2),
    color,
    'paint',
  );
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) =>
  paint(new BoxGeometry(w, h, d).translate(x, y, z), color, 'paint');
const disc = (r: number, h: number, x: number, y: number, z: number, color: string, sides = 12) =>
  paint(new CylinderGeometry(r, r, h, sides).rotateX(Math.PI / 2).translate(x, y, z), color, 'paint');

/** Un disco dentato piatto nel piano XY, con eventuali fori fra le razze. */
function cog(radius: number, thickness: number, z: number, color: string, windows = 0): BufferGeometry {
  const teeth = Math.round(radius * 220);
  const shape = new Shape();
  for (let i = 0; i <= teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const r = radius + (i % 4 < 2 ? 0.009 : -0.005);
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(r, 0);
  }
  for (let i = 0; i < windows; i++) {
    const a = (i / windows) * Math.PI * 2;
    const b = a + (Math.PI * 2) / windows - 0.35;
    const hole = new Path();
    hole.absarc(0, 0, radius * 0.72, a, b, false);
    hole.absarc(0, 0, radius * 0.3, b, a, true);
    shape.holes.push(hole);
  }
  return paint(
    new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 5 }).translate(
      0,
      0,
      z - thickness / 2,
    ),
    color,
    'paint',
  );
}

function wheel(kit: Kit, x: number): Mesh {
  const parts: BufferGeometry[] = [
    paint(new TorusGeometry(WHEEL - 0.028, 0.03, 8, 36), RUBBER, 'paint'),
    paint(new TorusGeometry(WHEEL - 0.065, 0.013, 4, 36), ALU, 'paint'),
    disc(0.035, 0.1, 0, 0, 0, STEEL, 10),
  ];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    parts.push(
      rod([0, 0, i % 2 ? 0.03 : -0.03], [Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0], 0.0045, ALU, 3),
    );
  }
  // Un catarifrangente: si vede che la ruota gira.
  parts.push(box(0.035, 0.09, 0.03, 0, 0.2, 0.015, '#ff9a2e'));
  const mesh = new Mesh(kit.keep(merge(parts)), kit.solid);
  mesh.position.set(x, WHEEL, 0);
  return mesh;
}

export interface Drivetrain {
  group: Group;
  /** `crank`: angolo dei pedali. `gear`: da 1 a 3, anche a metà fra due mentre la catena si sposta. */
  pose(crank: number, gear: number): void;
}

const mix = (values: Readonly<Record<Gear, number>>, gear: number): number => {
  const low = Math.min(2, Math.max(1, Math.floor(gear))) as Gear;
  return values[low] + (values[(low + 1) as Gear] - values[low]) * (gear - low);
};

/** Corona, pedivelle, i tre pignoni, il cambio e la catena che li lega. */
export function createDrivetrain(kit: Kit): Drivetrain {
  const group = new Group();
  const solid = (parts: BufferGeometry[]) => new Mesh(kit.keep(merge(parts)), kit.solid);

  const chainring = solid([
    cog(RING, 0.008, 0.06, '#aab2bc', 5),
    disc(0.028, 0.15, 0, 0, 0, STEEL),
    rod([0, 0, PEDAL_Z - 0.04], [0, CRANK, PEDAL_Z - 0.04], 0.016, '#2a2e35'),
    rod([0, 0, -PEDAL_Z + 0.04], [0, -CRANK, -PEDAL_Z + 0.04], 0.016, '#2a2e35'),
  ]);
  chainring.position.set(0, BB_Y, 0);
  const pedals = [1, -1].map((side) => {
    const pedal = solid([
      box(0.105, 0.028, 0.08, 0, 0, side * PEDAL_Z, RUBBER),
      box(0.108, 0.012, 0.03, 0, 0, side * (PEDAL_Z + 0.027), '#ff9a2e'),
    ]);
    group.add(pedal);
    return pedal;
  });

  const cassette = solid([
    cog(SPROCKET[1], 0.007, PLANE[1] - 0.008, '#6a727d', 6),
    cog(SPROCKET[2], 0.007, PLANE[2] - 0.006, '#9199a4', 4),
    cog(SPROCKET[3], 0.007, PLANE[3] - 0.005, '#c6ccd4'),
    disc(0.022, 0.06, 0, 0, 0.075, '#3a3f47', 8),
  ]);
  cassette.position.set(-REAR, WHEEL, 0);

  // Il pignone in uso si accende.
  const mark = new Mesh(kit.keep(new TorusGeometry(1, 0.085, 4, 30)), kit.mark);

  const cage = solid([
    rod([0, 0.015, 0], [0.025, -0.075, 0], 0.013, '#2a2e35'),
    disc(0.024, 0.012, 0, 0.012, 0, '#d8a33a'),
    disc(0.024, 0.012, 0.025, -0.075, 0, '#d8a33a'),
  ]);

  const chain = new InstancedMesh(kit.keep(new BoxGeometry(1, 0.02, 0.016)), kit.link, LINKS);
  chain.frustumCulled = false;
  const shade = new Color();
  for (let i = 0; i < LINKS; i++) chain.setColorAt(i, shade.set(i % 2 ? '#e9edf2' : '#3d434c'));
  group.add(chainring, cassette, mark, cage, chain);

  const dummy = new Object3D();
  let travel = 0;
  let last: number | null = null;

  return {
    group,
    pose(crank, gear) {
      if (last !== null) travel += (crank - last) * RING;
      last = crank;
      const r = mix(SPROCKET, gear);
      const z = mix(PLANE, gear);
      chainring.rotation.z = -crank;
      for (let i = 0; i < 2; i++) {
        const a = crank + i * Math.PI;
        pedals[i]!.position.set(Math.sin(a) * CRANK, BB_Y + Math.cos(a) * CRANK, 0);
      }
      cassette.rotation.z = (-crank * RING) / r;
      mark.position.set(-REAR, WHEEL, z + 0.008);
      mark.scale.set(r - 0.014, r - 0.014, 0.07);
      cage.position.set(-REAR + 0.015, WHEEL - r - 0.035, z + 0.004);

      // La catena: due tratti tangenti e due archi, corona davanti e pignone dietro.
      const dx = REAR;
      const dy = BB_Y - WHEEL;
      const reach = Math.hypot(dx, dy);
      const toward = Math.atan2(dy, dx);
      const open = Math.acos((r - RING) / reach);
      const up = toward + open;
      const down = toward - open;
      const straight = Math.sqrt(reach * reach - (RING - r) ** 2);
      const front = RING * (up - down);
      const back = r * (Math.PI * 2 - (up - down));
      const total = straight * 2 + front + back;
      const pitch = total / LINKS;
      for (let i = 0; i < LINKS; i++) {
        let s = (i * pitch + travel) % total;
        if (s < 0) s += total;
        let x: number;
        let y: number;
        let depth = RING_Z;
        let tilt: number;
        if (s < straight) {
          // Sopra, dal pignone alla corona.
          const k = s / straight;
          x = -REAR + Math.cos(up) * r + (dx + Math.cos(up) * (RING - r)) * k;
          y = WHEEL + Math.sin(up) * r + (dy + Math.sin(up) * (RING - r)) * k;
          depth = z + (RING_Z - z) * k;
          tilt = up - Math.PI / 2;
        } else if (s < straight + front) {
          const a = up - (s - straight) / RING;
          x = Math.cos(a) * RING;
          y = BB_Y + Math.sin(a) * RING;
          tilt = a - Math.PI / 2;
        } else if (s < straight * 2 + front) {
          // Sotto, dalla corona al pignone.
          const k = (s - straight - front) / straight;
          x = Math.cos(down) * RING + (-REAR + Math.cos(down) * r - Math.cos(down) * RING) * k;
          const from = BB_Y + Math.sin(down) * RING;
          y = from + (WHEEL + Math.sin(down) * r - from) * k;
          depth = RING_Z + (z - RING_Z) * k;
          tilt = down - Math.PI / 2;
        } else {
          const a = down - (s - straight * 2 - front) / r;
          x = -REAR + Math.cos(a) * r;
          y = WHEEL + Math.sin(a) * r;
          depth = z;
          tilt = a - Math.PI / 2;
        }
        dummy.position.set(x, y, depth + 0.004);
        dummy.rotation.set(0, 0, tilt);
        dummy.scale.set(pitch * 0.8, i % 2 ? 1 : 0.7, 1);
        dummy.updateMatrix();
        chain.setMatrixAt(i, dummy.matrix);
      }
      chain.instanceMatrix.needsUpdate = true;
    },
  };
}

export interface Bike {
  group: Group;
  drivetrain: Drivetrain;
  /** `travelled`: metri fatti, per le ruote. */
  pose(travelled: number, crank: number, gear: number): void;
}

export function createBike(kit: Kit): Bike {
  const group = new Group();
  const rear = [-REAR, WHEEL, 0];
  const crank = [0, BB_Y, 0];
  const seat = [-0.17, 0.79, 0];
  const head = [0.4, 0.83, 0];
  const neck = [0.43, 0.7, 0];
  const front = [FRONT, WHEEL, 0];
  const parts: BufferGeometry[] = [
    rod(crank, seat, 0.026, TEAL),
    rod(crank, neck, 0.03, TEAL),
    rod([-0.16, 0.76, 0], head, 0.024, TEAL),
    rod(neck, [0.39, 0.87, 0], 0.033, TEAL),
    rod(seat, [-0.2, 0.89, 0], 0.014, ALU),
    box(0.25, 0.045, 0.1, SADDLE[0] - 0.01, SADDLE[1] + 0.005, 0, LEATHER),
    box(0.1, 0.035, 0.05, SADDLE[0] + 0.13, SADDLE[1] + 0.005, 0, LEATHER),
    rod([0.39, 0.86, 0], [0.38, 1.02, 0], 0.017, ALU),
    rod([0.38, 1.02, 0], [0.42, 1.04, 0], 0.017, ALU),
    rod([0.42, 1.04, -0.25], [0.42, 1.04, 0.25], 0.014, ALU),
    // Il cestino con il tubo dei disegni, come sulla bici appoggiata al lampione.
    box(0.2, 0.02, 0.22, 0.62, 0.78, 0, STEEL),
    rod([0.43, 0.76, 0], [0.62, 0.77, 0], 0.012, STEEL),
    rod([0.64, 0.8, -0.08], [0.6, 1.08, 0.08], 0.042, '#e9e3d6'),
  ];
  for (const x of [0.52, 0.72])
    for (const z of [-0.11, 0.11]) parts.push(rod([x, 0.78, z], [x, 0.9, z], 0.006, STEEL, 4));
  for (const z of [-0.11, 0.11]) parts.push(rod([0.52, 0.9, z], [0.72, 0.9, z], 0.007, STEEL, 4));
  for (const x of [0.52, 0.72]) parts.push(rod([x, 0.9, -0.11], [x, 0.9, 0.11], 0.007, STEEL, 4));
  for (const side of [-1, 1]) {
    parts.push(
      rod([crank[0]!, crank[1]!, side * 0.035], [rear[0]!, rear[1]!, side * 0.045], 0.013, TEAL),
      rod([seat[0]!, seat[1]! - 0.04, side * 0.02], [rear[0]!, rear[1]!, side * 0.045], 0.011, TEAL),
      rod([neck[0]!, neck[1]!, side * 0.045], [front[0]!, front[1]!, side * 0.05], 0.017, TEAL),
      disc(0.022, 0.11, GRIP[0] - 0.04, GRIP[1], side * 0.23, RUBBER, 8),
    );
  }
  // Parafanghi sottili sopra le ruote.
  for (const x of [-REAR, FRONT])
    parts.push(
      paint(
        new TubeGeometry(
          new CatmullRomCurve3(
            [0.3, 0.42, 0.54, 0.66].map(
              (k) =>
                new Vector3(
                  x + Math.cos(Math.PI * k) * (WHEEL + 0.025),
                  WHEEL + Math.sin(Math.PI * k) * (WHEEL + 0.025),
                  0,
                ),
            ),
          ),
          12,
          0.018,
          5,
        ),
        TEAL,
        'paint',
      ),
    );
  parts.push(paint(new SphereGeometry(0.035, 8, 6).translate(0.47, 0.93, 0), '#fff2b8', 'paint'));
  const frame = new Mesh(kit.keep(merge(parts)), kit.solid);
  const wheels = [wheel(kit, -REAR), wheel(kit, FRONT)];
  const drivetrain = createDrivetrain(kit);
  group.add(frame, ...wheels, drivetrain.group);
  return {
    group,
    drivetrain,
    pose(travelled, angle, gear) {
      for (const one of wheels) one.rotation.z = -travelled / WHEEL;
      drivetrain.pose(angle, gear);
    },
  };
}
