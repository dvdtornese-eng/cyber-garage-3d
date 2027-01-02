// Il parco attorno alla piazza: recinzione sul bordo con le lanterne, portali in fondo ai vialetti, luci
// basse, faretti ai piedi degli alberi, pedane nel prato e il marciapiede attorno al garage.
// Dentro i confini tutto è piatto o sottile: gli ostacoli restano quelli della pianta.

import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  type BufferGeometry,
  type Group,
} from 'three';
import { layout } from '../../content/areas/campus';
import { withSurfaces } from '../../rendering/surfaces';
import { Batch, C, canvasTexture, merge } from './kit';
import { onPhone } from './phone';

type Point = readonly [x: number, z: number];

/** Appena fuori dai confini di gioco (30 m). */
const EDGE = 30.35;
const STEEL = '#3b4652';
const CORTEN = '#8a4f32';
const LAMP = '#ffd9a0';
const PAVE = C.pave;

/** Dove i vialetti escono dal campo: un portale per ognuno, col lato del confine. */
const GATES = [
  { side: 'east', at: -12.9 },
  { side: 'east', at: 8.9 },
  { side: 'west', at: -5.7 },
  { side: 'west', at: 13.7 },
  { side: 'south', at: -23 },
  { side: 'south', at: 24.6 },
] as const;
type Side = (typeof GATES)[number]['side'] | 'north';

/** Pedane nel prato: centro, verso del plaid e suo colore. */
const DECKS = [
  [24.2, 10.8, 2.2, '#8c3b32'],
  [-25.7, -10, 0.9, '#35566b'],
  [-26.9, 26.8, -0.6, '#4d6b35'],
  [25.9, -26.2, -0.9, '#7a5230'],
] as const;
const DECK_R = 2.3;

/** Metà del varco di un portale. */
const GAP = 1.35;

interface Kit {
  solid: Batch;
  glow: Batch;
  pools: BufferGeometry[];
}

/** Il punto a distanza `along` su un lato del confine, `out` metri verso l'esterno. */
function edge(side: Side, along: number, out = 0): [number, number] {
  const far = EDGE + out;
  if (side === 'east') return [far, along];
  if (side === 'west') return [-far, along];
  return [along, side === 'south' ? far : -far];
}

/** Macchia di luce a terra: un quadrato con la sfumatura, `power` è quanto è forte. */
function pool(kit: Kit, x: number, z: number, radius: number, power = 1, y = 0.035): void {
  const geometry = new PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2).translate(x, y, z);
  const colors = new Float32Array(12).fill(power);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  kit.pools.push(geometry);
}

function poolTexture(): CanvasTexture {
  return canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 64, 64);
    const light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, 'rgba(255,170,90,0.5)');
    light.addColorStop(0.45, 'rgba(255,160,80,0.18)');
    light.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** Lanterna su palo: cappello, diffusore e luce a terra. */
function lantern(kit: Kit, x: number, z: number): void {
  kit.solid.box(0.11, 1.95, 0.11, STEEL, x, 0.97, z);
  kit.solid.box(0.34, 0.07, 0.34, STEEL, x, 2.27, z);
  kit.glow.box(0.2, 0.26, 0.2, LAMP, x, 2.1, z);
  kit.solid.box(0.24, 0.05, 0.24, STEEL, x, 1.95, z);
  pool(kit, x * 0.975, z * 0.975, 2.3);
}

/** Muretto di pietra con paletti, correnti di legno e una lanterna ogni quattro campate. */
function fence(kit: Kit): void {
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const gates = GATES.filter((g) => g.side === side)
      .map((g) => g.at)
      .sort((a, b) => a - b);
    const ends = [-EDGE, ...gates.flatMap((at) => [at - GAP - 0.2, at + GAP + 0.2]), EDGE];
    for (let i = 0; i < ends.length; i += 2) {
      const [from, to] = [ends[i]!, ends[i + 1]!];
      const long = to - from;
      const mid = edge(side, (from + to) / 2);
      const turn = side === 'east' || side === 'west' ? Math.PI / 2 : 0;
      const run = (h: number, d: number, color: string, y: number) =>
        kit.solid.box(long, h, d, color, mid[0], y, mid[1], turn);
      run(0.36, 0.4, '#a79d8d', 0.18);
      run(0.05, 0.48, C.stone, 0.385);
      run(0.1, 0.07, C.woodDark, 1.16);
      run(0.035, 0.035, STEEL, 0.72);
      run(0.035, 0.035, STEEL, 0.95);
      const bays = Math.max(1, Math.round(long / 2.3));
      for (let n = 0; n <= bays; n++) {
        const [x, z] = edge(side, from + (long * n) / bays);
        if (n % 4 === 2) lantern(kit, x, z);
        else kit.solid.box(0.08, 0.8, 0.08, STEEL, x, 0.8, z);
      }
    }
  }
}

/** Portale in corten con le strisce di luce e il vialetto che continua oltre. */
function gate(kit: Kit, side: Side, at: number): void {
  const turn = side === 'east' || side === 'west' ? Math.PI / 2 : 0;
  for (const s of [-1, 1]) {
    const [x, z] = edge(side, at + s * (GAP + 0.2));
    kit.solid.box(0.42, 3, 0.42, CORTEN, x, 1.5, z);
    kit.solid.box(0.52, 0.16, 0.52, '#8d8578', x, 0.08, z);
    const [gx, gz] = edge(side, at + s * (GAP + 0.2), -0.22);
    kit.glow.box(0.07, 2, 0.03, LAMP, gx, 1.55, gz, turn);
    pool(kit, ...edge(side, at + s * GAP, -0.7), 1.7);
  }
  const [x, z] = edge(side, at);
  kit.solid.box(GAP * 2 + 1, 0.22, 0.5, '#2b3038', x, 3.1, z, turn);
  const [lx, lz] = edge(side, at, -0.26);
  kit.glow.box(GAP * 2 - 0.3, 0.05, 0.03, '#2792b5', lx, 3.04, lz, turn);
  // Il vialetto prosegue perpendicolare al confine.
  const [px, pz] = edge(side, at, 2.9);
  const across = turn ? 0 : Math.PI / 2;
  kit.solid.box(6.2, 0.02, 1.6, PAVE, px, 0, pz, across);
}

/** Lastra stesa lungo una direzione: un tratto di vialetto o una pietra da passo. */
function flag(kit: Kit, x: number, z: number, w: number, d: number, turn: number, color: string): void {
  kit.solid.box(w, 0.02, d, color, x, 0.004, z, turn);
}

/** Pietre da passo lungo una spezzata. */
function stones(kit: Kit, points: readonly Point[]): void {
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az] = points[i]!;
    const [bx, bz] = points[i + 1]!;
    const long = Math.hypot(bx - ax, bz - az);
    const turn = Math.atan2(bx - ax, bz - az);
    const count = Math.round(long / 0.72);
    for (let n = 0; n < count; n++) {
      const t = (n + 0.5) / count;
      const wobble = n % 2 ? 0.06 : -0.06;
      flag(kit, ax + (bx - ax) * t + wobble, az + (bz - az) * t, 0.66, 0.46, turn + wobble, '#a9a193');
    }
  }
}

/** I due vialetti che finivano in mezzo al prato arrivano fino al loro portale. */
function pathEnds(kit: Kit): void {
  for (const [cx, cz, from, to] of [
    [14, 27, -0.098 * Math.PI, 0.025 * Math.PI],
    [-12, 31, 0.945 * Math.PI, 0.982 * Math.PI],
  ] as const) {
    const steps = Math.ceil(((to - from) * 11) / 0.8);
    for (let i = 0; i < steps; i++) {
      const a = from + ((to - from) * (i + 0.5)) / steps;
      const long = ((to - from) * 11) / steps;
      flag(kit, cx + Math.cos(a) * 11, cz - Math.sin(a) * 11, 1.56, long + 0.02, a, PAVE);
    }
  }
}

/** Luci basse ai lati dei vialetti: stessi archi del terreno. */
function pathLights(kit: Kit): void {
  for (const [cx, cz, r, from, length] of [
    [32, -2, 11, Math.PI * 0.55, Math.PI * 0.9],
    [14, 27, 11, Math.PI * -0.05, Math.PI * 0.6],
    [-33, 4, 10, -Math.PI * 0.42, Math.PI * 0.84],
    [-12, 31, 11, Math.PI * 0.4, Math.PI * 0.55],
  ] as const) {
    const count = Math.max(2, Math.round((r * length) / 4.2));
    for (let i = 0; i < count; i++) {
      const a = from + (length * (i + 0.5)) / count;
      const out = r + (i % 2 ? 1.15 : -1.15);
      const x = cx + Math.cos(a) * out;
      const z = cz - Math.sin(a) * out;
      if (Math.abs(x) > 29.5 || Math.abs(z) > 29.5) continue;
      if (layout.trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.3)) continue;
      kit.solid.box(0.07, 0.42, 0.07, STEEL, x, 0.21, z);
      kit.solid.box(0.2, 0.045, 0.2, STEEL, x, 0.5, z);
      kit.glow.box(0.11, 0.07, 0.11, LAMP, x, 0.445, z);
      pool(kit, x, z, 1.15);
    }
  }
}

/** Un faretto a terra ai piedi di ogni albero, rivolto alla chioma. */
function uplights(kit: Kit): void {
  for (const [tx, tz, s] of layout.trees) {
    const toCentre = Math.atan2(-tx, -tz);
    const x = tx + Math.sin(toCentre) * 0.95 * s;
    const z = tz + Math.cos(toCentre) * 0.95 * s;
    if (DECKS.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < DECK_R + 0.2)) continue;
    kit.solid.box(0.2, 0.08, 0.2, STEEL, x, 0.04, z, toCentre);
    kit.glow.box(0.12, 0.015, 0.12, LAMP, x, 0.088, z, toCentre);
    pool(kit, (x + tx) / 2, (z + tz) / 2, 1.5 * s, 0.9);
  }
}

/** Pedana tonda di legno con la lanterna, il plaid, i cuscini e un portatile lasciato acceso. */
function deck(kit: Kit, x: number, z: number, turn: number, plaid: string): void {
  const R = DECK_R;
  kit.solid.cylinder(R, R + 0.05, 0.07, C.wood, x, 0.015, z, onPhone(28, 20));
  const ring = (inner: number, outer: number, color: string, batch: Batch, y: number) =>
    batch.add(new RingGeometry(inner, outer, onPhone(32, 22)).rotateX(-Math.PI / 2), color, x, y, z);
  ring(R - 0.09, R + 0.02, STEEL, kit.solid, 0.053);
  ring(R - 0.2, R - 0.16, '#2792b5', kit.glow, 0.054);
  const place = (u: number, v: number): [number, number] => [
    x + Math.cos(turn) * u + Math.sin(turn) * v,
    z - Math.sin(turn) * u + Math.cos(turn) * v,
  ];
  const item = (
    batch: Batch,
    w: number,
    h: number,
    d: number,
    color: string,
    u: number,
    v: number,
    y: number,
  ) => {
    const [px, pz] = place(u, v);
    batch.box(w, h, d, color, px, y, pz, turn);
  };
  item(kit.solid, 1.7, 0.012, 1.25, plaid, -0.25, 0.1, 0.057);
  for (const v of [-0.3, 0.5]) item(kit.solid, 1.7, 0.004, 0.07, '#d8cbb2', -0.25, v, 0.064);
  item(kit.solid, 0.46, 0.11, 0.42, '#3f7fb5', -0.85, -0.2, 0.115);
  item(kit.solid, 0.42, 0.1, 0.42, '#c8842c', -0.8, 0.45, 0.11);
  item(kit.solid, 0.36, 0.022, 0.25, '#2b3038', 0.15, 0.15, 0.075);
  item(kit.solid, 0.36, 0.23, 0.014, '#2b3038', 0.15, 0.02, 0.195);
  item(kit.glow, 0.31, 0.18, 0.004, '#2792b5', 0.15, 0.031, 0.195);
  item(kit.solid, 0.22, 0.04, 0.22, STEEL, 0.95, -0.35, 0.07);
  item(kit.glow, 0.15, 0.2, 0.15, LAMP, 0.95, -0.35, 0.19);
  item(kit.solid, 0.22, 0.04, 0.22, STEEL, 0.95, -0.35, 0.31);
  const [lx, lz] = place(0.95, -0.35);
  pool(kit, lx, lz, 2.4, 0.9, 0.075);
}

/** `lookout`: visto dalle finestre, dove ai lati del Garage la pavimentazione della piazza arriva fino al muro. */
export function buildPark(world: Group, glow: Batch, lookout = false): void {
  const kit: Kit = { solid: new Batch(), glow, pools: [] };

  // Marciapiede di servizio lungo i fianchi e il retro del garage.
  const { garage } = layout;
  const half = garage.width / 2;
  for (const s of lookout ? [] : [-1, 1])
    kit.solid.box(1.5, 0.02, 10.2, '#9c9282', s * (half + 0.75), -0.004, garage.back + 4.9);
  kit.solid.box(garage.width + 3, 0.02, 1.4, '#9c9282', 0, -0.006, garage.back - 0.65);

  fence(kit);
  for (const { side, at } of GATES) gate(kit, side, at);
  pathEnds(kit);
  pathLights(kit);
  uplights(kit);

  // Le pedane stanno nelle radure del prato; ci si arriva per pietre da passo.
  for (const [x, z, turn, plaid] of DECKS) deck(kit, x, z, turn, plaid);
  stones(kit, [
    [18.4, 3.6],
    [20.6, 7.2],
    [22.4, 9.3],
  ]);
  stones(kit, [
    [-19.6, -10.6],
    [-23.3, -10.2],
  ]);
  stones(kit, [
    // Parte dal cordolo del vialetto.
    [-23.4, 27.44],
    [-24.7, 27.18],
  ]);
  // Dal garage al prato di dietro, da una parte e dall'altra.
  stones(kit, [
    [14.6, -23],
    [18.5, -27],
    [23.5, -26.5],
  ]);
  stones(kit, [
    [-14.6, -23],
    [-18.5, -27],
    [-25, -28],
  ]);

  // La zona sotto la pergola ha il suo chiarore caldo.
  const [px, pz] = layout.lounge.center;
  pool(kit, px, pz, 5.5, 0.55, 0.045);

  const solid = kit.solid.mesh(
    withSurfaces(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
    'receive',
  );
  const light = new Mesh(
    merge(kit.pools),
    new MeshBasicMaterial({
      map: poolTexture(),
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      // La nebbia si sommerebbe anche dove la mappa è nera: riquadri chiari.
      fog: false,
      depthWrite: false,
    }),
  );
  world.add(solid, light);
}
