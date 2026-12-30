// I palazzi intorno alla piazza: tre moduli di facciata con finestre arretrate. La luce è già
// dentro i colori (sole caldo, ombra fredda), così bastano un materiale semplice e poche facce.

import { BufferAttribute, BufferGeometry, Color } from 'three';
import { SUN } from './sky';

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

const SKYLIGHT = new Color(0.33, 0.37, 0.62);
const SUNLIGHT = new Color(0.92, 0.6, 0.38);
const BOUNCE = new Color(0.3, 0.22, 0.2);

/** Raccoglie rettangoli colorati in un piano di facciata: u a destra, y in alto, n in fuori. */
export class Shell {
  private readonly position: number[] = [];
  private readonly color: number[] = [];
  private origin: [x: number, z: number] = [0, 0];
  private turn: Turn = 0;
  private readonly tint = new Color();
  private readonly light = new Color();

  get count(): number {
    return this.position.length / 3;
  }

  /** Il piano su cui si lavora: punto di mezzo al piede e verso. */
  face(x: number, z: number, turn: Turn): void {
    this.origin = [x, z];
    this.turn = turn;
  }

  private shade(hex: string, u: number, y: number, n: number): Color {
    const [ux, uz, nx, nz] = BASIS[this.turn];
    const toward = Math.max(0, (u * ux + n * nx) * SUN.x + y * SUN.y + (u * uz + n * nz) * SUN.z);
    this.light.copy(SKYLIGHT).multiplyScalar(1 + y * 0.35);
    this.light.r += SUNLIGHT.r * toward + (y < 0 ? BOUNCE.r * -y : 0);
    this.light.g += SUNLIGHT.g * toward + (y < 0 ? BOUNCE.g * -y : 0);
    this.light.b += SUNLIGHT.b * toward + (y < 0 ? BOUNCE.b * -y : 0);
    return this.tint.set(hex).multiply(this.light);
  }

  private push([u, y, n]: Point, { r, g, b }: Color): void {
    const [ux, uz, nx, nz] = BASIS[this.turn];
    this.position.push(this.origin[0] + u * ux + n * nx, y, this.origin[1] + u * uz + n * nz);
    this.color.push(r, g, b);
  }

  /** Quattro angoli in senso antiorario visti da fuori, dal basso a sinistra. */
  private quad(a: Point, b: Point, c: Point, d: Point, low: Color, high: Color = low): void {
    this.push(a, low);
    this.push(b, low);
    this.push(c, high);
    this.push(a, low);
    this.push(c, high);
    this.push(d, high);
  }

  /** Vetro o luce: il colore è quello dato, senza sole. `top` sfuma verso l'alto. */
  pane(u0: number, u1: number, y0: number, y1: number, n: number, color: string, top = color): void {
    this.quad([u0, y0, n], [u1, y0, n], [u1, y1, n], [u0, y1, n], new Color(color), new Color(top));
  }

  /** Parete piana che guarda in fuori. */
  wall(u0: number, u1: number, y0: number, y1: number, n: number, color: string): void {
    this.quad([u0, y0, n], [u1, y0, n], [u1, y1, n], [u0, y1, n], this.shade(color, 0, 0, 1).clone());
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
    also: { top?: boolean; bottom?: boolean; back?: boolean; sides?: boolean } = {},
  ): void {
    const { top = false, bottom = false, back = false, sides = true } = also;
    this.wall(u0, u1, y0, y1, n1, color);
    if (sides) {
      const right = this.shade(color, 1, 0, 0).clone();
      this.quad([u1, y0, n1], [u1, y0, n0], [u1, y1, n0], [u1, y1, n1], right);
      const left = this.shade(color, -1, 0, 0).clone();
      this.quad([u0, y0, n0], [u0, y0, n1], [u0, y1, n1], [u0, y1, n0], left);
    }
    if (top) {
      const up = this.shade(color, 0, 1, 0).clone();
      this.quad([u0, y1, n1], [u1, y1, n1], [u1, y1, n0], [u0, y1, n0], up);
    }
    if (bottom) {
      const down = this.shade(color, 0, -1, 0).clone();
      this.quad([u0, y0, n0], [u1, y0, n0], [u1, y0, n1], [u0, y0, n1], down);
    }
    if (back) {
      const behind = this.shade(color, 0, 0, -1).clone();
      this.quad([u1, y0, n0], [u0, y0, n0], [u0, y1, n0], [u1, y1, n0], behind);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export type Style = 'stone' | 'glass' | 'terrace';

export const FLOOR = 3;
/** Piano terra, più alto. */
export const LOBBY = 3.4;

const WARM = ['#ffc579', '#ffd9a0', '#ffb066', '#ffe7c2'];
const STONE = ['#c4ac9c', '#b9b0b4', '#a98f86', '#cfc0ae'];

const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)]!;

/** Un vano: vetro che riflette il cielo, oppure stanza accesa con la sagoma di ciò che c'è dentro. */
function glazing(
  shell: Shell,
  rand: () => number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  lit: number,
): void {
  if (rand() < lit) {
    const warm = pick(WARM, rand);
    const sill = y0 + (y1 - y0) * (0.25 + rand() * 0.2);
    shell.pane(u0, u1, sill, y1, 0.02, warm, '#e8955a');
    shell.pane(u0, u1, y0, sill, 0.02, '#6d4634', '#8c5a3c');
    // Tende, scaffali, qualcuno alla scrivania.
    const at = u0 + rand() * (u1 - u0 - 0.5);
    shell.pane(at, at + 0.45, y0, sill + 0.3 + rand() * 0.5, 0.03, '#4a3138');
  } else if (rand() < 0.22) shell.pane(u0, u1, y0, y1, 0.02, '#3b3f66', '#c98a86');
  else shell.pane(u0, u1, y0, y1, 0.02, '#1b2a48', rand() < 0.5 ? '#48639a' : '#5c6c9c');
}

interface Block {
  style: Style;
  width: number;
  /** Quota del primo piano e numero di piani. */
  from: number;
  floors: number;
  tone: number;
}

/** Pareti in pietra con finestre arretrate di 45 cm: montanti pieni e fasce marcapiano. */
function stone(shell: Shell, rand: () => number, { width, from, floors, tone }: Block): void {
  const color = STONE[tone % STONE.length]!;
  const bays = Math.max(2, Math.round(width / 2.7));
  const step = width / bays;
  const top = from + floors * FLOOR;
  for (let f = 0; f < floors; f++) {
    const y = from + f * FLOOR;
    for (let i = 0; i < bays; i++) {
      const u = -width / 2 + i * step;
      glazing(shell, rand, u + 0.3, u + step - 0.3, y + 0.9, y + FLOOR, 0.32);
      shell.pane(u + step / 2 - 0.04, u + step / 2 + 0.04, y + 0.9, y + FLOOR, 0.05, '#232c44');
    }
    shell.box(-width / 2, width / 2, y, y + 0.95, 0, 0.45, color, { top: true, sides: false });
  }
  for (let i = 0; i <= bays; i++) {
    const u = -width / 2 + i * step;
    const half = i === 0 || i === bays ? 0.55 : 0.34;
    const u0 = Math.max(-width / 2, u - half);
    shell.box(u0, Math.min(width / 2, u + half), from, top, 0, 0.5, color);
  }
}

/** Facciata continua: vetro con lame verticali sporgenti e solai a vista. */
function glass(shell: Shell, rand: () => number, { width, from, floors, tone }: Block): void {
  const bays = Math.max(3, Math.round(width / 1.8));
  const step = width / bays;
  const top = from + floors * FLOOR;
  const fin = tone % 2 ? '#d5d9e0' : '#c79a72';
  for (let f = 0; f < floors; f++) {
    const y = from + f * FLOOR;
    for (let i = 0; i < bays;) {
      // Gli uffici accesi occupano più moduli di fila.
      const lit = rand() < 0.2;
      const span = Math.min(bays - i, lit ? 1 + Math.floor(rand() * 3) : 1);
      const u0 = -width / 2 + i * step;
      const u1 = u0 + span * step;
      if (lit) {
        shell.pane(u0, u1, y + 0.2, y + FLOOR, 0.02, '#8a5540', pick(WARM, rand));
        shell.pane(u0 + 0.15, u1 - 0.15, y + FLOOR - 0.45, y + FLOOR - 0.33, 0.04, '#fff0d2');
      } else {
        const high = f / Math.max(1, floors - 1);
        shell.pane(u0, u1, y + 0.2, y + FLOOR, 0.02, '#182844', high > 0.5 ? '#7a78a4' : '#43628f');
      }
      i += span;
    }
    shell.box(-width / 2, width / 2, y, y + 0.22, 0, 0.22, '#a9a5ad', { top: true, sides: false });
  }
  for (let i = 0; i <= bays; i++) {
    const u = -width / 2 + i * step;
    shell.box(u - 0.06, u + 0.06, from, top, 0, i % 3 === 0 ? 0.7 : 0.4, fin);
  }
}

/** Piani a terrazze: solai profondi, parapetti in vetro, setti e verde. */
function terrace(shell: Shell, rand: () => number, { width, from, floors, tone }: Block): void {
  const color = STONE[(tone + 3) % STONE.length]!;
  const bays = Math.max(2, Math.round(width / 3.6));
  const step = width / bays;
  for (let f = 0; f < floors; f++) {
    const y = from + f * FLOOR;
    for (let i = 0; i < bays; i++) {
      const u = -width / 2 + i * step;
      glazing(shell, rand, u + 0.25, u + step * 0.62, y + 0.2, y + 2.6, 0.45);
      glazing(shell, rand, u + step * 0.62 + 0.12, u + step - 0.25, y + 0.2, y + 2.6, 0.2);
      shell.wall(u + step - 0.25, u + step + 0.25, y, y + FLOOR, 0.3, color);
    }
    shell.wall(-width / 2, width / 2, y + 2.6, y + FLOOR, 0.3, color);
    shell.box(-width / 2, width / 2, y, y + 0.24, 0, 1.15, '#e0d3c2', { bottom: true });
    shell.pane(-width / 2, width / 2, y + 0.24, y + 0.98, 1.1, '#5c7896', '#8ea8bd');
    shell.wall(-width / 2, width / 2, y + 0.98, y + 1.06, 1.12, '#f0e6d8');
    for (let i = 0; i < bays; i++) {
      if (rand() > 0.55) continue;
      const u = -width / 2 + i * step + 0.3 + rand() * (step - 1.6);
      shell.box(u, u + 1, y + 0.9, y + 1.35 + rand() * 0.25, 0.7, 1.05, '#4d6b4a', { top: true });
      shell.box(u + 0.2, u + 0.7, y + 1.3, y + 1.75, 0.75, 1, '#5d7d4c', { top: true });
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

/** Piano terra: atri accesi, pilastri e una pensilina. */
export function lobby(shell: Shell, rand: () => number, width: number): void {
  const bays = Math.max(2, Math.round(width / 3.4));
  const step = width / bays;
  for (let i = 0; i < bays; i++) {
    const u = -width / 2 + i * step;
    if (rand() < 0.7) shell.pane(u, u + step, 0, LOBBY - 0.5, 0.02, '#f0a35c', '#ffd9a0');
    else shell.pane(u, u + step, 0, LOBBY - 0.5, 0.02, '#1b2745', '#3d4f7c');
    shell.pane(u + step * 0.3, u + step * 0.3 + 0.1, 0, LOBBY - 0.5, 0.04, '#2b2a3c');
  }
  for (let i = 0; i <= bays; i++) {
    const u = -width / 2 + i * step;
    const u0 = Math.max(-width / 2, u - 0.22);
    shell.box(u0, Math.min(width / 2, u + 0.22), 0, LOBBY, 0, 0.5, '#6d6271');
  }
  shell.box(-width / 2, width / 2, LOBBY - 0.5, LOBBY, 0, 0.9, '#8a7d86', { bottom: true });
}
