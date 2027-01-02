// I palazzi intorno alla piazza: il telaio che raccoglie le facce e i tre moduli dei piani alti.
// La luce è già dentro i colori (sole caldo, ombra fredda), così basta un materiale semplice.

import { BufferAttribute, BufferGeometry, Color } from 'three';
import { isPhone } from '../../rendering/device';
import { SUN } from './sky';
import type { Atlas, Tile } from './surroundings-atlas';

type Point = [u: number, y: number, n: number];
/** Verso in cui guarda una faccia: 0 = +Z, 1 = +X, 2 = −Z, 3 = −X. */
export type Turn = 0 | 1 | 2 | 3;

/** u→x, u→z, n→x, n→z per ogni verso. */
const BASIS = [
  [1, 0, 0, 1],
  [0, -1, 1, 0],
  [-1, 0, 0, -1],
  [0, 1, -1, 0],
] as const;

const SKYLIGHT = new Color(0.36, 0.36, 0.5);
const SUNLIGHT = new Color(0.95, 0.64, 0.38);
const BOUNCE = new Color(0.34, 0.23, 0.17);

/** Muratura da ripetere: la tessera e quanti metri copre. */
export interface Masonry {
  tile: Tile;
  size: number;
}

interface Sides {
  top?: boolean;
  bottom?: boolean;
  back?: boolean;
  sides?: boolean;
  stone?: Masonry;
}

/** Raccoglie rettangoli colorati in un piano di facciata: u a destra, y in alto, n in fuori. */
export class Shell {
  private readonly position: number[] = [];
  private readonly color: number[] = [];
  private readonly uv: number[] = [];
  private origin: [x: number, z: number] = [0, 0];
  private turn: Turn = 0;
  private readonly light = new Color();

  constructor(readonly atlas: Atlas) {}

  get count(): number {
    return this.position.length / 3;
  }

  /** Il piano su cui si lavora: punto di mezzo al piede e verso. */
  face(x: number, z: number, turn: Turn): void {
    this.origin = [x, z];
    this.turn = turn;
  }

  /** Il colore `hex` illuminato, per una faccia che guarda verso (u, y, n). */
  shade(hex: string, u: number, y: number, n: number): Color {
    const [ux, uz, nx, nz] = BASIS[this.turn];
    const toward = Math.max(0, (u * ux + n * nx) * SUN.x + y * SUN.y + (u * uz + n * nz) * SUN.z);
    this.light.copy(SKYLIGHT).multiplyScalar(1 + y * 0.35);
    this.light.r += SUNLIGHT.r * toward + (y < 0 ? BOUNCE.r * -y : 0);
    this.light.g += SUNLIGHT.g * toward + (y < 0 ? BOUNCE.g * -y : 0);
    this.light.b += SUNLIGHT.b * toward + (y < 0 ? BOUNCE.b * -y : 0);
    return new Color(hex).multiply(this.light);
  }

  private push([u, y, n]: Point, { r, g, b }: Color, s: number, t: number): void {
    const [ux, uz, nx, nz] = BASIS[this.turn];
    this.position.push(this.origin[0] + u * ux + n * nx, y, this.origin[1] + u * uz + n * nz);
    this.color.push(r, g, b);
    this.uv.push(s, t);
  }

  /** Quattro angoli in senso antiorario visti da fuori, dal basso a sinistra. */
  private quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    low: Color,
    high: Color = low,
    [s0, t0, s1, t1]: Tile = this.atlas.white,
  ): void {
    this.push(a, low, s0, t0);
    this.push(b, low, s1, t0);
    this.push(c, high, s1, t1);
    this.push(a, low, s0, t0);
    this.push(c, high, s1, t1);
    this.push(d, high, s0, t1);
  }

  /** Vetro o luce: il colore è quello dato, senza sole. `top` sfuma verso l'alto. */
  pane(
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    n: number,
    color: string,
    top = color,
    power = 1,
  ): void {
    this.quad(
      [u0, y0, n],
      [u1, y0, n],
      [u1, y1, n],
      [u0, y1, n],
      new Color(color).multiplyScalar(power),
      new Color(top).multiplyScalar(power),
    );
  }

  /** Tessera dipinta, coi suoi colori; `tint` la scalda o la spegne. */
  art(
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    n: number,
    tile: Tile,
    tint = new Color(1, 1, 1),
  ): void {
    this.quad([u0, y0, n], [u1, y0, n], [u1, y1, n], [u0, y1, n], tint, tint, tile);
  }

  /** Tessera sul fianco di una lastra sporgente, rivolta verso +u (1) o −u (−1). */
  flank(
    u: number,
    y0: number,
    y1: number,
    n0: number,
    n1: number,
    dir: 1 | -1,
    tile: Tile,
    tint = new Color(1, 1, 1),
  ): void {
    const [from, to] = dir > 0 ? [n1, n0] : [n0, n1];
    this.quad([u, y0, from], [u, y0, to], [u, y1, to], [u, y1, from], tint, tint, tile);
  }

  /** Parete piana che guarda in fuori. */
  wall(u0: number, u1: number, y0: number, y1: number, n: number, color: string): void {
    this.quad([u0, y0, n], [u1, y0, n], [u1, y1, n], [u0, y1, n], this.shade(color, 0, 0, 1));
  }

  /** Parete a giunti veri; `low` e `high` sono la luce che vi batte in basso e in alto. */
  masonry(
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    n: number,
    color: string,
    { tile: [s0, t0, s1, t1], size }: Masonry,
    low?: Color,
    high?: Color,
  ): void {
    const base = this.shade(color, 0, 0, 1);
    const bottom = low ? base.clone().multiply(low) : base;
    const top = high ? base.clone().multiply(high) : base;
    const mix = (y: number) => bottom.clone().lerp(top, (y - y0) / (y1 - y0));
    for (let a = u0; a < u1 - 0.001;) {
      const column = Math.floor(a / size + 0.001);
      const b = Math.min(u1, (column + 1) * size);
      for (let c = y0; c < y1 - 0.001;) {
        const row = Math.floor(c / size + 0.001);
        const d = Math.min(y1, (row + 1) * size);
        const s = (u: number) => s0 + (s1 - s0) * (u / size - column);
        const t = (y: number) => t0 + (t1 - t0) * (y / size - row);
        this.quad([a, c, n], [b, c, n], [b, d, n], [a, d, n], mix(c), mix(d), [s(a), t(c), s(b), t(d)]);
        c = d;
      }
      a = b;
    }
  }

  /** Lastra orizzontale a pezzi (marciapiede): `near` al muro e `far` al bordo, per la luce a terra. */
  floor(
    u0: number,
    u1: number,
    n0: number,
    n1: number,
    y: number,
    color: string,
    { tile: [s0, t0, s1, t1], size }: Masonry,
    near = new Color(1, 1, 1),
    far = near,
  ): void {
    const base = this.shade(color, 0, 1, 0);
    const inner = base.clone().multiply(near);
    const outer = base.clone().multiply(far);
    for (let a = u0; a < u1 - 0.001; a += size) {
      const b = Math.min(u1, a + size);
      const s = s0 + ((s1 - s0) * (b - a)) / size;
      const t = t0 + (t1 - t0) * Math.min(1, (n1 - n0) / size);
      this.quad([a, y, n1], [b, y, n1], [b, y, n0], [a, y, n0], outer, inner, [s0, t0, s, t]);
    }
  }

  /** Telo inclinato, visto da sopra e da sotto. */
  slope(u0: number, u1: number, yOut: number, nOut: number, yIn: number, nIn: number, color: string): void {
    const up = this.shade(color, 0, 0.8, 0.6);
    const down = this.shade(color, 0, -1, 0);
    this.quad([u0, yOut, nOut], [u1, yOut, nOut], [u1, yIn, nIn], [u0, yIn, nIn], up);
    this.quad([u1, yOut, nOut], [u0, yOut, nOut], [u0, yIn, nIn], [u1, yIn, nIn], down);
  }

  /** Scatola: fronte e fianchi sempre; cima, fondo e schiena a richiesta. */
  box(
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    n0: number,
    n1: number,
    color: string,
    also: Sides = {},
  ): void {
    const { top = false, bottom = false, back = false, stone } = also;
    // Sul telefono i fianchi profondi pochi centimetri non si distinguono.
    const sides = (also.sides ?? true) && !(isPhone() && n1 - n0 < 0.13);
    if (stone) this.masonry(u0, u1, y0, y1, n1, color, stone);
    else this.wall(u0, u1, y0, y1, n1, color);
    if (sides) {
      const right = this.shade(color, 1, 0, 0);
      this.quad([u1, y0, n1], [u1, y0, n0], [u1, y1, n0], [u1, y1, n1], right);
      const left = this.shade(color, -1, 0, 0);
      this.quad([u0, y0, n0], [u0, y0, n1], [u0, y1, n1], [u0, y1, n0], left);
    }
    if (top) {
      const up = this.shade(color, 0, 1, 0);
      this.quad([u0, y1, n1], [u1, y1, n1], [u1, y1, n0], [u0, y1, n0], up);
    }
    if (bottom) {
      const down = this.shade(color, 0, -1, 0);
      this.quad([u0, y0, n0], [u1, y0, n0], [u1, y0, n1], [u0, y0, n1], down);
    }
    if (back) {
      const behind = this.shade(color, 0, 0, -1);
      this.quad([u1, y0, n0], [u0, y0, n0], [u0, y1, n0], [u1, y1, n0], behind);
    }
  }

  /** Siluetta di foglie, visibile dalle due parti, di fronte o di taglio (`across`). */
  foliage(u: number, y: number, n: number, wide: number, high: number, tile: Tile, across = false): void {
    const tint = this.shade('#e8efd0', 0, 0.75, 0.66);
    const half = wide / 2;
    if (across) {
      this.flank(u, y, y + high, n - half, n + half, 1, tile, tint);
      this.flank(u, y, y + high, n - half, n + half, -1, tile, tint);
      return;
    }
    this.art(u - half, u + half, y, y + high, n, tile, tint);
    this.quad(
      [u + half, y, n],
      [u - half, y, n],
      [u - half, y + high, n],
      [u + half, y + high, n],
      tint,
      tint,
      tile,
    );
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export type Style = 'stone' | 'glass' | 'terrace';

export const FLOOR = 3;
/** Piano terra, più alto. */
export const LOBBY = 3.7;

/** Rivestimenti caldi e scuri; mattone, pietra e lastre hanno il loro disegno. */
const CLADDING = [
  { color: '#a4604a', kind: 'brick' },
  { color: '#a8896c', kind: 'stone' },
  { color: '#62667c', kind: 'panel' },
  { color: '#8c6d62', kind: 'stone' },
] as const;

const COURSE = { brick: 1.6, stone: 2.4, panel: 3 };

export function cladding(atlas: Atlas, tone: number): { color: string; stone: Masonry } {
  const { color, kind } = CLADDING[tone % CLADDING.length]!;
  return { color, stone: { tile: atlas[kind], size: COURSE[kind] } };
}

export const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)]!;

/** Finestre accese a gruppi: una stanza illuminata tira con sé le vicine. */
export function groups(rand: () => number, share: number): () => boolean {
  let on = rand() < share;
  return () => (on = rand() < (on ? 0.55 : share * 0.6));
}

const WARMTH = [
  [1.12, 1.08, 1],
  [1.05, 0.9, 0.76],
  [0.82, 0.74, 0.7],
  [0.94, 1, 1.14],
] as const;

export const warmth = (rand: () => number) => new Color(...pick(WARMTH, rand));

/** Una tessera a caso, metà delle volte specchiata: meno stanze gemelle. */
export function varied(list: readonly Tile[], rand: () => number): Tile {
  const [u0, v0, u1, v1] = pick(list, rand);
  return rand() < 0.5 ? [u0, v0, u1, v1] : [u1, v0, u0, v1];
}

/** Un vano: stanza accesa oppure vetro che riflette il cielo. */
function glazing(
  shell: Shell,
  rand: () => number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  lit: boolean,
): void {
  const { rooms, darks } = shell.atlas;
  if (lit) shell.art(u0, u1, y0, y1, 0.02, varied(rooms, rand), warmth(rand));
  else shell.art(u0, u1, y0, y1, 0.02, varied(darks, rand));
}

interface Block {
  style: Style;
  width: number;
  /** Quota del primo piano e numero di piani. */
  from: number;
  floors: number;
  tone: number;
}

/** Pareti murate con finestre arretrate di 45 cm: montanti pieni, davanzali e cornici. */
function stone(shell: Shell, rand: () => number, { width, from, floors, tone }: Block): void {
  const { color, stone: joints } = cladding(shell.atlas, tone);
  const bays = Math.max(2, Math.round(width / 2.7));
  const step = width / bays;
  const top = from + floors * FLOOR;
  for (let f = 0; f < floors; f++) {
    const y = from + f * FLOOR;
    const lit = groups(rand, 0.36);
    for (let i = 0; i < bays; i++) {
      const u = -width / 2 + i * step;
      glazing(shell, rand, u + 0.3, u + step - 0.3, y + 0.9, y + FLOOR, lit());
      shell.wall(u + 0.3, u + step - 0.3, y + 0.9, y + 1, 0.56, '#d4bea4');
    }
    shell.box(-width / 2, width / 2, y, y + 0.9, 0, 0.45, color, { top: true, sides: false, stone: joints });
    shell.box(-width / 2, width / 2, y - 0.08, y + 0.08, 0.45, 0.62, '#c3a98f', {
      bottom: true,
      sides: false,
    });
  }
  for (let i = 0; i <= bays; i++) {
    const u = -width / 2 + i * step;
    const half = i === 0 || i === bays ? 0.55 : 0.34;
    const u0 = Math.max(-width / 2, u - half);
    shell.box(u0, Math.min(width / 2, u + half), from, top, 0, 0.52, color, { stone: joints });
  }
}

/** Facciata continua: vetro con lame verticali sporgenti e solai a vista. */
function glass(shell: Shell, rand: () => number, { width, from, floors, tone }: Block): void {
  const bays = Math.max(3, Math.round(width / 1.8));
  const step = width / bays;
  const top = from + floors * FLOOR;
  const fin = tone % 2 ? '#8d93a8' : '#b27c50';
  const { rooms, offices, darks } = shell.atlas;
  for (let f = 0; f < floors; f++) {
    const y = from + f * FLOOR;
    const lit = groups(rand, 0.3);
    for (let i = 0; i < bays;) {
      const on = lit();
      const span = on && i < bays - 1 ? 2 : 1;
      const u0 = -width / 2 + i * step;
      const tile = varied(!on ? darks : span === 2 ? offices : rooms, rand);
      shell.art(u0, u0 + span * step, y + 0.2, y + FLOOR, 0.02, tile, on ? warmth(rand) : undefined);
      i += span;
    }
    shell.box(-width / 2, width / 2, y, y + 0.22, 0, 0.26, '#6f6672', { top: true, sides: false });
  }
  for (let i = 0; i <= bays; i++) {
    const u = -width / 2 + i * step;
    shell.box(u - 0.06, u + 0.06, from, top, 0, i % 3 === 0 ? 0.7 : 0.4, fin);
  }
  // Un filo di luce ciano sullo spigolo: l'impianto del campus.
  shell.pane(width / 2 - 0.05, width / 2 + 0.05, from, top, 0.73, '#38c6e8', '#38c6e8', 1.25);
}

/** Piani a terrazze: solai profondi, parapetti in vetro, setti e verde. */
function terrace(shell: Shell, rand: () => number, { width, from, floors, tone }: Block): void {
  const { color, stone: joints } = cladding(shell.atlas, tone + 1);
  const bays = Math.max(2, Math.round(width / 3.6));
  const step = width / bays;
  for (let f = 0; f < floors; f++) {
    const y = from + f * FLOOR;
    const lit = groups(rand, 0.45);
    for (let i = 0; i < bays; i++) {
      const u = -width / 2 + i * step;
      glazing(shell, rand, u + 0.25, u + step * 0.62, y + 0.2, y + 2.6, lit());
      glazing(shell, rand, u + step * 0.62 + 0.12, u + step - 0.25, y + 0.2, y + 2.6, lit());
      shell.masonry(u + step - 0.25, u + step + 0.25, y, y + FLOOR, 0.3, color, joints);
    }
    shell.masonry(-width / 2, width / 2, y + 2.6, y + FLOOR, 0.3, color, joints);
    shell.box(-width / 2, width / 2, y, y + 0.24, 0, 1.15, '#bfa48c', { bottom: true });
    shell.pane(-width / 2, width / 2, y + 0.24, y + 0.94, 1.1, '#263654', '#536a8c');
    shell.wall(-width / 2, width / 2, y + 0.94, y + 1.04, 1.12, '#e8d8c4');
    for (let i = 0; i < bays; i++) {
      if (rand() > 0.6) continue;
      const u = -width / 2 + i * step + 0.9 + rand() * Math.max(0, step - 1.8);
      shell.foliage(u, y + 0.7, 1.16, 1.3 + rand() * 0.5, 0.75 + rand() * 0.3, shell.atlas.bush);
    }
  }
  for (let i = 0; i <= bays; i += 2) {
    const u = -width / 2 + i * step;
    const u0 = Math.max(-width / 2, u - 0.14);
    shell.box(u0, Math.min(width / 2, u + 0.14), from, from + floors * FLOOR, 0.3, 1.16, color);
  }
}

export const MODULES: Record<Style, (shell: Shell, rand: () => number, block: Block) => void> = {
  stone,
  glass,
  terrace,
};
