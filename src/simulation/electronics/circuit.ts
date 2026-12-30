// Circuito didattico: una sorgente, un LED, una resistenza e i fili. Puro e deterministico.
// Semplificazioni volute: tensione fissa, caduta fissa sul LED, niente tempo né calore.

export const BREADBOARD_ROWS = 10;
export const BREADBOARD_COLUMNS = 'abcdefghij';
export const SOURCE_VOLTS = 3.3;
export const LED_VOLTS = 2;
export const MAX_MILLIAMPS = 20;
export const MIN_MILLIAMPS = 1;

/** Foro della breadboard (colonna a–j e riga, per esempio "c5") oppure piedino della scheda. */
export type Terminal = string;
export type Led = { readonly anode: string; readonly cathode: string };
export type Resistor = { readonly a: string; readonly b: string; readonly ohms: number };

export type Circuit = {
  readonly led: Led | null;
  readonly resistor: Resistor | null;
  readonly wires: readonly (readonly string[])[];
  readonly powered: boolean;
};

export type CircuitStatus = 'ok' | 'open' | 'reversed' | 'led-shorted' | 'short' | 'overcurrent' | 'dim';

export type CircuitResult = {
  status: CircuitStatus;
  milliamps: number;
  brightness: 'off' | 'dim' | 'on';
};

export const PINS = ['pin-uscita', 'pin-massa'] as const;

export function isHole(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^[a-j]([1-9]\d?)$/.exec(value);
  return match !== null && Number(match[1]) <= BREADBOARD_ROWS;
}

export function isTerminal(value: unknown): value is Terminal {
  return (PINS as readonly unknown[]).includes(value) || isHole(value);
}

/** Punto elettrico di un terminale: i cinque fori di mezza riga sono uniti tra loro. */
export function nodeOf(terminal: Terminal): string {
  if (!isHole(terminal)) return terminal;
  const side = terminal[0]! <= 'e' ? 'sinistra' : 'destra';
  return `${side}-${terminal.slice(1)}`;
}

export function simulate(circuit: Circuit): CircuitResult {
  const parent = new Map<string, string>();
  const root = (terminal: Terminal): string => {
    let node = nodeOf(terminal);
    while (parent.has(node)) node = parent.get(node)!;
    return node;
  };
  for (const [from, to] of circuit.wires) {
    const a = root(from!);
    const b = root(to!);
    if (a !== b) parent.set(a, b);
  }

  const source = root('pin-uscita');
  const ground = root('pin-massa');
  if (source === ground) return off('short');

  const { led, resistor } = circuit;
  if (!led) return off('open');

  // Con una sola resistenza la distanza tra due punti è 0, il suo valore, oppure infinita.
  const distance = (x: string, y: string): number => {
    if (x === y) return 0;
    if (!resistor) return Infinity;
    const a = root(resistor.a);
    const b = root(resistor.b);
    return (x === a && y === b) || (x === b && y === a) ? resistor.ohms : Infinity;
  };
  const anode = root(led.anode);
  const cathode = root(led.cathode);
  if (anode === cathode) return off('led-shorted');

  // Ohm sul percorso uscita → anodo, catodo → massa; null se non si chiude.
  const path = (first: string, second: string): number | null => {
    const before = distance(source, first);
    const after = distance(second, ground);
    // La stessa resistenza non si può attraversare due volte.
    if (!Number.isFinite(before + after) || (before > 0 && after > 0)) return null;
    return before + after;
  };

  const ohms = path(anode, cathode);
  if (ohms === null) return off(path(cathode, anode) === null ? 'open' : 'reversed');
  if (ohms === 0) return off('overcurrent');

  const milliamps = ((SOURCE_VOLTS - LED_VOLTS) / ohms) * 1000;
  if (milliamps > MAX_MILLIAMPS) return off('overcurrent');
  const status = milliamps < MIN_MILLIAMPS ? 'dim' : 'ok';
  if (!circuit.powered) return { status, milliamps: 0, brightness: 'off' };
  return { status, milliamps, brightness: status === 'ok' ? 'on' : 'dim' };
}

function off(status: CircuitStatus): CircuitResult {
  return { status, milliamps: 0, brightness: 'off' };
}
