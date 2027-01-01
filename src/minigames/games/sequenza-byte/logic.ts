// La sequenza di BYTE: che cosa accendere e se la risposta è giusta.

/** Una sequenza senza tre luci uguali di fila. */
export function createSequence(length: number, pads: number, random: () => number): number[] {
  const sequence: number[] = [];
  while (sequence.length < length) {
    let pad = Math.floor(random() * pads);
    if (pad === sequence.at(-1) && pad === sequence.at(-2)) pad = (pad + 1) % pads;
    sequence.push(pad);
  }
  return sequence;
}

export type Press = 'next' | 'done' | 'wrong';

/** Il tasto numero `position` della risposta. */
export function judge(sequence: readonly number[], position: number, pad: number): Press {
  if (sequence[position] !== pad) return 'wrong';
  return position === sequence.length - 1 ? 'done' : 'next';
}
