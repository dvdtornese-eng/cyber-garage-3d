// Ciò che il banco 3D mostra e le richieste che manda al pannello. Non decide nulla: disegna lo stato.

export type Hole = string;
export type Terminal = Hole | 'pin-uscita' | 'pin-massa';
export type Tool = 'led' | 'resistor' | 'red' | 'black';

export interface BenchState {
  breadboard: boolean;
  led: { anode: Hole; cathode: Hole } | null;
  resistor: { a: Hole; b: Hole; ohms: number } | null;
  redWire: readonly [Terminal, Terminal] | null;
  blackWire: readonly [Terminal, Terminal] | null;
  powered: boolean;
}

export type Brightness = 'off' | 'dim' | 'on';

export interface BenchIntents {
  pickTerminal(terminal: Terminal): void;
  switchPower(): void;
  chooseTool(tool: Tool, ohms?: number): void;
}
