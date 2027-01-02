// I piedi restano dove si posano. Sopra il movimento del modello: quando la suola tocca terra si segna il
// punto e la gamba ci arriva piegandosi; quando il movimento la alza si lascia andare senza scatto. Se il corpo
// si allontana (parte, si ferma, si gira sul posto) il piede fa un passetto invece di strisciare.
// L'aggancio segue `contact_update` di Motion-Matching, Daniel Holden, licenza MIT
// (https://github.com/orangeduck/Motion-Matching).

import { Vector3, type Object3D } from 'three';
import { reachFor } from './ik';

/** Metri sopra l'appoggio più basso: sotto il piede è a terra, sopra è di nuovo per aria. */
const DOWN = 0.028;
const UP = 0.036;
/** Quanto il movimento può allontanarsi dal punto segnato prima che il piede si sposti: da fermo e camminando. */
const DRIFT = { still: 0.07, moving: 0.2 };
const STEP = { seconds: 0.2, lift: 0.07 };
/** Secondi in cui si dimezza lo scarto lasciato da un aggancio. */
const HALF = 0.05;
/** Oltre questi metri in un fotogramma è un trasporto, non un passo. */
const JUMPED = 0.8;

interface Foot {
  thigh: Object3D;
  calf: Object3D;
  ankle: Object3D;
  ball: Object3D;
  floor: number;
  locked: boolean;
  lock: Vector3;
  offset: Vector3;
  from: Vector3;
  /** Secondi del passetto in corso; negativo: nessuno. */
  step: number;
}

export interface Feet {
  /**
   * Da chiamare dopo il movimento del modello. `planted` falso (per aria, seduti) lascia le gambe libere.
   * `down` riceve il punto di ogni piede che tocca terra: lo legge subito, non lo tiene.
   */
  update(delta: number, moving: boolean, planted: boolean, down?: (at: Vector3) => void): void;
}

/**
 * Le gambe di un corpo con le ossa thigh, calf, foot, ball (con _l e _r). `floors` è l'altezza, sopra la base del
 * corpo, a cui sta l'avampiede sinistro e destro quando è a terra. Null se il modello non ha queste ossa.
 */
export function createFeet(root: Object3D, floors: readonly number[]): Feet | null {
  const feet: Foot[] = [];
  for (const [i, side] of ['l', 'r'].entries()) {
    const bone = (name: string) => {
      let found: Object3D | undefined;
      root.traverse((node) => {
        if (!found && new RegExp(`^${name}[._]?${side}$`, 'i').test(node.name)) found = node;
      });
      return found;
    };
    const [thigh, calf, ankle, ball] = [bone('thigh'), bone('calf'), bone('foot'), bone('ball')];
    if (!thigh || !calf || !ankle || !ball) return null;
    feet.push({
      thigh,
      calf,
      ankle,
      ball,
      floor: floors[i] ?? 0,
      locked: false,
      lock: new Vector3(),
      offset: new Vector3(),
      from: new Vector3(),
      step: -1,
    });
  }
  const base = new Vector3();
  const before = new Vector3();
  const animated = new Vector3();
  const wanted = new Vector3();
  const target = new Vector3();
  let started = false;

  const free = () => {
    for (const foot of feet) {
      foot.locked = false;
      foot.step = -1;
      foot.offset.set(0, 0, 0);
    }
  };

  return {
    update(delta, moving, planted, down) {
      root.updateWorldMatrix(true, true);
      base.setFromMatrixPosition(root.matrixWorld);
      const jumped = started && Math.hypot(base.x - before.x, base.z - before.z) > JUMPED;
      before.copy(base);
      started = true;
      if (!planted || jumped) return free();
      const fade = Math.pow(0.5, delta / HALF);
      for (const [i, foot] of feet.entries()) {
        animated.setFromMatrixPosition(foot.ball.matrixWorld);
        const height = animated.y - base.y - foot.floor;
        const other = feet[1 - i]!;
        wanted.copy(animated);
        if (foot.step >= 0) {
          foot.step += delta;
          const t = Math.min(1, foot.step / STEP.seconds);
          const ease = t * t * (3 - 2 * t);
          wanted.x = foot.from.x + (animated.x - foot.from.x) * ease;
          wanted.z = foot.from.z + (animated.z - foot.from.z) * ease;
          wanted.y += Math.sin(Math.PI * t) * STEP.lift;
          if (t >= 1) {
            foot.step = -1;
            foot.locked = height < DOWN;
            foot.lock.copy(wanted);
            if (foot.locked) down?.(wanted);
          }
        } else if (foot.locked) {
          const drift = Math.hypot(foot.lock.x - animated.x, foot.lock.z - animated.z);
          // Un piede alla volta: il secondo aspetta che il primo sia quasi arrivato.
          const busy = other.step >= 0 && other.step < STEP.seconds * 0.6;
          if (height > UP) {
            foot.locked = false;
            foot.offset.set(foot.lock.x - animated.x, 0, foot.lock.z - animated.z);
            wanted.add(foot.offset);
          } else {
            wanted.x = foot.lock.x;
            wanted.z = foot.lock.z;
            if (drift > (moving ? DRIFT.moving : DRIFT.still) && !busy) {
              foot.locked = false;
              foot.step = 0;
              foot.from.copy(wanted);
            }
          }
        } else {
          foot.offset.multiplyScalar(fade);
          wanted.add(foot.offset);
          if (height < DOWN) {
            foot.locked = true;
            foot.lock.copy(wanted);
            foot.offset.set(0, 0, 0);
            if (moving) down?.(wanted);
          }
        }
        if (wanted.distanceToSquared(animated) < 1e-8) continue;
        target.setFromMatrixPosition(foot.ankle.matrixWorld).add(wanted).sub(animated);
        reachFor(foot.thigh, foot.calf, foot.ankle, target);
      }
    },
  };
}
