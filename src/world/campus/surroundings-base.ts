// Il piede dei palazzi: vetrine accese, ingressi arretrati con pensilina e gradini, insegne,
// lampade a muro, fioriere e marciapiede. Tutto sta fuori dai confini di gioco.

import { Color } from 'three';
import { SIGNS, type Tile } from './surroundings-atlas';
import { cladding, LOBBY, pick, varied, warmth, type Shell, type Turn } from './surroundings-facade';

/** `main`: la faccia con l'ingresso; `side`: solo vetrine; `back`: nascosta dal garage. */
export type Role = 'main' | 'side' | 'back';

export interface Front {
  width: number;
  role: Role;
  tone: number;
  turn: Turn;
  /** Senza balconi in mezzo c'è posto per l'insegna a bandiera. */
  banner: boolean;
}

const NAVY = '#27365a';
const STEEL = '#3b3d52';
const PLINTH = '#6b5a5e';
const AWNINGS = ['#2f7078', '#8a3c52', '#34487a'];
/** Per ogni insegna (nell'ordine di SIGNS): che cosa c'è in vetrina e sulla bandiera. */
const TRADE: [shop: number, blade: number][] = [
  [1, 3],
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 3],
  [2, 2],
  [3, 1],
  [4, 3],
];
/** Profondità del marciapiede davanti alla faccia principale. */
const WALK = 4.6;
/** Alto del vano a terra: sopra corre la fascia con l'insegna. */
const HEAD = 3.02;

const PLAIN = new Color(1, 1, 1);
/** La luce delle lampade e delle vetrine che batte su muri e lastre. */
const LIT = new Color(2.5, 1.85, 1.15);
const SPILL = new Color(2, 1.55, 1.05);

/** Lampada a muro: corpo scuro, vetro acceso sopra e sotto. */
function lamp(shell: Shell, u: number): void {
  shell.box(u - 0.09, u + 0.09, 2.18, 2.52, 0.62, 0.8, STEEL, { top: true, bottom: true });
  shell.pane(u - 0.07, u + 0.07, 2.03, 2.18, 0.79, '#ffd9a0', '#fff2d8', 1.7);
  shell.pane(u - 0.07, u + 0.07, 2.52, 2.62, 0.79, '#fff2d8', '#ffd9a0', 1.5);
}

/** Vasca scura con cespugli a foglie. */
function planter(shell: Shell, rand: () => number, u: number, n: number, long: number): void {
  const half = long / 2;
  shell.box(u - half, u + half, 0, 0.5, n - 0.3, n + 0.3, '#4e4450', { back: true });
  shell.box(u - half - 0.04, u + half + 0.04, 0.5, 0.58, n - 0.34, n + 0.34, '#8a7a7c', {
    top: true,
    back: true,
  });
  const { bush } = shell.atlas;
  for (let i = 0; i < 2; i++) {
    const at = u - half / 2 + i * half;
    shell.foliage(at, 0.52, n + (rand() - 0.5) * 0.2, half + 0.35, 0.55 + rand() * 0.3, bush);
    shell.foliage(at, 0.52, n, 0.7, 0.55 + rand() * 0.2, bush, true);
  }
}

/** Alberello a punta in vaso, ai lati della porta. */
function potted(shell: Shell, u: number, n: number): void {
  shell.box(u - 0.24, u + 0.24, 0, 0.55, n - 0.24, n + 0.24, '#4e4450', { top: true });
  shell.foliage(u, 0.5, n, 0.7, 1.45, shell.atlas.cypress);
  shell.foliage(u, 0.5, n, 0.7, 1.45, shell.atlas.cypress, true);
}

/** Insegna a bandiera sul primo piano. */
function blade(shell: Shell, u: number, tile: Tile): void {
  const [y0, y1, n0, n1] = [LOBBY + 0.25, LOBBY + 2.65, 0.74, 1.38];
  shell.box(u - 0.08, u + 0.08, y0 - 0.06, y1 + 0.06, n0, n1, STEEL, { top: true, bottom: true });
  for (const dir of [1, -1] as const)
    shell.flank(u + dir * 0.085, y0, y1, n0 + 0.04, n1 - 0.04, dir, tile, new Color().setScalar(1.15));
  for (const y of [y0 + 0.2, y1 - 0.25]) shell.box(u - 0.03, u + 0.03, y, y + 0.06, 0.45, n0, STEEL);
}

/** Portale, porta a vetri, gradini, pensilina e insegna. `half` è mezza larghezza del vano. */
function entrance(
  shell: Shell,
  rand: () => number,
  u: number,
  half: number,
  name: Tile,
  limit: number,
): void {
  const { atlas } = shell;
  const inner = half - 0.2;
  shell.art(u - inner, u + inner, 0.24, HEAD, 0.05, pick(atlas.doors, rand), new Color().setScalar(1.1));
  for (const side of [-1, 1]) {
    const a = u + side * inner;
    const b = u + side * half;
    shell.box(Math.min(a, b), Math.max(a, b), 0, HEAD, 0, 0.82, NAVY);
    // Led verticale sull'imbotte.
    shell.pane(a + side * 0.04 - 0.02, a + side * 0.04 + 0.02, 0.4, 2.8, 0.83, '#38c6e8', '#8ff0ff', 1.3);
  }
  // Due gradini e lo zerbino.
  const slabs = { tile: atlas.paving, size: 2.4 };
  shell.box(u - half - 0.45, u + half + 0.45, 0, 0.12, 0, 1.9, '#9d8a84', { top: true });
  shell.box(u - half - 0.15, u + half + 0.15, 0.12, 0.24, 0, 1.35, '#b3a096', { top: true });
  shell.floor(u - inner, u + inner, 0.1, 1.2, 0.245, '#8f8288', slabs, SPILL, PLAIN);

  // Pensilina in acciaio con bordo ciano, faretti sotto e due tiranti.
  const wide = half + 0.35;
  shell.box(u - wide, u + wide, HEAD - 0.02, HEAD + 0.12, 0, 1.85, NAVY, { top: true, bottom: true });
  shell.pane(u - wide, u + wide, HEAD + 0.01, HEAD + 0.07, 1.855, '#38c6e8', '#38c6e8', 1.35);
  for (const side of [-0.6, 0, 0.6]) {
    const at = u + side * half;
    shell.box(at - 0.11, at + 0.11, HEAD - 0.06, HEAD - 0.02, 1.2, 1.42, '#f4e2c0', { bottom: true });
    shell.pane(at - 0.09, at + 0.09, HEAD - 0.058, HEAD - 0.024, 1.425, '#fff2d8', '#fff2d8', 1.8);
  }
  for (const side of [-1, 1]) {
    const at = u + side * (wide - 0.06);
    shell.slope(at - 0.02, at + 0.02, HEAD + 0.12, 1.7, HEAD + 0.95, 0.74, '#9aa2b6');
  }

  // Insegna scatolata sopra la pensilina.
  const sign = Math.min(wide - 0.18, limit - Math.abs(u));
  shell.box(u - sign - 0.05, u + sign + 0.05, HEAD + 0.19, LOBBY - 0.01, 0.72, 0.84, STEEL, {
    top: true,
    bottom: true,
  });
  shell.art(u - sign, u + sign, HEAD + 0.23, LOBBY - 0.05, 0.845, name, new Color().setScalar(1.2));
  potted(shell, u - half - 0.4, 1.0);
  potted(shell, u + half + 0.4, 1.0);
}

export function base(
  shell: Shell,
  rand: () => number,
  { width, role, tone, turn, banner }: Front,
  seed: number,
): void {
  const { atlas } = shell;
  const { color, stone } = cladding(atlas, tone + 2);
  const half = width / 2;
  const bays = Math.max(2, Math.round(width / 3.4));
  const step = width / bays;
  // L'ingresso non sta mai in mezzo per forza.
  const door = role === 'main' ? (bays > 2 ? 1 + (seed % (bays - 2)) : seed % bays) : -1;
  const doorAt = -half + (door + 0.5) * step;
  const doorHalf = Math.min(1.5, step / 2 - 0.2);
  const [shopSign, bladeSign] = TRADE[seed % SIGNS.length]!;
  // La vetrina accanto alla porta è quella dell'insegna.
  const beside = door < 0 ? -1 : door === bays - 1 ? door - 1 : door + 1;
  const hasLamp = (i: number) => role === 'main' && (i === door || i === door + 1 || i === (door + 3) % bays);

  for (let i = 0; i < bays; i++) {
    const u0 = -half + i * step;
    const u1 = u0 + step;
    if (i === door) {
      entrance(shell, rand, doorAt, doorHalf, atlas.signs[seed % SIGNS.length]!, half);
      continue;
    }
    // Zoccolo, vetrina con l'imbotte scura e traversa.
    shell.box(u0, u1, 0, 0.45, 0, 0.6, PLINTH, { top: true, sides: false, stone });
    const shut = role === 'back' || (i !== beside && rand() < 0.12);
    if (shut) shell.art(u0 + 0.3, u1 - 0.3, 0.45, HEAD, 0.03, varied(atlas.darks, rand));
    else
      shell.art(
        u0 + 0.3,
        u1 - 0.3,
        0.45,
        HEAD,
        0.03,
        atlas.shops[i === beside ? shopSign : (seed + i * 2) % atlas.shops.length]!,
        warmth(rand),
      );
    shell.box(u0 + 0.3, u1 - 0.3, 0.45, 0.53, 0.03, 0.5, STEEL, { top: true, sides: false });
    if (role === 'main' && !shut && i !== door + 1 && rand() < 0.75) {
      const tint = AWNINGS[(seed + i) % AWNINGS.length]!;
      shell.slope(u0 + 0.36, u1 - 0.36, 2.52, 1.5, HEAD, 0.64, tint);
      shell.pane(u0 + 0.36, u1 - 0.36, 2.36, 2.52, 1.5, tint, tint, 0.9);
      shell.pane(u0 + 0.36, u1 - 0.36, 2.36, 2.39, 1.505, '#f1dcc0');
    }
  }

  // Montanti in muratura, con la luce delle lampade che li risale.
  for (let i = 0; i <= bays; i++) {
    const u = -half + i * step;
    const a = Math.max(-half, u - 0.34);
    const b = Math.min(half, u + 0.34);
    if (hasLamp(i)) {
      shell.masonry(a, b, 0, 2.35, 0.62, color, stone, PLAIN, LIT);
      shell.masonry(a, b, 2.35, HEAD, 0.62, color, stone, LIT, PLAIN);
      // Accanto al portale la lampada si scosta, o ci finirebbe dentro.
      lamp(shell, i === door ? a + 0.1 : i === door + 1 ? b - 0.1 : (a + b) / 2);
    } else shell.masonry(a, b, 0, HEAD, 0.62, color, stone, PLAIN, SPILL);
    // Fianchi del montante.
    const side = shell.shade('#544650', 1, 0, 0);
    shell.flank(b, 0, HEAD, 0, 0.62, 1, atlas.white, side);
    shell.flank(a, 0, HEAD, 0, 0.62, -1, atlas.white, shell.shade('#544650', -1, 0, 0));
  }

  // Fascia sopra il piano terra, col sottotetto acceso, e cornice.
  shell.masonry(-half - 0.12, half + 0.12, HEAD, LOBBY, 0.72, color, stone);
  shell.box(-half - 0.12, half + 0.12, HEAD, LOBBY, 0, 0.715, '#caa883', { bottom: true });
  shell.box(-half - 0.18, half + 0.18, LOBBY - 0.04, LOBBY + 0.1, 0.4, 0.86, '#c8ac90', {
    top: true,
    bottom: true,
  });

  if (role === 'back') return;

  // Marciapiede lastricato con la luce calda ai piedi delle vetrine, e cordolo.
  const deep = role === 'main' ? WALK : 2.6;
  const slabs = { tile: atlas.paving, size: 2.4 };
  const y = 0.02 + turn * 0.005;
  const edge = half + 1.4;
  shell.floor(-edge, edge, 0, 2.2, y, '#a58f88', slabs, new Color(1.9, 1.45, 1.05), new Color(1.05, 1, 0.98));
  shell.floor(
    -edge,
    edge,
    2.2,
    deep,
    y,
    '#a58f88',
    slabs,
    new Color(1.05, 1, 0.98),
    new Color(0.82, 0.82, 0.86),
  );
  shell.box(-edge, edge, 0, 0.1, deep, deep + 0.18, '#b4a39c', { top: true });

  if (role === 'side') {
    planter(shell, rand, (rand() - 0.5) * (width - 3), 1.75, 1.8);
    return;
  }

  // Fioriere dove non c'è il passaggio della porta.
  for (let i = 0; i < bays; i++) {
    const u = -half + (i + 0.5) * step;
    if (i === door || Math.abs(u - doorAt) < 2 || rand() < 0.2) continue;
    planter(shell, rand, u + (rand() - 0.5) * 0.7, 2.9 + rand() * 0.7, 1.5 + rand() * 0.7);
  }
  // Una linea di luce incassata nel marciapiede guida alla porta.
  const lane = doorHalf + 0.55;
  for (const side of [-1, 1])
    shell.box(doorAt + side * lane - 0.03, doorAt + side * lane + 0.03, 0, y + 0.012, 1.9, deep, '#7fe9ff', {
      top: true,
      sides: false,
    });
  if (!banner) return;
  // La bandiera sta sul montante più lontano dalla porta.
  const post = doorAt > 0 ? -half + step : half - step;
  blade(shell, post, atlas.blades[bladeSign]!);
}
