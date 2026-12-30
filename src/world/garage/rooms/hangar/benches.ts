import { Group, PlaneGeometry, TorusGeometry, type Object3D } from 'three';
import { BENCH_X, BENCH_Z } from '../../../../content/rooms/garage-hangar';
import { Batch, type Materials } from '../../kit';

const PI = Math.PI;
/** Quota del piano di lavoro. */
const TOP = 0.95;
const STEEL = '#3b4356';
const DARK = '#22262f';
const PALE = '#cfd6e0';

export type BenchId = 'electronics-bench' | 'drone-bench' | 'printing-bench' | 'robotics-bench';

interface Parts {
  solid: Batch;
  glow: Batch;
  screen: Batch;
  halo: Batch;
  lit: boolean;
}

/** Colore acceso o, a postazione spenta, la sua versione senza corrente. */
const power = (lit: boolean, on: string, off = '#2c313b') => (lit ? on : off);

function table({ solid, glow, lit }: Parts, accent: string): void {
  solid.soft([2.4, 0.08, 1.1], '#b9834f', [0, TOP - 0.04, 0], 0.025);
  for (const x of [-1.1, 1.1]) {
    for (const z of [-0.45, 0.45]) solid.box([0.09, TOP - 0.08, 0.09], STEEL, [x, (TOP - 0.08) / 2, z]);
    solid.box([0.07, 0.07, 0.82], STEEL, [x, 0.18, 0]);
  }
  solid.box([2.2, 0.04, 0.8], '#8a6242', [0, 0.3, -0.04]);
  solid.soft([0.55, 0.32, 0.5], '#c56a43', [-0.65, 0.48, -0.08]);
  solid.soft([0.6, 0.24, 0.55], '#4f6f8c', [0.5, 0.44, -0.1]);
  solid.box([2.29, 0.2, 0.05], '#46566e', [0, 0.77, 0.47]);
  glow.plane(1.5, 0.045, power(lit, accent, '#3a414e'), [0, 0.77, 0.497]);
}

/** Piccolo monitor nell'angolo dietro, rivolto verso il giocatore. */
function monitor({ solid, glow, screen, lit }: Parts, x: number, turn: number): void {
  const z = -0.38;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  solid.box([0.2, 0.02, 0.14], DARK, [x, TOP + 0.01, z], [0, turn, 0]);
  solid.box([0.05, 0.16, 0.04], DARK, [x, TOP + 0.09, z], [0, turn, 0]);
  solid.soft([0.56, 0.36, 0.05], DARK, [x, TOP + 0.34, z], 0.015, [0, turn, 0]);
  const at = [x + sin * 0.028, TOP + 0.34, z + cos * 0.028] as const;
  if (lit) screen.plane(0.5, 0.3, '#ffffff', at, [0, turn, 0]);
  else glow.plane(0.5, 0.3, '#151a24', at, [0, turn, 0]);
}

/** Lampada a sospensione: il cavo parte dalla capriata sopra il banco. */
function pendant({ solid, glow, halo, lit }: Parts, accent: string): void {
  solid.cyl(0.012, 0.012, 1.65, DARK, [0, 3.7, 0], undefined, 5);
  solid.cyl(0.08, 0.34, 0.24, lit ? '#d9893c' : '#474d5a', [0, 2.78, 0], undefined, 14);
  glow.cyl(0.28, 0.28, 0.02, power(lit, '#fff0c4', '#565b66'), [0, 2.65, 0], undefined, 14);
  if (!lit) return;
  halo.add(new PlaneGeometry(3.6, 2.6), '#4a3518', [0, TOP + 0.012, 0], [-PI / 2, 0, 0]);
  halo.add(new PlaneGeometry(1.2, 0.7), '#6b5530', [0, 2.62, 0]);
  halo.add(new PlaneGeometry(4, 3), accent, [0, 0.012, 0.5], [-PI / 2, 0, 0]);
}

function electronics(parts: Parts): void {
  const { solid, glow, lit } = parts;
  // Il centro del piano (0,8 × 0,6 m) resta libero per la scheda interattiva.
  solid.box([0.86, 0.008, 0.66], '#2f6f73', [0, TOP + 0.004, 0.04]);
  // Lampada con lente, a sinistra.
  solid.cyl(0.11, 0.13, 0.05, DARK, [-0.95, TOP + 0.025, 0.22]);
  solid.cyl(0.022, 0.022, 0.62, PALE, [-0.99, TOP + 0.34, 0.2], [0, 0, 0.12]);
  solid.cyl(0.022, 0.022, 0.5, PALE, [-0.87, TOP + 0.71, 0.2], [0, 0, -1.2]);
  solid.add(new TorusGeometry(0.17, 0.032, 6, 18), PALE, [-0.62, TOP + 0.74, 0.2], [PI / 2 - 0.35, 0, 0]);
  glow.add(
    new TorusGeometry(0.135, 0.012, 4, 18),
    power(lit, '#dffbff'),
    [-0.62, TOP + 0.73, 0.2],
    [PI / 2 - 0.35, 0, 0],
  );
  // Cassettiera dei componenti.
  solid.soft([0.62, 0.44, 0.26], '#54657c', [-0.78, TOP + 0.22, -0.38], 0.02);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 3; row++) {
      const x = -1.0 + column * 0.145;
      const y = TOP + 0.085 + row * 0.135;
      solid.box([0.125, 0.11, 0.02], ['#e0a447', '#d8dde6', '#4fb3c4'][(column + row) % 3]!, [x, y, -0.245]);
      solid.box([0.04, 0.015, 0.012], DARK, [x, y, -0.229]);
    }
  }
  // Schede generiche a destra.
  for (const [x, z, turn, tint] of [
    [0.72, 0.18, 0.3, '#2e8b57'],
    [0.98, -0.02, -0.2, '#2a6fb0'],
  ] as const) {
    solid.box([0.3, 0.02, 0.22], tint, [x, TOP + 0.012, z], [0, turn, 0]);
    solid.box([0.09, 0.028, 0.09], DARK, [x, TOP + 0.036, z], [0, turn, 0]);
    solid.box([0.16, 0.025, 0.03], '#d7b35a', [x, TOP + 0.034, z - 0.075], [0, turn, 0]);
    glow.box([0.022, 0.018, 0.022], power(lit, '#7dff9a'), [x + 0.1, TOP + 0.031, z + 0.06]);
  }
  // Stagnatore sul suo supporto.
  solid.box([0.14, 0.05, 0.1], '#e0a447', [0.62, TOP + 0.025, -0.2]);
  solid.cyl(0.018, 0.03, 0.26, DARK, [0.64, TOP + 0.13, -0.2], [0, 0, -0.9]);
  monitor(parts, 0.86, -0.4);
}

function drone(parts: Parts): void {
  const { solid, glow, lit } = parts;
  solid.cyl(0.26, 0.3, 0.05, DARK, [0, TOP + 0.025, 0]);
  solid.cyl(0.035, 0.035, 0.42, PALE, [0, TOP + 0.26, 0]);
  const y = TOP + 0.52;
  solid.soft([0.4, 0.14, 0.34], '#e8ecf2', [0, y, 0], 0.06);
  solid.soft([0.22, 0.07, 0.2], '#e0843c', [0, y + 0.1, 0], 0.03);
  glow.box([0.14, 0.035, 0.012], power(lit, '#5ee8ff'), [0, y, 0.175]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 0.4;
      const z = sz * 0.3;
      solid.box(
        [0.56, 0.035, 0.055],
        STEEL,
        [sx * 0.23, y, sz * 0.17],
        [0, -Math.atan2(sz * 0.3, sx * 0.4), 0],
      );
      solid.cyl(0.05, 0.05, 0.11, DARK, [x, y + 0.035, z]);
      const blade = sz > 0 ? '#e0843c' : '#3f8fd4';
      solid.box([0.38, 0.008, 0.055], blade, [x, y + 0.1, z], [0, sx * sz * 0.7, 0]);
      solid.cyl(0.018, 0.018, 0.03, PALE, [x, y + 0.11, z]);
      glow.box([0.03, 0.02, 0.03], power(lit, sz > 0 ? '#ff8a5c' : '#5ee8ff'), [x, y - 0.035, z]);
    }
  }
  // Radiocomando, batterie ed eliche di ricambio.
  solid.soft([0.34, 0.07, 0.2], DARK, [-0.82, TOP + 0.035, 0.22], 0.03);
  for (const x of [-0.9, -0.74]) solid.cyl(0.02, 0.02, 0.07, PALE, [x, TOP + 0.1, 0.22]);
  for (let i = 0; i < 3; i++)
    solid.soft([0.2, 0.09, 0.11], '#4f6f8c', [0.72 + i * 0.02, TOP + 0.045, 0.3 - i * 0.14], 0.02);
  for (let i = 0; i < 3; i++)
    solid.box([0.34, 0.008, 0.05], '#e0843c', [-0.8, TOP + 0.01 + i * 0.01, -0.18], [0, i * 0.8, 0]);
  monitor(parts, 0.86, -0.4);
}

function printing(parts: Parts): void {
  const { solid, glow, lit } = parts;
  // Stampante a telaio generica.
  solid.soft([0.86, 0.12, 0.7], STEEL, [-0.2, TOP + 0.06, -0.08], 0.03);
  for (const x of [-0.6, 0.2]) {
    for (const z of [-0.4, 0.24]) solid.box([0.05, 0.82, 0.05], DARK, [x, TOP + 0.53, z]);
    solid.box([0.05, 0.05, 0.69], DARK, [x, TOP + 0.96, -0.08]);
  }
  for (const z of [-0.4, 0.24]) solid.box([0.85, 0.05, 0.05], DARK, [-0.2, TOP + 0.96, z]);
  solid.box([0.82, 0.04, 0.04], PALE, [-0.2, TOP + 0.62, -0.08]);
  solid.soft([0.14, 0.14, 0.12], '#e0843c', [-0.14, TOP + 0.6, -0.08], 0.02);
  solid.cone(0.025, 0.06, '#d7b35a', [-0.14, TOP + 0.5, -0.08], [PI, 0, 0]);
  solid.box([0.56, 0.02, 0.46], '#8fa3b8', [-0.2, TOP + 0.15, -0.08]);
  // Il pezzo in stampa.
  for (let i = 0; i < 5; i++) {
    solid.cyl(
      0.11 - i * 0.012,
      0.11 - i * 0.012,
      0.045,
      '#4fd0c0',
      [-0.14, TOP + 0.183 + i * 0.045, -0.08],
      [0, i * 0.3, 0],
      6,
    );
  }
  glow.box([0.2, 0.045, 0.012], power(lit, '#5ee8ff'), [-0.2, TOP + 0.06, 0.277]);
  // Bobine su un perno.
  solid.box([0.04, 0.42, 0.04], DARK, [0.45, TOP + 0.21, -0.36]);
  solid.box([0.04, 0.42, 0.04], DARK, [1.1, TOP + 0.21, -0.36]);
  solid.cyl(0.014, 0.014, 0.65, PALE, [0.775, TOP + 0.4, -0.36], [0, 0, PI / 2], 6);
  for (const [x, tint] of [
    [0.56, '#e0573c'],
    [0.77, '#e8b13c'],
    [0.98, '#3f8fd4'],
  ] as const) {
    solid.cyl(0.1, 0.1, 0.12, tint, [x, TOP + 0.4, -0.36], [0, 0, PI / 2], 14);
    for (const side of [-0.07, 0.07])
      solid.cyl(0.14, 0.14, 0.018, DARK, [x + side, TOP + 0.4, -0.36], [0, 0, PI / 2], 14);
  }
  // Pezzi già stampati.
  solid.cone(0.08, 0.16, '#e0573c', [0.55, TOP + 0.08, 0.26]);
  solid.add(new TorusGeometry(0.08, 0.032, 6, 14), '#e8b13c', [0.82, TOP + 0.032, 0.2], [PI / 2, 0, 0]);
  solid.soft([0.12, 0.12, 0.12], '#3f8fd4', [1.02, TOP + 0.06, 0.3], 0.02, [0, 0.5, 0]);
  monitor(parts, -0.92, 0.4);
}

function robotics(parts: Parts, root: Group, materials: Materials): ((time: number) => void) | null {
  const { solid, glow, lit } = parts;
  solid.cyl(0.22, 0.26, 0.09, DARK, [0.1, TOP + 0.045, -0.15], undefined, 16);
  glow.cyl(0.205, 0.205, 0.015, power(lit, '#5ee8ff'), [0.1, TOP + 0.097, -0.15], undefined, 16);
  solid.cyl(0.13, 0.15, 0.16, '#e0843c', [0.1, TOP + 0.18, -0.15]);
  // Braccio: spalla e gomito sono nodi separati, così può muoversi.
  const shoulder = new Group();
  shoulder.position.set(0.1, TOP + 0.3, -0.15);
  const upper = new Batch();
  upper.cyl(0.085, 0.085, 0.2, DARK, [0, 0, 0], [PI / 2, 0, 0]);
  upper.soft([0.12, 0.56, 0.11], '#e8ecf2', [0, 0.28, 0], 0.045);
  shoulder.add(upper.mesh(materials.matte, 'cast'));
  const elbow = new Group();
  elbow.position.y = 0.56;
  const fore = new Batch();
  fore.cyl(0.07, 0.07, 0.17, DARK, [0, 0, 0], [PI / 2, 0, 0]);
  fore.soft([0.095, 0.44, 0.09], '#e0843c', [0, 0.22, 0], 0.035);
  fore.soft([0.16, 0.08, 0.1], DARK, [0, 0.47, 0], 0.02);
  for (const x of [-0.055, 0.055]) fore.box([0.028, 0.14, 0.055], PALE, [x, 0.57, 0]);
  elbow.add(fore.mesh(materials.matte, 'cast'));
  shoulder.add(elbow);
  shoulder.rotation.z = lit ? 0.5 : 0.75;
  elbow.rotation.z = lit ? -1.5 : -2.1;
  root.add(shoulder);

  // Ingranaggi, cubetti e un piccolo robot in costruzione.
  for (const [x, z, radius] of [
    [-0.65, 0.22, 0.1],
    [-0.45, 0.32, 0.065],
  ] as const) {
    solid.cyl(radius, radius, 0.035, PALE, [x, TOP + 0.018, z], undefined, 9);
    solid.cyl(radius * 0.3, radius * 0.3, 0.05, DARK, [x, TOP + 0.025, z]);
  }
  for (const [x, z, tint] of [
    [0.55, 0.3, '#e0573c'],
    [0.7, 0.18, '#3f8fd4'],
    [0.82, 0.34, '#e8b13c'],
  ] as const) {
    solid.soft([0.1, 0.1, 0.1], tint, [x, TOP + 0.05, z], 0.012, [0, x * 4, 0]);
  }
  solid.soft([0.24, 0.2, 0.18], '#e8ecf2', [-0.82, TOP + 0.16, -0.28], 0.05);
  solid.soft([0.2, 0.15, 0.16], '#e8ecf2', [-0.82, TOP + 0.34, -0.28], 0.06);
  for (const x of [-0.9, -0.74]) solid.box([0.07, 0.06, 0.2], DARK, [x, TOP + 0.03, -0.28]);
  for (const x of [-0.86, -0.78])
    glow.box([0.035, 0.035, 0.012], power(lit, '#5ee8ff', '#11151d'), [x, TOP + 0.35, -0.196]);
  monitor(parts, 0.86, -0.4);

  if (!lit) return null;
  return (time) => {
    shoulder.rotation.z = 0.5 + Math.sin(time * 0.5) * 0.16;
    shoulder.rotation.y = Math.sin(time * 0.23) * 0.5;
    elbow.rotation.z = -1.5 + Math.sin(time * 0.7 + 1) * 0.3;
  };
}

const BENCHES = {
  'electronics-bench': { x: BENCH_X.electronics, accent: '#5ee8ff', build: electronics },
  'drone-bench': { x: BENCH_X.drone, accent: '#ffb35c', build: drone },
  'printing-bench': { x: BENCH_X.printing, accent: '#4fe0c0', build: printing },
  'robotics-bench': { x: BENCH_X.robotics, accent: '#ff8a5c', build: robotics },
} as const;

export const BENCH_IDS = Object.keys(BENCHES) as BenchId[];

/** Un nodo per postazione, con il nome uguale al suo id; `screen` raccoglie gli schermi accesi. */
export function buildBench(
  id: BenchId,
  lit: boolean,
  materials: Materials,
  screen: Batch,
  halo: Batch,
): { node: Object3D; animate: ((time: number) => void) | null } {
  const { x, accent, build } = BENCHES[id];
  const node = new Group();
  node.name = id;
  node.position.set(x, 0, BENCH_Z);
  // Schermi e aloni finiscono in mesh comuni, quindi usano coordinate della stanza.
  const localScreen = new Batch(true);
  const localHalo = new Batch(true);
  const parts: Parts = { solid: new Batch(), glow: new Batch(), screen: localScreen, halo: localHalo, lit };
  table(parts, accent);
  pendant(parts, '#10303a');
  const animate = build(parts, node, materials) ?? null;
  node.add(parts.solid.mesh(materials.matte, 'cast'), parts.glow.mesh(materials.glow));
  for (const [local, common] of [
    [localScreen, screen],
    [localHalo, halo],
  ] as const) {
    if (local.empty) continue;
    const mesh = local.mesh(materials.glow);
    mesh.geometry.translate(x, 0, BENCH_Z);
    common.merge(mesh.geometry);
  }
  return { node, animate };
}
