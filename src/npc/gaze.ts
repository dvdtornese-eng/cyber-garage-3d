// Lo sguardo di chi parla: collo, testa e occhi si girano verso chi ascolta, con un cenno all'inizio.
// Si somma al movimento in corso: si rimette tutto a posto prima di aggiornarlo di nuovo.

import { Quaternion, Vector3, type Object3D } from 'three';

/** Quanto ci si può girare rispetto al busto, in radianti. */
const YAW = 1.25;
const PITCH = 0.4;
/** Quanto possono spostarsi ancora gli occhi. */
const EYE = 0.35;
/** La parte del giro che fa il collo. */
const NECK = 0.4;
/** Secondi per voltarsi e per tornare. */
const EASE = 0.35;
/** Quanto in fretta si volta la testa, in radianti al secondo: mai di scatto. */
const SPEED = 3.5;
/** Chi va oltre le spalle si lascia perdere, e si riprende solo quando torna ben di lato. */
const BEHIND = { lose: 2.2, find: 1.9 };
const NOD = { seconds: 0.6, angle: 0.17 };
const BONES = ['neck_01', 'head', 'eye_l', 'eye_r'] as const;

const world = new Quaternion();
const parent = new Quaternion();
const step = new Quaternion();
const full = new Quaternion();
const facing = new Vector3();
const current = new Vector3();
const wanted = new Vector3();
const from = new Vector3();

export interface Gaze {
  /** Prima di aggiornare il movimento. */
  restore(): void;
  /**
   * Dopo il movimento. `target`: dove guardare, o null per tornare al movimento. `down` e `left`: quanto un
   * gesto muove la testa, che resta anche mentre si guarda qualcuno (un cenno di sì si vede lo stesso).
   */
  apply(delta: number, target: Readonly<Vector3> | null, down?: number, left?: number): void;
}

interface Part {
  bone: Object3D;
  /** La direzione «avanti» nelle coordinate dell'osso. */
  axis: Vector3;
  saved: Quaternion;
}

/** Gira l'osso di `amount` verso `want`, senza superare `limit` radianti. */
function turn({ bone, axis }: Part, want: Vector3, amount: number, limit: number): void {
  bone.getWorldQuaternion(world);
  current.copy(axis).applyQuaternion(world);
  full.setFromUnitVectors(current, want);
  const angle = step.identity().angleTo(full);
  if (angle < 1e-4) return;
  step.slerp(full, Math.min(amount, limit / angle));
  bone.parent!.getWorldQuaternion(parent);
  bone.quaternion.premultiply(world.copy(parent).invert().multiply(step).multiply(parent));
}

/** Si crea con il corpo ancora nella posa di partenza. Null se mancano le ossa. */
export function createGaze(root: Object3D): Gaze | null {
  const forward = new Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new Quaternion()));
  const parts = BONES.map((name): Part | null => {
    const bone = root.getObjectByName(name);
    if (!bone) return null;
    const axis = forward.clone().applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert());
    return { bone, axis, saved: new Quaternion() };
  });
  const [neck, head, ...eyes] = parts;
  if (!head) return null;
  const all = parts.filter((part) => part !== null);
  const looked = new Vector3();
  let weight = 0;
  let since = 0;
  let asked = false;
  let applied = false;
  /** Da che parte è girata la testa ora, rispetto al busto. */
  let turned = 0;
  let raised = 0;
  let behind = false;
  const toward = (from: number, to: number, most: number) =>
    from + Math.min(most, Math.max(-most, to - from));
  return {
    restore() {
      if (!applied) return;
      for (const { bone, saved } of all) bone.quaternion.copy(saved);
      applied = false;
    },
    apply(delta, target, down = 0, left = 0) {
      if (target) {
        if (!asked) since = 0;
        looked.copy(target);
      }
      asked = target !== null;
      since += delta;
      weight = Math.min(1, Math.max(0, weight + (asked ? delta : -delta) / EASE));
      if (weight === 0) return;
      for (const { bone, saved } of all) saved.copy(bone.quaternion);
      applied = true;

      head.bone.getWorldPosition(from);
      wanted.subVectors(looked, from).normalize();
      facing.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(world));
      const body = Math.atan2(facing.x, facing.z);
      const around = Math.atan2(wanted.x, wanted.z) - body;
      const off = Math.atan2(Math.sin(around), Math.cos(around));
      behind = Math.abs(off) > (behind ? BEHIND.find : BEHIND.lose);
      const yawTo = behind ? 0 : Math.min(YAW, Math.max(-YAW, off));
      const pitchTo = behind ? 0 : Math.min(PITCH, Math.max(-PITCH, Math.asin(wanted.y)));
      // Chi comincia a guardare parte già nella direzione giusta: ci pensa il peso a portarcelo piano.
      const fresh = weight <= delta / EASE;
      turned = fresh ? yawTo : toward(turned, yawTo, SPEED * delta);
      raised = fresh ? pitchTo : toward(raised, pitchTo, SPEED * delta);
      const nod = asked && since < NOD.seconds ? NOD.angle * Math.sin((Math.PI * since) / NOD.seconds) : 0;
      const yaw = body + turned + left;
      const pitch = raised - nod - down;
      wanted.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      if (neck) turn(neck, wanted, weight * NECK, Math.PI);
      turn(head, wanted, weight, Math.PI);
      for (const eye of eyes) {
        if (!eye || behind) continue;
        eye.bone.getWorldPosition(from);
        wanted.subVectors(looked, from).normalize();
        turn(eye, wanted, weight, EYE);
      }
    },
  };
}
