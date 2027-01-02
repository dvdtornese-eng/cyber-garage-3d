// Battute: varianti che non si ripetono e una coda che non si accavalla. Funzioni pure, senza browser.

/**
 * La variante da dire fra `count` possibili, diversa da `last` (-1 se non ce n'è una precedente).
 * `pick(n)` dà un numero da 0 a n-1: in gioco è casuale, nelle prove è fisso.
 */
export function nextVariant(count: number, last: number, pick: (n: number) => number): number {
  if (count <= 1) return 0;
  const index = pick(count - 1);
  // Si salta la variante appena detta: con due varianti se ne alterna sempre una.
  return last >= 0 && index >= last ? index + 1 : index;
}

export interface Line {
  /** Chiave della battuta, per sapere che cosa si dice. */
  key: string;
  /** Chi la dice. */
  speaker: string;
}

/**
 * Una battuta alla volta. Le altre aspettano in coda, fino a `max`; oltre si scartano.
 * Un dialogo interrompe tutto: la sua battuta parte subito.
 */
export class SpeechQueue<T extends Line = Line> {
  private active: T | null = null;
  private waiting: T[] = [];

  constructor(
    private readonly start: (line: T) => void,
    private readonly stop: () => void,
    private readonly max = 2,
  ) {}

  /** Dice la battuta o la mette in coda. Falso se la coda è piena e la battuta si scarta. */
  push(line: T): boolean {
    if (!this.active) {
      this.active = line;
      this.start(line);
      return true;
    }
    if (this.waiting.length >= this.max) return false;
    this.waiting.push(line);
    return true;
  }

  /** La battuta in corso è finita: parte la successiva, se c'è. */
  done(): void {
    this.active = this.waiting.shift() ?? null;
    if (this.active) this.start(this.active);
  }

  /** Ferma tutto e dice questa battuta subito. */
  interrupt(line: T): void {
    this.waiting = [];
    if (this.active) this.stop();
    this.active = line;
    this.start(line);
  }

  /** Ferma e svuota la coda. */
  clear(): void {
    this.waiting = [];
    if (this.active) {
      this.active = null;
      this.stop();
    }
  }

  get busy(): boolean {
    return this.active !== null;
  }

  get pending(): number {
    return this.waiting.length;
  }
}
