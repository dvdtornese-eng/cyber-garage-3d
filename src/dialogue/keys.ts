// I tasti della finestra di dialogo, senza DOM: quale risposta ha il fuoco e quale si sceglie.

export type DialogueKey =
  /** Il fuoco passa su un'altra risposta. */
  | { kind: 'move'; index: number }
  /** Si sceglie la risposta. */
  | { kind: 'choose'; index: number };

/** `index`: la risposta col fuoco; `count`: quante sono. null se il tasto non riguarda le risposte. */
export function dialogueKey(index: number, count: number, key: string): DialogueKey | null {
  if (count < 1) return null;
  if (/^[1-9]$/.test(key)) {
    const chosen = Number(key) - 1;
    return chosen < count ? { kind: 'choose', index: chosen } : null;
  }
  switch (key) {
    case 'ArrowDown':
      return { kind: 'move', index: (index + 1) % count };
    case 'ArrowUp':
      return { kind: 'move', index: (index - 1 + count) % count };
    case 'Home':
      return { kind: 'move', index: 0 };
    case 'End':
      return { kind: 'move', index: count - 1 };
    case 'Enter':
    case ' ':
      return { kind: 'choose', index };
    default:
      return null;
  }
}
