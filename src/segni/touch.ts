// La risposta di un segno al mouse e al dito: uno scatto piccolo (con il movimento ridotto, solo un cambio di colore).
// Nessuna grafica: si prova senza Three.js.

import type { Feedback, Id, Vec3 } from '../contracts';

/** Quanto dura la risposta, in secondi. Parte già al massimo: si vede dal primo fotogramma. */
export const TWITCH = 0.18;
const GROW = 0.22;
const STRENGTH = 0.2;

/** Chi è stato premuto e con che cosa. Resta in questo modulo: l'evento comune porta solo dove e quanto. */
export interface Press {
  kind: 'mouse' | 'touch';
  target: { interactableId: Id | null; npcId: Id | null };
}

/** Un riquadro sullo schermo che appartiene a un segno: la spilla, oppure la cosa sotto di lei. */
export interface HitBox {
  /** La chiave del segno: `i:<postazione>` o `n:<persona>`. */
  key: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Il punto del mondo da dare a chi ascolta. */
  at: Vec3;
}

/** Fra i riquadri che contengono il punto, quello col centro più vicino. */
export function hitSign(x: number, y: number, boxes: readonly HitBox[]): HitBox | null {
  let best: HitBox | null = null;
  let near = Infinity;
  for (const box of boxes) {
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
    const d = Math.hypot(x - (box.left + box.right) / 2, y - (box.top + box.bottom) / 2);
    if (d < near) {
      near = d;
      best = box;
    }
  }
  return best;
}

export function createTouch(emit: (type: 'feedback:touch', feedback: Feedback) => void) {
  let key: string | null = null;
  let age = 0;

  const poke = (next: string) => {
    key = next;
    age = 0;
  };

  return {
    /** Messo a fuoco: il segno risponde, ma non è un comando e non si annuncia. */
    poke,
    /** Premuto con il mouse o col dito: il segno risponde e lo si annuncia. */
    press(pointerType: string, hit: HitBox | null): Press | null {
      if (!hit) return null;
      poke(hit.key);
      emit('feedback:touch', { at: hit.at, strength: STRENGTH });
      const id = hit.key.slice(2);
      const person = hit.key.startsWith('n:');
      return {
        kind: pointerType === 'touch' ? 'touch' : 'mouse',
        target: { interactableId: person ? null : id, npcId: person ? id : null },
      };
    },
    /** Di quanto ingrandire il segno in questo fotogramma. */
    scale(sign: string, still: boolean): number {
      return sign === key && !still ? 1 + GROW * (1 - age / TWITCH) : 1;
    },
    /** Con il movimento ridotto: vero finché il segno va colorato. */
    tinted(sign: string, still: boolean): boolean {
      return still && sign === key;
    },
    /** Dopo aver disegnato il fotogramma. */
    step(delta: number): void {
      if (key === null) return;
      age += delta;
      if (age >= TWITCH) key = null;
    },
  };
}
