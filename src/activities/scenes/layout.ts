// Dove sta ogni cosa sul banco, in unità di disegno. La stessa mappa per disegnare, toccare e provare.

import type { Terminal, Tool } from './types';

export const ROWS = 10;
export const COLUMNS = 'abcdefghij';
export const ROW_GAP = 0.55;
/** Altezza della faccia superiore della breadboard. */
export const TOP = 0.42;
export const PIN_X = -4.7;
export const SWITCH = { x: PIN_X, z: 2.35 } as const;

export type Point = readonly [x: number, y: number, z: number];

export const rowX = (row: number): number => (row - (ROWS + 1) / 2) * ROW_GAP;

/** Tra la colonna e e la f c'è il solco centrale. */
export const columnZ = (column: number): number => (column - 4.5) * 0.4 + (column < 5 ? -0.25 : 0.25);

export function terminalPoint(terminal: Terminal): Point {
  if (terminal === 'pin-uscita') return [PIN_X, 0.92, -1];
  if (terminal === 'pin-massa') return [PIN_X, 0.92, 1];
  return [rowX(Number(terminal.slice(1))), TOP, columnZ(COLUMNS.indexOf(terminal[0]!))];
}

export const HOLES: readonly Terminal[] = [...COLUMNS].flatMap((column) =>
  Array.from({ length: ROWS }, (_, i) => `${column}${i + 1}`),
);

export const TERMINALS: readonly Terminal[] = ['pin-uscita', 'pin-massa', ...HOLES];

/** I cinque fori di mezza riga sono uniti tra loro. */
export function halfRow(terminal: Terminal): Terminal[] {
  if (terminal.startsWith('pin-')) return [terminal];
  const left = terminal[0]! <= 'e';
  return [...(left ? 'abcde' : 'fghij')].map((column) => `${column}${terminal.slice(1)}`);
}

/** Il foro a `rows` righe di distanza, restando sulla breadboard: verso il basso se c'è posto. */
export function shiftRow(hole: Terminal, rows: number): Terminal {
  const row = Number(hole.slice(1));
  return `${hole[0]}${row + rows <= ROWS ? row + rows : row - rows}`;
}

/** Col dito: quanto lontano da un punto che lampeggia vale ancora quel punto, e da un foro qualsiasi. */
export const FINGER_REACH = 0.9;
export const FINGER_HOLE = 0.6;

/** Quanto dista un punto del banco da un foro o da un piedino, visto dall'alto. */
export function distanceTo(terminal: Terminal, x: number, z: number): number {
  const [tx, , tz] = terminalPoint(terminal);
  return Math.hypot(x - tx, z - tz);
}

/**
 * Il punto indicato a cui si aggancia un dito in (x, z), o null. Con `first` (un pezzo a due gambe preso
 * dal vassoio) vale sempre il primo segno, qualunque dei due si sfiori: il secondo capo segue.
 */
export function snapToMarked(
  wanted: readonly Terminal[],
  x: number,
  z: number,
  first: boolean,
): Terminal | null {
  const near = wanted.find((terminal) => distanceTo(terminal, x, z) < FINGER_REACH);
  if (!near) return null;
  return first ? wanted[0]! : near;
}

/** Spostamento da tastiera: sinistra/destra cambia riga, su/giù colonna; oltre la riga 1 ci sono i piedini. */
export function moveCursor(at: Terminal, key: string): Terminal {
  const pin = at === 'pin-uscita' || at === 'pin-massa';
  if (pin) {
    if (key === 'ArrowRight') return at === 'pin-uscita' ? 'c1' : 'h1';
    if (key === 'ArrowDown') return 'pin-massa';
    if (key === 'ArrowUp') return 'pin-uscita';
    return at;
  }
  const column = COLUMNS.indexOf(at[0]!);
  const row = Number(at.slice(1));
  if (key === 'ArrowLeft') return row > 1 ? `${at[0]}${row - 1}` : column < 5 ? 'pin-uscita' : 'pin-massa';
  if (key === 'ArrowRight') return `${at[0]}${Math.min(ROWS, row + 1)}`;
  if (key === 'ArrowUp') return `${COLUMNS[Math.max(0, column - 1)]}${row}`;
  if (key === 'ArrowDown') return `${COLUMNS[Math.min(COLUMNS.length - 1, column + 1)]}${row}`;
  return at;
}

/**
 * Strada della corrente, per i pallini che scorrono: punti dal piedino di uscita a quello di massa
 * passando dal LED nel verso giusto. null se il giro non è chiuso.
 */
export function currentPath(state: {
  led: { anode: string; cathode: string } | null;
  resistor: { a: string; b: string } | null;
  redWire: readonly string[] | null;
  blackWire: readonly string[] | null;
}): Terminal[] | null {
  if (!state.led) return null;
  type Link = { from: Terminal; to: Terminal; led: boolean };
  const links: Link[] = [];
  const join = (a: string, b: string) =>
    links.push({ from: a, to: b, led: false }, { from: b, to: a, led: false });
  if (state.redWire) join(state.redWire[0]!, state.redWire[1]!);
  if (state.blackWire) join(state.blackWire[0]!, state.blackWire[1]!);
  if (state.resistor) join(state.resistor.a, state.resistor.b);
  links.push({ from: state.led.anode, to: state.led.cathode, led: true });

  const key = (terminal: Terminal) => halfRow(terminal)[0]!;
  const queue = [{ at: 'pin-uscita', path: ['pin-uscita'], lit: false }];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const { at, path, lit } = queue.shift()!;
    if (key(at) === 'pin-massa' && lit) return path;
    const mark = `${key(at)}|${lit}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    for (const link of links) {
      if (key(link.from) !== key(at)) continue;
      const steps = link.from === path[path.length - 1] ? [link.to] : [link.from, link.to];
      queue.push({ at: link.to, path: [...path, ...steps], lit: lit || link.led });
    }
  }
  return null;
}

/** Dove finisce il secondo capo di un pezzo preso dal vassoio; null se lì non si può posare. */
export function partnerOf(hole: Terminal, tool: Tool): Terminal | null {
  if (tool === 'red' || tool === 'black' || hole.startsWith('pin-')) return null;
  return shiftRow(hole, tool === 'led' ? 1 : 3);
}

/**
 * Quali tocchi mandare al pannello quando si lascia il mouse. `pending` è il primo capo già scelto:
 * il pannello unisce i tocchi a due a due, e ritoccare lo stesso punto lo annulla.
 */
export function picksFor(
  from: Terminal | 'tray',
  to: Terminal,
  tool: Tool,
  pending: Terminal | null,
): Terminal[] {
  if (from === 'tray') {
    if (tool === 'red' || tool === 'black') return [to];
    const other = partnerOf(to, tool);
    return other ? [to, other] : [];
  }
  // Un click è un tocco solo.
  if (from === to) return [from];
  if (pending === from) return [to];
  return pending ? [pending, from, to] : [from, to];
}
