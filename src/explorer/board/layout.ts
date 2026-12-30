// La tabella unica della scheda: sigla, contenitore, posizione, piste. Da qui nascono insieme i
// componenti in 3D, le piazzole, la serigrafia e il rame: non possono contraddirsi.
// Unità di disegno: 1 = 10 mm veri (in scena la scheda è mostrata quattro volte più grande).
// Scheda generica inventata: non riproduce alcun prodotto reale.

/** Da unità di disegno a metri. */
export const S = 0.04;
/** Spessore del circuito stampato: la faccia superiore sta a questa altezza. */
export const TOP = 0.17;

export const BOARD = { halfWidth: 3.5, halfDepth: 3, corner: 0.3, cut: 0.35 } as const;

export type Point = readonly [x: number, z: number];

/** Fori di fissaggio M3: foro e corona metallizzata. */
export const HOLES: readonly Point[] = [
  [-3.1, -2.6],
  [3.1, -2.6],
  [-3.05, 2.55],
  [3.1, 2.6],
];
export const HOLE_RADIUS = 0.16;
export const HOLE_PAD = 0.28;

export interface Pad {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Raggio del foro, per le parti saldate attraverso la scheda. */
  hole?: number;
  round?: boolean;
}

export interface Package {
  /** Ingombro del corpo: larghezza, altezza, profondità. */
  body: readonly [w: number, h: number, d: number];
  pads: readonly Pad[];
}

const pair = (spread: number, w: number, d: number): Pad[] => [
  { x: -spread, z: 0, w, d },
  { x: spread, z: 0, w, d },
];

const rows = (count: number, pitch: number, z: number, w: number, d: number): Pad[] =>
  Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * pitch, z, w, d }));

/** Sfere sotto il processore: due file sul bordo e un quadrato al centro, passo 1 mm. */
const BALLS: Pad[] = [];
for (let i = 0; i < 16; i++) {
  for (let j = 0; j < 16; j++) {
    const edge = Math.min(i, j, 15 - i, 15 - j);
    const middle = i >= 6 && i <= 9 && j >= 6 && j <= 9;
    if (edge < 2 || middle)
      BALLS.push({ x: (i - 7.5) * 0.1, z: (j - 7.5) * 0.1, w: 0.055, d: 0.055, round: true });
  }
}

/** Passo dei piedini a fila, 2,54 mm. */
export const PITCH = 0.254;

const throughHole = (x: number, z: number, square = false): Pad => ({
  x,
  z,
  w: 0.17,
  d: 0.17,
  hole: 0.05,
  round: !square,
});

export const PACKAGES = {
  r0402: { body: [0.1, 0.035, 0.05], pads: pair(0.055, 0.055, 0.062) },
  c0402: { body: [0.1, 0.05, 0.05], pads: pair(0.055, 0.055, 0.062) },
  r0603: { body: [0.16, 0.048, 0.08], pads: pair(0.085, 0.075, 0.1) },
  c0603: { body: [0.16, 0.082, 0.08], pads: pair(0.085, 0.075, 0.1) },
  r0805: { body: [0.2, 0.055, 0.125], pads: pair(0.105, 0.095, 0.145) },
  c0805: { body: [0.2, 0.11, 0.125], pads: pair(0.105, 0.095, 0.145) },
  c1206: { body: [0.32, 0.16, 0.16], pads: pair(0.165, 0.12, 0.19) },
  tantalum: { body: [0.35, 0.19, 0.28], pads: pair(0.17, 0.13, 0.2) },
  sod: { body: [0.27, 0.11, 0.16], pads: pair(0.18, 0.11, 0.13) },
  sot23: {
    body: [0.29, 0.1, 0.13],
    pads: [
      { x: -0.095, z: 0.11, w: 0.07, d: 0.09 },
      { x: 0.095, z: 0.11, w: 0.07, d: 0.09 },
      { x: 0, z: -0.11, w: 0.07, d: 0.09 },
    ],
  },
  soic8: {
    body: [0.49, 0.14, 0.39],
    pads: [...rows(4, 0.127, 0.27, 0.065, 0.14), ...rows(4, 0.127, -0.27, 0.065, 0.14)],
  },
  inductor: { body: [0.5, 0.3, 0.5], pads: pair(0.22, 0.15, 0.42) },
  testpoint: { body: [0.1, 0, 0.1], pads: [{ x: 0, z: 0, w: 0.1, d: 0.1, round: true }] },
  fiducial: { body: [0.1, 0, 0.1], pads: [{ x: 0, z: 0, w: 0.07, d: 0.07, round: true }] },
  header2x3: {
    body: [0.76, 0, 0.5],
    pads: [-1, 0, 1].flatMap((i) => [
      throughHole(i * PITCH, -PITCH / 2),
      throughHole(i * PITCH, PITCH / 2, i === -1),
    ]),
  },
  bga: { body: [1.7, 0.09, 1.7], pads: BALLS },
  // Memoria: prima la fila dietro (0-11), poi quella davanti (12-23).
  tsop: {
    body: [1.1, 0.11, 0.5],
    pads: [...rows(12, 0.08, -0.34, 0.045, 0.13), ...rows(12, 0.08, 0.34, 0.045, 0.13)],
  },
  // Connettore a 2 × 17 piedini: indice colonna × 2 + fila (0 dietro, 1 davanti).
  header: {
    body: [17 * PITCH, 0.25, 2 * PITCH],
    pads: Array.from({ length: 17 }, (_, i) => [
      throughHole((i - 8) * PITCH, -PITCH / 2),
      throughHole((i - 8) * PITCH, PITCH / 2, i === 0),
    ]).flat(),
  },
  jack: {
    body: [0.9, 0.78, 1.4],
    pads: [
      { x: 0, z: 0.62, w: 0.34, d: 0.2, hole: 0.05 },
      { x: 0, z: 0.02, w: 0.34, d: 0.2, hole: 0.05 },
      { x: 0.47, z: 0.3, w: 0.2, d: 0.34, hole: 0.05 },
    ],
  },
  // Regolatore: 3 piedini davanti (0-2) e l'aletta dietro (3).
  sot223: {
    body: [0.65, 0.17, 0.35],
    pads: [...rows(3, 0.23, 0.32, 0.11, 0.2), { x: 0, z: -0.31, w: 0.36, d: 0.2 }],
  },
  elcap: { body: [0.66, 0.74, 0.66], pads: pair(0.36, 0.18, 0.13) },
  port: {
    body: [1.15, 0.72, 1.2],
    pads: [
      ...[-0.18, -0.06, 0.06, 0.18].map((z) => ({ x: 0.69, z, w: 0.17, d: 0.065 })),
      { x: -0.02, z: -0.65, w: 0.3, d: 0.2, hole: 0.06 },
      { x: -0.02, z: 0.65, w: 0.3, d: 0.2, hole: 0.06 },
    ],
  },
  crystal: { body: [1.1, 0.36, 0.48], pads: pair(0.6, 0.2, 0.17) },
  led: { body: [0.36, 0.11, 0.3], pads: pair(0.2, 0.11, 0.22) },
  switch: {
    body: [0.8, 0.24, 0.8],
    pads: [-0.46, 0.46].flatMap((x) => [-0.25, 0.25].map((z) => ({ x, z, w: 0.16, d: 0.11 }))),
  },
} as const satisfies Record<string, Package>;

export type PackageName = keyof typeof PACKAGES;

export type PartId =
  | 'base'
  | 'processor'
  | 'memory'
  | 'pins'
  | 'power'
  | 'regulator'
  | 'data-port'
  | 'clock'
  | 'status-light'
  | 'button';

/** Le parti con un nome: dove stanno montate e di quanto si spostano nella vista esplosa. */
export const PARTS: Record<PartId, { at: Point; explode: readonly [number, number, number] }> = {
  base: { at: [0, 0], explode: [0, 0, 0] },
  processor: { at: [0, 0], explode: [0, 2.1, 0] },
  memory: { at: [1.9, -0.15], explode: [0.9, 1.4, 0] },
  pins: { at: [0.1, 2.45], explode: [0, 1, 0.9] },
  power: { at: [-2.2, -2.3], explode: [-0.8, 1.3, -0.8] },
  regulator: { at: [-1.45, -1.45], explode: [-0.3, 2.5, -0.5] },
  'data-port': { at: [-3.05, 0.5], explode: [-1.2, 1.5, 0.2] },
  clock: { at: [0.45, -1.75], explode: [0.1, 2.9, -1] },
  'status-light': { at: [2.75, -2.3], explode: [0.8, 2.1, -0.6] },
  button: { at: [2.6, 1.4], explode: [0.9, 1.5, 0.6] },
};

export interface Component {
  ref: string;
  pack: PackageName;
  at: Point;
  /** Quarti di giro. */
  turn: 0 | 1 | 2 | 3;
  part: PartId;
  /** Lato su cui sta la sigla stampata; assente = nessuna sigla. */
  label?: 'n' | 's' | 'e' | 'w';
  /** Scritta stampata sul corpo del componente. */
  mark?: string;
}

function put(
  ref: string,
  pack: PackageName,
  x: number,
  z: number,
  options: Partial<Pick<Component, 'turn' | 'part' | 'label' | 'mark'>> = {},
): Component {
  return { ref, pack, at: [x, z], turn: 0, part: 'base', ...options };
}

export const COMPONENTS: readonly Component[] = [
  put('U1', 'bga', 0, 0, { part: 'processor', label: 'w' }),
  put('U2', 'tsop', 1.9, -0.55, { part: 'memory', label: 'w' }),
  put('U3', 'tsop', 1.9, 0.25, { part: 'memory', label: 'w' }),
  put('J2', 'header', 0.1, 2.45, { part: 'pins', label: 'w' }),
  put('J3', 'jack', -2.2, -2.3, { part: 'power', label: 'e' }),
  put('U5', 'sot223', -1.45, -1.45, { part: 'regulator', label: 'w' }),
  put('C1', 'elcap', -0.7, -1.95, { part: 'regulator', label: 'n' }),
  put('C2', 'elcap', -0.7, -1.22, { part: 'regulator' }),
  put('J1', 'port', -3.05, 0.5, { part: 'data-port', label: 's' }),
  put('Y1', 'crystal', 0.45, -1.75, { part: 'clock', label: 'n' }),
  put('D1', 'led', 2.75, -2.3, { part: 'status-light', label: 'n' }),
  put('SW1', 'switch', 2.6, 1.4, { part: 'button' }),

  // Condensatori di disaccoppiamento attorno al processore.
  put('C3', 'c0603', -1.08, -0.68, { turn: 1, label: 's' }),
  put('C4', 'c0603', -1.1, 0.72, { turn: 1, label: 'w' }),
  put('C5', 'c0402', -0.82, 1.08, { label: 's' }),
  put('C6', 'c0402', 0.86, 1.08, { label: 's' }),
  put('C7', 'c0603', -1.08, 0.98, { label: 's' }),
  // Resistenze in serie verso il connettore.
  ...Array.from({ length: 8 }, (_, i) =>
    put(`R${i + 1}`, 'r0603', -0.7 + i * 0.2, 1.62, {
      turn: 1 as const,
      mark: '220',
      ...(i % 2 ? {} : { label: 's' as const }),
    }),
  ),
  // Ingresso dati.
  put('R9', 'r0402', -2.18, 0.43, { label: 'n' }),
  put('R10', 'r0402', -2.18, 0.58, { label: 's' }),
  put('F1', 'r0805', -2.2, 0.1, { label: 'n' }),
  put('U4', 'soic8', -1.65, 0.5, { turn: 1, label: 's', mark: 'SX-21\n2450' }),
  put('C8', 'c0603', -1.65, 0.02, { label: 'n' }),
  // Alimentazione.
  put('D2', 'sod', -2.4, -1.35, { turn: 1, label: 'w' }),
  put('C9', 'tantalum', -2.05, -0.98, { label: 'w', mark: '107\n16V' }),
  put('L1', 'inductor', -1.72, -0.46, { label: 'w', mark: '4R7' }),
  put('C10', 'c0805', -2.4, -0.5, { turn: 1, label: 'w' }),
  put('C11', 'c1206', -1.38, -0.86),
  // Attorno al quarzo.
  put('C12', 'c0402', -0.14, -1.33, { turn: 1, label: 'w' }),
  put('C13', 'c0402', 1.05, -1.33, { turn: 1, label: 'e' }),
  put('R11', 'r0603', 0.45, -1.32, { mark: '105', label: 'w' }),
  // Spia e pulsante.
  put('R12', 'r0603', 2.35, -2.1, { mark: '471', label: 'w' }),
  put('Q1', 'sot23', 2.25, -1.62, { label: 'e' }),
  put('R13', 'r0603', 2.6, -1.95, { turn: 1, mark: '103', label: 'e' }),
  put('R14', 'r0603', 1.98, 1.25, { turn: 1, mark: '103', label: 'w' }),
  put('C14', 'c0603', 1.98, 1.62, { turn: 1, label: 's' }),
  // Attorno alla memoria.
  put('C15', 'c0603', 2.76, -0.55, { turn: 1, label: 'n' }),
  put('C16', 'c0603', 2.76, 0.25, { turn: 1, label: 's' }),
  ...[-0.3, -0.12, 0.06].map((z, i) =>
    put(`R${15 + i}`, 'r0402', 2.98, z, { label: 'e' as const, mark: '330' }),
  ),
  put('J4', 'header2x3', 1.55, -2.2, { label: 'n' }),
  put('TP1', 'testpoint', -1.08, 1.36, { label: 's' }),
  put('TP2', 'testpoint', -0.86, 1.36, { label: 's' }),
  put('TP3', 'testpoint', 1.3, 1.62, { label: 's' }),
  put('TP4', 'testpoint', 1.58, 1.62, { label: 's' }),
  put('Q2', 'sot23', -1.3, 1.55, { label: 'w' }),
  put('R19', 'r0603', -1.3, 1.83, { mark: '472' }),
  put('R20', 'r0603', -1.0, 1.83, { mark: '472' }),
  put('D3', 'sod', 2.75, 0.75, { label: 'e' }),
  put('R21', 'r0805', 2.55, 2.22, { mark: '102', label: 'w' }),
  put('C17', 'c0805', 2.92, 2.14, { turn: 1 }),
  put('FID1', 'fiducial', -3.25, 2.08),
  put('FID2', 'fiducial', 3.15, -1.25),
  put('FID3', 'fiducial', 2.55, -2.8),
];

export const component = (ref: string): Component => {
  const found = COMPONENTS.find((item) => item.ref === ref);
  if (!found) throw new Error(`Componente «${ref}» sconosciuto`);
  return found;
};

export function rotate(x: number, z: number, turn: number): [number, number] {
  return (
    [
      [x, z],
      [-z, x],
      [-x, -z],
      [z, -x],
    ] as const
  )[turn]!.slice() as [number, number];
}

/** Piazzole di un componente, in coordinate della scheda. */
export function padsOf(item: Component): Pad[] {
  return PACKAGES[item.pack].pads.map((pad: Pad) => {
    const [x, z] = rotate(pad.x, pad.z, item.turn);
    const side = item.turn % 2 ? { w: pad.d, d: pad.w } : { w: pad.w, d: pad.d };
    return { ...pad, ...side, x: item.at[0] + x, z: item.at[1] + z };
  });
}

/** Ingombro a terra di un componente già ruotato, piazzole comprese: larghezza e profondità. */
export function courtyard(item: Component): [number, number] {
  const [w, , d] = PACKAGES[item.pack].body;
  let [halfW, halfD] = item.turn % 2 ? [d / 2, w / 2] : [w / 2, d / 2];
  for (const pad of padsOf(item)) {
    halfW = Math.max(halfW, Math.abs(pad.x - item.at[0]) + pad.w / 2);
    halfD = Math.max(halfD, Math.abs(pad.z - item.at[1]) + pad.d / 2);
  }
  return [halfW * 2, halfD * 2];
}

/** Uscite del processore verso il resto della scheda: fori passanti sui quattro lati. */
export const FANOUT = 10;
export function fanout(side: 'n' | 's' | 'e' | 'w', i: number): Point {
  const along = (i - (FANOUT - 1) / 2) * 0.133;
  const out = 0.99;
  return side === 'n'
    ? [along, -out]
    : side === 's'
      ? [along, out]
      : side === 'e'
        ? [out, along]
        : [-out, along];
}

export interface Trace {
  points: Point[];
  width: number;
}

/** 'R1:0' è la piazzola 0 di R1; 'U1:n3' è la terza uscita sul lato dietro del processore. */
function resolve(at: string | Point): Point {
  if (typeof at !== 'string') return at;
  const [ref, index] = at.split(':') as [string, string];
  if (ref === 'U1') return fanout(index[0] as 'n', Number(index.slice(1)));
  const pad = padsOf(component(ref))[Number(index)];
  if (!pad) throw new Error(`Piazzola «${at}» sconosciuta`);
  return [pad.x, pad.z];
}

/** Il rame gira solo a 45°: prima il tratto dritto, poi la diagonale. */
function bend(from: Point, to: Point): Point[] {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const short = Math.min(Math.abs(dx), Math.abs(dz));
  if (short < 0.001 || Math.abs(Math.abs(dx) - Math.abs(dz)) < 0.001) return [to];
  const corner: Point =
    Math.abs(dx) > Math.abs(dz)
      ? [to[0] - Math.sign(dx) * short, from[1]]
      : [from[0], to[1] - Math.sign(dz) * short];
  return [corner, to];
}

function trace(path: (string | Point)[], width = 0.028): Trace {
  const stops = path.map(resolve);
  const points: Point[] = [stops[0]!];
  for (let i = 1; i < stops.length; i++) points.push(...bend(stops[i - 1]!, stops[i]!));
  return { points, width };
}

const pad = (ref: string, index: number): Point => resolve(`${ref}:${index}`);
const beside = (ref: string, index: number, dx: number, dz: number): Point => {
  const [x, z] = pad(ref, index);
  return [x + dx, z + dz];
};

export const TRACES: readonly Trace[] = [
  // Processore → resistenze → connettore.
  ...Array.from({ length: 8 }, (_, i) => [
    trace([`U1:s${i + 1}`, beside(`R${i + 1}`, 0, 0, -0.18), `R${i + 1}:0`]),
    trace([`R${i + 1}:1`, beside('J2', (4 + i) * 2, 0, -0.18), `J2:${(4 + i) * 2}`]),
  ]).flat(),
  // Bus della memoria.
  ...Array.from({ length: 4 }, (_, k) => {
    const rise = 1.08 + k * 0.07;
    const north = -1.15 + k * 0.05;
    const south = 0.85 - k * 0.05;
    return [
      trace(
        [
          `U1:e${k}`,
          [rise, fanout('e', k)[1] - 0.04],
          [rise, north],
          [pad('U2', 3 - k)[0], north],
          `U2:${3 - k}`,
        ],
        0.024,
      ),
      trace(
        [
          `U1:e${9 - k}`,
          [rise, fanout('e', 9 - k)[1] + 0.04],
          [rise, south],
          [pad('U3', 15 - k)[0], south],
          `U3:${15 - k}`,
        ],
        0.024,
      ),
    ];
  }).flat(),
  trace(['U1:e4', [1.28, fanout('e', 4)[1]], beside('U2', 12, 0, 0.02), 'U2:12'], 0.022),
  trace(['U1:e5', [1.28, fanout('e', 5)[1]], beside('U3', 0, 0, -0.02), 'U3:0'], 0.022),
  trace(['U2:11', beside('U2', 11, 0.16, -0.1), [2.5, -0.55], 'C15:0']),
  trace(['U3:23', beside('U3', 23, 0.16, 0.12), [2.55, 0.5], 'C16:1']),
  trace(['C16:0', 'R17:0'], 0.022),
  trace(['C15:1', 'R15:0'], 0.022),
  // Ingresso dati → integrato di interfaccia → processore.
  trace(['J1:1', 'R9:0']),
  trace(['J1:2', 'R10:0']),
  trace(['J1:0', [-2.34, 0.24], 'F1:0'], 0.05),
  trace(['R9:1', beside('U4', 1, -0.12, 0), 'U4:1']),
  trace(['R10:1', beside('U4', 2, -0.12, 0), 'U4:2']),
  trace(['F1:1', [-1.9, 0.1], 'C8:0'], 0.05),
  trace(['C8:1', beside('U4', 4, 0.1, -0.1), 'U4:4'], 0.04),
  trace(['U4:4', [-1.15, 0.26], 'U1:w6']),
  trace(['U4:5', [-1.18, 0.437], 'U1:w7']),
  trace(['U4:6', [-1.2, 0.564], 'U1:w8']),
  trace(['U4:7', [-1.22, 0.69], 'U1:w9']),
  // Alimentazione: piste larghe.
  trace(['J3:0', [-2.4, -1.66], 'D2:0'], 0.11),
  trace(['D2:1', 'C9:0'], 0.11),
  trace(['C9:1', [-1.68, -1.05], 'U5:0'], 0.09),
  trace(['U5:3', [-1.2, -1.95], 'C1:0'], 0.11),
  trace(['U5:1', [-1.3, -1.22], 'C2:0'], 0.09),
  trace(['U5:1', [-1.45, -0.95], 'L1:1'], 0.09),
  trace(['C11:1', [-1.05, -0.6], 'U1:w1'], 0.07),
  trace(['L1:1', [-1.3, -0.4], 'U1:w2'], 0.07),
  trace(['L1:0', 'C10:1'], 0.09),
  trace(['C3:1', 'U1:w0'], 0.05),
  // Quarzo.
  trace(['Y1:0', [-0.14, -1.55], 'C12:0']),
  trace(['C12:1', [-0.2, -1.14], 'U1:n3']),
  trace(['Y1:1', [1.05, -1.55], 'C13:0']),
  trace(['C13:1', [0.85, -1.16], [0.3, -1.16], 'U1:n6']),
  trace(['R11:0', 'U1:n4']),
  trace(['R11:1', 'U1:n5']),
  // Spia.
  trace(['U1:n9', [0.75, -1.5], [1.2, -1.62], [1.75, -1.62], 'R12:0']),
  trace(['R12:1', 'D1:0']),
  trace(['Q1:2', [2.25, -1.9], 'R12:1']),
  trace(['D1:1', [3.02, -2.05], 'R13:0']),
  trace(['R13:1', 'Q1:1']),
  // Pulsante.
  trace(['U1:s9', [1.2, 1.2], [1.7, 1.2], 'R14:0']),
  trace(['R14:1', 'SW1:0']),
  trace(['C14:1', 'SW1:1']),
  trace(['SW1:2', [3.2, 1.0], 'D3:1']),
  trace(['SW1:3', [3.07, 1.95], 'C17:0']),
  trace(['C17:1', 'R21:1']),
  trace(['R21:0', [2.2, 2.1], 'J2:31']),
  // Servizio.
  trace(['U1:s0', [-0.95, 1.2], 'TP2:0']),
  trace(['U1:w5', [-1.3, 0.2], [-1.32, 1.2], 'TP1:0']),
  trace(['TP1:0', 'Q2:2']),
  trace(['Q2:0', 'R19:1']),
  trace(['Q2:1', 'R20:0']),
  trace(['R19:0', [-1.55, 2.0], 'J2:2']),
  trace(['R20:1', [-0.9, 2.0], 'J2:6']),
  trace(['TP3:0', 'J2:24']),
  trace(['TP4:0', 'J2:26']),
  trace(['J4:0', [1.0, -2.45], [0.0, -2.45], [-0.25, -2.2], [-0.25, -1.0], 'U1:n2'], 0.022),
  trace(['J4:2', [1.3, -2.55], [-0.15, -2.55], [-0.36, -2.34], [-0.36, -0.99], 'U1:n1'], 0.022),
];
