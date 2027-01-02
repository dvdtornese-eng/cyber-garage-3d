// Il foglio strappato: regole pure. I pezzi stanno su un piano (x a destra, y verso chi gioca, unità della
// scena); due pezzi restano attaccati solo se accostati come stavano nel foglio. Stesso seme, stessa partita.

import { seeded } from '../shell/random';

export interface Rules {
  cols: number;
  /** 2: le strisce sono tagliate anche a metà. */
  rows: number;
  turned: boolean;
  stain: boolean;
  twoSides: boolean;
  /** Pezzi di un altro foglio. */
  foreign: number;
  /** Accostamenti sbagliati concessi; 0 = senza limite. */
  allowed: number;
}

const rules = (
  cols: number,
  rows: number,
  turned: boolean,
  stain: boolean,
  twoSides: boolean,
  foreign: number,
  allowed: number,
): Rules => ({ cols, rows, turned, stain, twoSides, foreign, allowed });

export const LEVELS: readonly Rules[] = [
  rules(4, 1, false, false, false, 0, 0),
  rules(5, 1, true, false, false, 0, 3),
  rules(6, 1, true, true, false, 0, 3),
  rules(7, 1, true, true, true, 0, 3),
  rules(8, 1, true, true, true, 2, 4),
  rules(6, 2, true, true, true, 2, 5),
];

/** Fino a quale livello (da 0) la prima striscia è già al suo posto. */
export const GIVEN = 2;

/**
 * Foglio e piano: mezze misure del piano e altezza del foglio. Sugli schermi bassi (`short`) il foglio è più
 * basso e il piano più largo, così le strisce restano grandi abbastanza per un dito.
 */
const SHAPES = {
  tall: { table: { x: 3.8, y: 1.7 }, height: 1.6, wider: 1, spread: 7 },
  short: { table: { x: 4.2, y: 1.18 }, height: 1.12, wider: 1.12, spread: 8 },
} as const;
const WIDTHS = [0.8, 0.75, 0.7, 0.65, 0.58, 0.66];

export type Bit = 0 | 1;
export type XY = readonly [x: number, y: number];

export interface Piece {
  id: number;
  col: number;
  row: number;
  foreign: boolean;
  x: number;
  y: number;
  /** Girato di mezzo giro. */
  rot: Bit;
  /** Voltato: si vede il retro. */
  face: Bit;
  group: number;
}

/** Gli strappi di un foglio: `v[i][j]` scende fra due colonne, `h[j][i]` va da sinistra a destra. */
export interface Cuts {
  v: XY[][][];
  h: XY[][][];
}

export interface Sheet {
  rules: Rules;
  /** Quale dei tre fogli di casa. */
  doc: number;
  /** Misure di un pezzo. */
  w: number;
  h: number;
  height: number;
  table: Readonly<{ x: number; y: number }>;
  pieces: Piece[];
  /** I gruppi, dal più basso a quello in cima. */
  order: number[];
  mistakes: number;
  cuts: Cuts;
  otherCuts: Cuts;
}

function tear(random: () => number, w: number, h: number, cols: number, rows: number): Cuts {
  const corners: XY[][] = [];
  for (let i = 0; i <= cols; i++) {
    corners.push([]);
    for (let j = 0; j <= rows; j++)
      corners[i]!.push([
        (i - cols / 2) * w + (i > 0 && i < cols ? (random() - 0.5) * 0.08 : 0),
        (j - rows / 2) * h + (j > 0 && j < rows ? (random() - 0.5) * 0.06 : 0),
      ]);
  }
  /** Uno strappo fra due angoli: onda larga più denti fitti; il bordo del foglio è dritto. */
  const line = ([ax, ay]: XY, [bx, by]: XY, torn: boolean, across: Bit): XY[] => {
    if (!torn)
      return [
        [ax, ay],
        [bx, by],
      ];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.055);
    const phase = random() * 6;
    const wide = 0.012 + random() * 0.018;
    return Array.from({ length: n + 1 }, (_, k) => {
      const s = k / n;
      const off =
        k && k < n ? Math.sin(s * 7 + phase) * wide * Math.sin(s * Math.PI) + (random() - 0.5) * 0.026 : 0;
      return [ax + (bx - ax) * s + (across ? 0 : off), ay + (by - ay) * s + (across ? off : 0)];
    });
  };
  return {
    v: Array.from({ length: cols + 1 }, (_, i) =>
      Array.from({ length: rows }, (_, j) =>
        line(corners[i]![j]!, corners[i]![j + 1]!, i > 0 && i < cols, 0),
      ),
    ),
    h: Array.from({ length: rows + 1 }, (_, j) =>
      Array.from({ length: cols }, (_, i) =>
        line(corners[i]![j]!, corners[i + 1]![j]!, j > 0 && j < rows, 1),
      ),
    ),
  };
}

export interface Edge {
  /** Verso quale casella guarda il lato. */
  dc: number;
  dr: number;
  torn: boolean;
  points: XY[];
}

/** Il contorno di un pezzo, in senso orario, rispetto al centro della sua casella. */
export function outline(sheet: Sheet, piece: Piece): Edge[] {
  const { col, row } = piece;
  const { w, h } = sheet;
  const { cols, rows } = sheet.rules;
  const cuts = piece.foreign ? sheet.otherCuts : sheet.cuts;
  const cx = (col + 0.5 - cols / 2) * w;
  const cy = (row + 0.5 - rows / 2) * h;
  const edge = (dc: number, dr: number, torn: boolean, line: XY[], back: boolean): Edge => {
    const points = line.map(([x, y]): XY => [x - cx, y - cy]);
    return { dc, dr, torn, points: back ? points.reverse() : points };
  };
  return [
    edge(0, -1, row > 0, cuts.h[row]![col]!, false),
    edge(1, 0, col < cols - 1, cuts.v[col + 1]![row]!, false),
    edge(0, 1, row < rows - 1, cuts.h[row + 1]![col]!, true),
    edge(-1, 0, col > 0, cuts.v[col]![row]!, true),
  ];
}

export function deal(level: number, seed: number, short = false): Sheet {
  const random = seeded(seed);
  const set = LEVELS[level]!;
  const { cols, rows } = set;
  const { table, height, wider, spread } = SHAPES[short ? 'short' : 'tall'];
  const w = WIDTHS[level]! * wider;
  const h = height / rows;
  const doc = Math.floor(random() * 3);
  const cuts = tear(random, w, h, cols, rows);
  const otherCuts = tear(random, w, h, cols, rows);
  const cells: { col: number; row: number; foreign: boolean }[] = [];
  for (let col = 0; col < cols; col++)
    for (let row = 0; row < rows; row++) cells.push({ col, row, foreign: false });
  // Dall'altro foglio due pezzi lontani fra loro, mai un margine.
  for (let i = 0; i < set.foreign; i++) cells.push({ col: 1 + i * (cols - 3), row: i % rows, foreign: true });

  const count = cells.length;
  // Due file di pezzi, lasciando in mezzo il posto per il foglio quando sono a metà altezza.
  const bands = table.y - h / 2 - (rows > 1 ? 0.02 : 0.06);
  const first = Math.ceil(count / 2);
  const slots: XY[] = Array.from({ length: count }, (_, i) => {
    const n = i < first ? first : count - first;
    const at = i < first ? i : i - first;
    return [(at - (n - 1) / 2) * Math.min(1.35, spread / first), i < first ? -bands : bands];
  });
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  // Il margine parte a destra: la prima cosa da fare è portarlo a sinistra.
  if (slots[0]![0] <= 0) {
    const other = slots.findIndex(([x]) => x > 0);
    [slots[0], slots[other]] = [slots[other]!, slots[0]!];
  }
  // Ai primi livelli le altre aspettano ai lati del contorno, sfalsate perché non si accostino da sole.
  if (level < GIVEN) {
    const half = (cols * w) / 2;
    const others = count - 1;
    const right = Math.ceil(others / 2);
    const aside = Array.from({ length: others }, (_, i): XY => {
      const side = i < right ? 1 : -1;
      const n = i < right ? right : others - right;
      const at = i < right ? i : i - right;
      const y = n > 1 ? (at % 2 ? 1 : -1) * h * 0.4 : 0;
      return [side * (half + ((table.x - half) * (at + 0.5)) / n), y];
    });
    for (let i = others - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [aside[i], aside[j]] = [aside[j]!, aside[i]!];
    }
    slots.splice(0, count, [w / 2 - half, 0], ...aside);
  }
  const pieces: Piece[] = cells.map((cell, id) => ({
    id,
    ...cell,
    x: slots[id]![0],
    y: slots[id]![1],
    rot: set.turned && random() < 0.4 ? 1 : 0,
    face: set.twoSides && random() < 0.4 ? 1 : 0,
    group: id,
  }));
  // Almeno uno capovolto e uno dritto; con due facce almeno uno mostra il retro.
  if (set.turned) {
    pieces[1]!.rot = 1;
    pieces[0]!.rot = 0;
  }
  if (set.twoSides) pieces[2]!.face = 1;
  return {
    rules: set,
    doc,
    w,
    h,
    height,
    table,
    pieces,
    order: pieces.map((p) => p.id),
    mistakes: 0,
    cuts,
    otherCuts,
  };
}

export const groupOf = (sheet: Sheet, group: number) => sheet.pieces.filter((p) => p.group === group);

export function raise(sheet: Sheet, group: number): void {
  sheet.order.splice(sheet.order.indexOf(group), 1);
  sheet.order.push(group);
}

/** Il pezzo in cima sotto un punto. */
export function pieceAt(sheet: Sheet, x: number, y: number): Piece | undefined {
  for (let i = sheet.order.length - 1; i >= 0; i--) {
    const found = sheet.pieces.find(
      (p) =>
        p.group === sheet.order[i] &&
        Math.abs(x - p.x) <= sheet.w / 2 + 0.03 &&
        Math.abs(y - p.y) <= sheet.h / 2 + 0.03,
    );
    if (found) return found;
  }
  return undefined;
}

/** Riporta sul piano i pezzi indicati, spostandoli tutti insieme. */
function keepOnTable(sheet: Sheet, list: readonly Piece[]): void {
  const shift = (values: number[], half: number) =>
    Math.max(0, -half - Math.min(...values)) + Math.min(0, half - Math.max(...values));
  const dx = shift(
    list.map((p) => p.x),
    sheet.table.x - sheet.w / 2,
  );
  const dy = shift(
    list.map((p) => p.y),
    sheet.table.y - sheet.h / 2,
  );
  for (const p of list) {
    p.x += dx;
    p.y += dy;
  }
}

export function move(sheet: Sheet, group: number, dx: number, dy: number): void {
  const list = groupOf(sheet, group);
  for (const p of list) {
    p.x += dx;
    p.y += dy;
  }
  keepOnTable(sheet, list);
}

const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;

/** Mezzo giro di tutto il gruppo, intorno al suo centro. */
export function turn(sheet: Sheet, group: number): boolean {
  if (!sheet.rules.turned) return false;
  const list = groupOf(sheet, group);
  const cx = middle(list.map((p) => p.x));
  const cy = middle(list.map((p) => p.y));
  for (const p of list) {
    p.x = 2 * cx - p.x;
    p.y = 2 * cy - p.y;
    p.rot = p.rot ? 0 : 1;
  }
  return true;
}

/** Il gruppo si volta faccia, come una pagina. */
export function flip(sheet: Sheet, group: number): boolean {
  if (!sheet.rules.twoSides) return false;
  const list = groupOf(sheet, group);
  const cx = middle(list.map((p) => p.x));
  for (const p of list) {
    p.x = 2 * cx - p.x;
    p.face = p.face ? 0 : 1;
  }
  return true;
}

/** Dove sta `b` rispetto ad `a` (in caselle) se sono girati come `a`. */
export function offset(a: Piece, b: Piece): XY {
  const sx = (a.rot ? -1 : 1) * (a.face ? -1 : 1);
  return [(b.col - a.col) * sx, (b.row - a.row) * (a.rot ? -1 : 1)];
}

export type Why = 'text' | 'turned' | 'face' | 'foreign';

export type Attempt =
  | { result: 'none' }
  | { result: 'joined'; a: Piece; b: Piece }
  | { result: 'wrong'; why: Why; a: Piece; b: Piece; slot: XY };

/**
 * Accosta il gruppo `group` al pezzo vicino. `near` (tastiera) basta che sia nei paraggi; altrimenti i bordi
 * devono quasi toccarsi.
 */
export function attach(sheet: Sheet, group: number, near = false): Attempt {
  const { w, h } = sheet;
  let best: { a: Piece; b: Piece; slot: XY; error: number } | undefined;
  for (const a of groupOf(sheet, group))
    for (const b of sheet.pieces) {
      if (b.group === group) continue;
      const dx = (a.x - b.x) / w;
      const dy = (a.y - b.y) / h;
      const below = sheet.rules.rows > 1 && Math.abs(dy) > Math.abs(dx);
      const slot: XY = below ? [0, Math.sign(dy)] : [Math.sign(dx) || 1, 0];
      const along = Math.abs(below ? dy : dx);
      const across = Math.abs(below ? dx : dy);
      if (near ? along > 2.2 || across > 1.2 : Math.abs(along - 1) > 0.4 || across > 0.35) continue;
      // Il posto accanto a `b` deve essere libero.
      const taken = sheet.pieces.some(
        (p) =>
          p.group === b.group &&
          Math.abs(p.x - b.x - slot[0] * w) < w / 4 &&
          Math.abs(p.y - b.y - slot[1] * h) < h / 4,
      );
      if (taken) continue;
      const error = near ? Math.hypot(dx, dy) : Math.abs(along - 1) + across;
      if (!best || error < best.error) best = { a, b, slot, error };
    }
  if (!best) return { result: 'none' };
  const { a, b, slot } = best;
  const dx = b.x + slot[0] * w - a.x;
  const dy = b.y + slot[1] * h - a.y;
  const moved = groupOf(sheet, group);
  for (const p of moved) {
    p.x += dx;
    p.y += dy;
  }
  keepOnTable(sheet, [...moved, ...groupOf(sheet, b.group)]);
  const [ex, ey] = offset(b, a);
  const beside = Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1;
  const same = a.rot === b.rot && a.face === b.face;
  if (!a.foreign && !b.foreign && same && ex === slot[0] && ey === slot[1]) {
    for (const p of moved) p.group = b.group;
    sheet.order.splice(sheet.order.indexOf(group), 1);
    raise(sheet, b.group);
    return { result: 'joined', a, b };
  }
  sheet.mistakes += 1;
  const why: Why =
    a.foreign || b.foreign
      ? 'foreign'
      : beside && a.rot !== b.rot
        ? 'turned'
        : beside && a.face !== b.face
          ? 'face'
          : 'text';
  return { result: 'wrong', why, a, b, slot };
}

/** Dopo uno sbaglio il pezzo si scosta da quello a cui era stato accostato. */
export function part(sheet: Sheet, group: number, slot: XY): void {
  const first = groupOf(sheet, group)[0]!;
  const { x, y } = first;
  move(sheet, group, slot[0] * sheet.w * 0.55, slot[1] * sheet.h * 0.55);
  // Contro il bordo del piano si scansa dall'altro verso.
  if (Math.hypot(first.x - x, first.y - y) < 0.2)
    move(sheet, group, slot[1] ? sheet.w : 0, slot[0] ? (y > 0 ? -1 : 1) * sheet.h * 0.6 : 0);
}

export const complete = (sheet: Sheet) =>
  sheet.pieces.every((p) => p.foreign || p.group === sheet.pieces[0]!.group);

export const lost = (sheet: Sheet, calm: boolean) =>
  !calm && sheet.rules.allowed > 0 && sheet.mistakes > sheet.rules.allowed;

/** Il foglio intero dritto in mezzo al piano; i pezzi estranei ai lati. */
export function tidy(sheet: Sheet): void {
  const { w, h } = sheet;
  const { cols, rows } = sheet.rules;
  let side = -1;
  for (const p of sheet.pieces) {
    p.rot = p.face = 0;
    if (p.foreign) {
      p.x = side * (sheet.table.x - w / 2);
      p.y = 0;
      side = 1;
    } else {
      p.x = (p.col + 0.5 - cols / 2) * w;
      p.y = (p.row + 0.5 - rows / 2) * h;
    }
  }
  raise(sheet, sheet.pieces[0]!.group);
}
