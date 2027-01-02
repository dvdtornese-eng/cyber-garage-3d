// Le cose nascoste della piazza: la radio di Tullio, il portatile con il gioco del drone e gli indizi delle scoperte.
// Ciò che sta fermo finisce nelle mesh che ci sono già; si muovono solo il quadrante e lo schermo.

import {
  BoxGeometry,
  CatmullRomCurve3,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
  Vector2,
  TubeGeometry,
  Vector3,
} from 'three';
import { layout } from '../../content/areas/campus';
import { C, type Batch } from './kit';
import { createPlant, LEAVES, POT, potGeometry, sensorProngs, soilGeometry } from './pot';

const ORANGE = '#f2811d';
const NIGHT = '#15181d';
const METAL = '#b9c0c8';
const LEATHER = '#7a4a2e';
/** I giochi si fanno notare da 6 m: la telecamera sta qualche metro dietro a chi gioca. */
const NOTICE = 10;

/** Vecchia radio a valvole su uno sgabello, con un filo staccato che penzola. */
function radio(solid: Batch, glow: Batch): void {
  const [x, z] = layout.secrets.radio;
  solid.cylinder(0.2, 0.2, 0.05, C.wood, x, 0.45, z, 8);
  for (const [dx, dz] of [
    [-0.12, -0.12],
    [0.12, -0.12],
    [-0.12, 0.12],
    [0.12, 0.12],
  ] as const)
    solid.box(0.035, 0.43, 0.035, C.woodDark, x + dx, 0.215, z + dz);
  // La cassa guarda il viale (-x).
  solid.box(0.17, 0.24, 0.38, LEATHER, x, 0.595, z);
  solid.box(0.01, 0.17, 0.2, '#d8c9a3', x - 0.09, 0.6, z - 0.06);
  for (const i of [-2, 0, 2]) solid.box(0.008, 0.16, 0.014, LEATHER, x - 0.097, 0.6, z - 0.06 + i * 0.03);
  for (const dz of [0.075, 0.145])
    solid.add(
      new CylinderGeometry(0.026, 0.026, 0.035, 5).rotateZ(Math.PI / 2),
      NIGHT,
      x - 0.095,
      0.545,
      z + dz,
    );
  solid.add(new CylinderGeometry(0.006, 0.006, 0.42, 4).rotateX(0.5), METAL, x, 0.9, z + 0.22);
  solid.add(new TorusGeometry(0.085, 0.01, 3, 6, Math.PI).rotateY(Math.PI / 2), METAL, x, 0.715, z);
  // Il filo allentato: è il primo indizio.
  solid.add(
    new TorusGeometry(0.11, 0.008, 3, 7, Math.PI * 1.2).rotateZ(Math.PI * 0.9),
    NIGHT,
    x - 0.05,
    0.5,
    z - 0.22,
  );
  glow.box(0.028, 0.028, 0.028, ORANGE, x - 0.15, 0.42, z - 0.22);
}

/** L'antenna a pettine appoggiata allo schienale della panchina di Tullio. */
function leaningAntenna(solid: Batch, glow: Batch): void {
  const [x, z] = layout.secrets.antenna;
  /** Il piede per terra e di quanto pende verso lo schienale. */
  const foot = x - 0.25;
  const lean = 0.52;
  const length = 1.1;
  const at = (along: number): [number, number] => [foot - Math.sin(lean) * along, Math.cos(lean) * along];
  const [mx, my] = at(length / 2);
  solid.add(new CylinderGeometry(0.018, 0.018, length, 6).rotateZ(lean), METAL, mx, my, z);
  for (const [i, width] of [0.44, 0.36, 0.29, 0.22].entries()) {
    const [px, py] = at(length - 0.06 - i * 0.14);
    solid.add(new CylinderGeometry(0.011, 0.011, width, 5).rotateX(Math.PI / 2), METAL, px, py, z);
    for (const side of [-1, 1]) solid.box(0.04, 0.04, 0.04, ORANGE, px, py, z + (side * width) / 2);
  }
  const [gx, gy] = at(0.22);
  solid.add(new CylinderGeometry(0.035, 0.035, 0.24, 6).rotateZ(lean), NIGHT, gx, gy, z);
  glow.box(0.03, 0.03, 0.03, '#8fdc14', gx + 0.04, gy + 0.05, z);
}

/** Il cesto di vimini rimasto al piede del grande albero, con qualche seme attorno. */
function seedBasket(solid: Batch): void {
  const [x, z] = layout.secrets.seedBasket;
  // Su di fuori e giù di dentro: si vede anche guardando nel cesto.
  const wall = [
    [0.18, 0.01],
    [0.25, 0.27],
    [0.23, 0.27],
    [0.16, 0.03],
    [0, 0.03],
  ].map(([r, y]) => new Vector2(r, y));
  solid.add(new LatheGeometry(wall, 14), C.wood, x, 0, z);
  for (const [y, r] of [
    [0.07, 0.2],
    [0.14, 0.22],
    [0.21, 0.238],
    [0.27, 0.255],
  ] as const)
    solid.add(new TorusGeometry(r, 0.018, 5, 20).rotateX(Math.PI / 2), '#e3b978', x, y, z);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stave = new BoxGeometry(0.018, 0.28, 0.018).rotateZ(-0.26).translate(0.23, 0.14, 0);
    solid.add(stave.rotateY(a), '#e3b978', x, 0, z);
  }
  for (const [dx, dz] of [
    [0.38, 0.05],
    [0.3, -0.22],
    [-0.1, 0.36],
  ] as const)
    solid.box(0.07, 0.05, 0.07, '#f4b92c', x + dx, 0.04, z + dz, dx * 5);
}

/** Il totem con la mappa: un buco scuro nello schermo e il tassello caduto ai suoi piedi. */
function brokenMap(solid: Batch, glow: Batch): void {
  const [x, z] = layout.secrets.totem;
  // Lo schermo guarda chi arriva, girato un poco verso il viale (come i totem, `furniture-screens.ts`).
  const turn = 0.3;
  const front = (side: number, out: number): [number, number] => [
    x + Math.cos(turn) * side + Math.sin(turn) * out,
    z - Math.sin(turn) * side + Math.cos(turn) * out,
  ];
  const [hx, hz] = front(0.12, 0.153);
  solid.box(0.17, 0.17, 0.006, NIGHT, hx, 1.08, hz, turn);
  const [px, pz] = front(0.3, 0.5);
  solid.box(0.18, 0.02, 0.18, NIGHT, px, 0.02, pz, 0.8);
  glow.box(0.14, 0.004, 0.14, '#2f7d5a', px, 0.033, pz, 0.8);
  glow.box(0.14, 0.004, 0.028, '#d9cfb0', px, 0.036, pz, 0.8);
}

/** La stessa faccia vista da dietro: le foglie si guardano anche da sotto. */
function back(geometry: BufferGeometry): BufferGeometry {
  const copy = geometry.clone();
  const index = copy.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  const normal = copy.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return copy;
}

/** Il vaso che Nives ha lasciato «un minuto» su un banchetto, col sensore e il biglietto. */
function lentPot(solid: Batch, glow: Batch): void {
  const [x, z] = layout.secrets.pot;
  const top = layout.secrets.potTable;
  solid.box(0.8, 0.05, 0.52, C.wood, x, top - 0.025, z);
  for (const dx of [-0.34, 0.34])
    for (const dz of [-0.2, 0.2])
      solid.box(0.05, top - 0.05, 0.05, C.woodDark, x + dx, (top - 0.05) / 2, z + dz);
  solid.add(potGeometry(16), '#b4603a', x, top, z);
  solid.add(soilGeometry(), C.soil, x, top, z);
  // Appassita quel tanto che basta per farsi guardare.
  LEAVES.forEach((spec, i) => {
    const { geometry, shape } = createPlant([spec]);
    shape(0.25);
    const color = spec.flower ? '#f1efe4' : i % 2 ? '#3f7d38' : '#4f9140';
    solid.add(back(geometry), color, x, top, z);
    solid.add(geometry, color, x, top, z);
  });
  for (const prong of sensorProngs(0.09, 0.1)) solid.add(prong, METAL, x, top, z);
  solid.box(0.045, 0.06, 0.008, '#1f6b4a', x + 0.09, top + POT.soil + 0.085, z + 0.1);
  glow.box(0.014, 0.014, 0.01, ORANGE, x + 0.09, top + POT.soil + 0.1, z + 0.106);
  // Il biglietto appeso al bordo.
  solid.box(0.09, 0.06, 0.004, '#f1e6c4', x - 0.07, top + POT.height - 0.06, z + 0.208, -0.3);
}

/** Indizi delle scoperte: segnalibro sul quaderno, frecce attorno al globo, fotocamera sotto il drone. */
function clues(solid: Batch, glow: Batch): void {
  solid.box(0.03, 0.006, 0.12, ORANGE, 5.9, 0.527, 10.44, 0.32);

  const [gx, gz] = layout.globe;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = gx + Math.sin(a) * 3.65;
    const z = gz + Math.cos(a) * 3.65;
    // Una punta di freccia rivolta nel verso del giro, sopra i conci attorno al globo.
    for (const side of [-1, 1])
      glow.box(
        0.22,
        0.006,
        0.045,
        '#2792b5',
        x + Math.sin(a) * side * 0.07,
        0.032,
        z + Math.cos(a) * side * 0.07,
        a + side * 0.7,
      );
  }

  const [x, z] = layout.secrets.droneMark;
  const paint = '#d8d3c4';
  for (const dz of [-0.2, 0.2]) solid.box(0.62, 0.006, 0.04, paint, x, 0.014, z + dz);
  for (const dx of [-0.31, 0.31]) solid.box(0.04, 0.006, 0.44, paint, x + dx, 0.014, z);
  solid.box(0.18, 0.006, 0.08, paint, x - 0.14, 0.014, z - 0.25);
  solid.add(new TorusGeometry(0.11, 0.022, 3, 12).rotateX(Math.PI / 2), paint, x, 0.016, z);
  // Due frecce in giù, cioè abbassati.
  for (const dz of [0.38, 0.54])
    for (const side of [-1, 1])
      solid.box(0.2, 0.006, 0.04, ORANGE, x + side * 0.08, 0.014, z + dz, side * 0.6);
}

/** Il quadrante della radio lampeggia; il portatile sulla pedana pulsa quando ci si avvicina. */
function signals(world: Group, viewer: Vector3): (time: number) => void {
  const [rx, rz] = layout.secrets.radio;
  const lime = new Color('#8fdc14');
  const dial = new Mesh(new BoxGeometry(0.008, 0.05, 0.1), new MeshBasicMaterial());
  dial.position.set(rx - 0.09, 0.665, rz + 0.11);

  // Sullo schermo del portatile passa la sagoma di un drone.
  const { x, z, turn } = layout.secrets.laptop;
  const screen = new Group();
  screen.position.set(x, 0.195, z);
  screen.rotation.y = turn;
  const shade = new MeshBasicMaterial({ color: '#0d1b14' });
  const drone = new Group();
  const body = new Mesh(new BoxGeometry(0.05, 0.016, 0.002), shade);
  const rotor = new BoxGeometry(0.028, 0.005, 0.002);
  drone.add(body);
  for (const side of [-1, 1]) {
    const blade = new Mesh(rotor, shade);
    blade.position.set(side * 0.034, 0.014, 0);
    drone.add(blade);
  }
  const light = new Mesh(new BoxGeometry(0.31, 0.18, 0.002), new MeshBasicMaterial());
  screen.add(light, drone);
  drone.position.z = 0.003;
  world.add(dial, screen);
  dial.material.color.copy(lime).multiplyScalar(1.5);

  // Fermo (movimento ridotto): quadrante acceso e sagoma al centro dello schermo.
  light.material.color.set('#3fbf86');

  return (time) => {
    dial.material.color.copy(lime).multiplyScalar(Math.sin(time * 4) > 0.2 ? 1.9 : 0.35);
    const near = Math.hypot(viewer.x - x, viewer.z - z) < NOTICE;
    light.material.color.set('#3fbf86').multiplyScalar(near ? 1 + 0.55 * Math.sin(time * 5) : 0.55);
    drone.position.x = ((time * 0.09) % 0.36) - 0.18;
    drone.position.y = Math.sin(time * 2.2) * 0.035;
    drone.visible = near && Math.abs(drone.position.x) < 0.12;
  };
}

/** La stampa che il drone lascia cadere sul segno: la piazza la mostra solo dopo la scoperta. */
export function droppedPrint(world: Group): Group {
  const [x, z] = layout.secrets.droneMark;
  const print = new Group();
  print.position.set(x + 0.08, 0.022, z + 0.06);
  print.rotation.y = 0.5;
  const paper = new Mesh(new BoxGeometry(0.34, 0.006, 0.26), new MeshBasicMaterial({ color: '#f1ece0' }));
  const view = new Mesh(new BoxGeometry(0.29, 0.006, 0.18), new MeshBasicMaterial({ color: '#4f6f8c' }));
  view.position.set(0, 0.002, -0.022);
  print.add(paper, view);
  world.add(print);
  return print;
}

/** La catena della bici al lampione: penzola fino a terra finché qualcuno non la rimette. */
export function bikeChain(world: Group): (mended: boolean) => void {
  const [x, z] = layout.secrets.bike;
  // Gli stessi giri della bici (furniture-life.ts): ruotata verso il viale e inclinata sul palo.
  const bike = new Group();
  bike.position.set(x, 0.01, z);
  bike.rotation.y = -0.42;
  const leaning = new Group();
  leaning.rotation.z = 0.16;
  bike.add(leaning);
  const steel = new MeshBasicMaterial({ color: '#8d959e' });
  const tube = (points: readonly (readonly [number, number])[], closed: boolean) =>
    new Mesh(
      new TubeGeometry(
        new CatmullRomCurve3(
          points.map(([y, dz]) => new Vector3(0.06, y, dz)),
          closed,
          'catmullrom',
          0.1,
        ),
        40,
        0.007,
        4,
        closed,
      ),
      steel,
    );
  const on = tube(
    [
      [0.395, -0.07],
      [0.38, -0.53],
      [0.3, -0.53],
      [0.205, -0.07],
      [0.3, 0.025],
    ],
    true,
  );
  const off = tube(
    [
      [0.38, -0.53],
      [0.3, -0.36],
      [0.03, -0.24],
      [0.015, 0.04],
      [0.02, 0.17],
      [0.17, 0.06],
      [0.22, -0.07],
      [0.04, -0.14],
      [0.18, -0.42],
      [0.3, -0.53],
    ],
    false,
  );
  leaning.add(on, off);
  world.add(bike);
  return (mended) => {
    on.visible = mended;
    off.visible = !mended;
  };
}

export function buildSecrets(
  world: Group,
  solid: Batch,
  glow: Batch,
  viewer: Vector3,
): (time: number) => void {
  radio(solid, glow);
  leaningAntenna(solid, glow);
  brokenMap(solid, glow);
  clues(solid, glow);
  seedBasket(solid);
  lentPot(solid, glow);
  return signals(world, viewer);
}
