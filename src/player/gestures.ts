// I gesti che il resto del gioco chiede al corpo con `player:act`: il movimento del modello più, quando c'è un
// punto da toccare, la mano che ci arriva. Uno alla volta: l'ultimo chiesto vince.

import {
  LoopOnce,
  LoopRepeat,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type AnimationMixer,
  type Object3D,
} from 'three';
import { reachFor } from '../animation/ik';
import type { PlayerAct, PlayerActRequest } from '../contracts';

/** Il movimento di ogni gesto: il primo nome che il modello ha. */
const CLIPS: Record<PlayerAct, readonly string[]> = {
  reach: ['interact'],
  inspect: ['inspect', 'work'],
  type: ['type', 'work'],
  talk: ['talk'],
  wave: ['wave'],
  cheer: ['cheer'],
  surprised: ['surprised'],
};
/** Durano finché non si chiede di smettere. */
const HELD: readonly PlayerAct[] = ['inspect', 'type', 'talk'];
const FADE = { in: 0.18, out: 0.28 };
/** Secondi di un gesto senza movimento nel modello. */
const PLAIN = 1.1;
/** Il più a lungo che dura una mano che va a toccare: si aspetta lei per aprire. */
const REACH = 1.1;
/** A che punto di un gesto che si fa una volta la mano è arrivata. */
const CONTACT = 0.45;
/** Busto in avanti guardando da vicino, indietro per la sorpresa. */
const LEAN = { inspect: 0.22, surprised: -0.14 };

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

interface Running {
  request: PlayerActRequest;
  action: AnimationAction | undefined;
  /** Secondi dall'inizio e, quando ha cominciato a finire, dalla fine. */
  time: number;
  ending: number;
  length: number;
  called: boolean;
}

export interface Gestures {
  act(request: PlayerActRequest): void;
  rest(): void;
  /**
   * Prima del movimento: dà il peso al gesto, quanto `share` lascia (da seduti niente, il corpo resta sulla
   * sedia). Restituisce quanto, fra 0 e 1, prende il posto dello stare fermi.
   */
  before(delta: number, share: number): number;
  /** Dopo il movimento: le braccia e le mani. */
  after(): void;
  /** Quanto inclinare il busto per il gesto in corso. */
  readonly lean: number;
  /** Il punto da guardare, se il gesto ne ha uno. */
  readonly eyes: Vector3 | null;
}

export function createGestures(
  root: Object3D,
  mixer: AnimationMixer,
  animations: readonly AnimationClip[],
): Gestures {
  const actions = new Map<PlayerAct, AnimationAction>();
  for (const act of Object.keys(CLIPS) as PlayerAct[]) {
    const clip = CLIPS[act].map((name) => animations.find((c) => c.name === name)).find(Boolean);
    if (clip) actions.set(act, mixer.clipAction(clip));
  }
  const arms = (['l', 'r'] as const).map((side) => ({
    upper: root.getObjectByName(`upperarm_${side}`),
    lower: root.getObjectByName(`lowerarm_${side}`),
    hand: root.getObjectByName(`hand_${side}`),
  }));
  const chest = root.getObjectByName('spine_03');
  const point = new Vector3();
  const hand = new Vector3();
  const local = new Vector3();
  const eyes = new Vector3();
  let running: Running | null = null;
  /** Il gesto di prima, che sta sfumando. */
  let fading: { action: AnimationAction; weight: number } | null = null;
  let weight = 0;
  let lean = 0;
  let looking = false;

  const touch = (gesture: Running) => {
    if (gesture.called) return;
    gesture.called = true;
    gesture.request.contact?.();
  };
  /** Lascia il gesto in corso al suo posto nella dissolvenza; chi aspettava la mano la riceve. */
  const drop = () => {
    if (!running) return;
    const old = running;
    running = null;
    if (old.action && weight > 0) {
      if (fading && fading.action !== old.action) fading.action.stop();
      fading = { action: old.action, weight };
    } else old.action?.stop();
    weight = 0;
    touch(old);
  };

  /** Porta la mano più vicina verso `at`, di `amount` (0..1). */
  const stretch = (at: Vector3, amount: number, side: number) => {
    const arm = arms[side]!;
    if (amount <= 0 || !arm.upper || !arm.lower || !arm.hand) return;
    root.updateWorldMatrix(true, true);
    hand.setFromMatrixPosition(arm.hand.matrixWorld).lerp(at, amount);
    reachFor(arm.upper, arm.lower, arm.hand, hand);
  };

  return {
    act(request) {
      const action = actions.get(request.act);
      if (fading && fading.action === action) fading = null;
      drop();
      const held = HELD.includes(request.act);
      action
        ?.reset()
        .setLoop(held ? LoopRepeat : LoopOnce, Infinity)
        .setEffectiveWeight(0)
        .play();
      if (action) action.clampWhenFinished = !held;
      const natural = action?.getClip().duration ?? PLAIN;
      const length = held ? Infinity : Math.min(request.act === 'reach' ? REACH : 2.6, natural);
      // La mano si stringe nel tempo che ha: il movimento accelera, non si taglia.
      action?.setEffectiveTimeScale(request.act === 'reach' ? natural / length : 1);
      running = { request, action, time: 0, ending: -1, length, called: false };
    },
    rest() {
      if (!running) return;
      if (running.ending < 0) running.ending = 0;
      touch(running);
    },
    before(delta, share) {
      looking = false;
      lean = 0;
      if (fading) {
        fading.weight -= delta / FADE.out;
        if (fading.weight <= 0) {
          fading.action.stop();
          fading = null;
        } else fading.action.setEffectiveWeight(fading.weight * share);
      }
      weight = 0;
      if (running) {
        const gesture = running;
        gesture.time += delta;
        if (gesture.ending >= 0) gesture.ending += delta;
        else if (gesture.time >= gesture.length - FADE.out) gesture.ending = 0;
        const out = gesture.ending < 0 ? 1 : 1 - gesture.ending / FADE.out;
        weight = ease(gesture.time / FADE.in) * ease(out);
        gesture.action?.setEffectiveWeight(weight * share);
        const { act, at } = gesture.request;
        const moment = Number.isFinite(gesture.length) ? gesture.length * CONTACT : FADE.in * 2;
        if (gesture.time >= moment) touch(gesture);
        if (at) {
          eyes.set(...at);
          looking = true;
        }
        lean = (act === 'inspect' ? LEAN.inspect : act === 'surprised' ? LEAN.surprised : 0) * weight;
        if (out <= 0) {
          gesture.action?.stop();
          running = null;
          weight = 0;
          touch(gesture);
        }
      }
      return Math.max(weight, fading?.weight ?? 0) * share;
    },
    after() {
      if (!running) return;
      const { request, time, ending, length, action } = running;
      if (request.act === 'reach' && request.at) {
        // Va sul punto, ci resta un attimo e torna.
        const reached = length * CONTACT;
        const amount =
          time < reached ? ease(time / reached) : ease(1 - (time - reached - 0.12) / (reached * 0.9));
        point.set(...request.at);
        root.updateWorldMatrix(true, false);
        stretch(point, amount, root.worldToLocal(local.copy(point)).x > 0.12 ? 0 : 1);
      } else if (request.act === 'surprised' && !action && chest) {
        // Senza movimento nel modello: le due mani salgono davanti al petto.
        const amount = ease(time / 0.16) * ease(ending < 0 ? 1 : 1 - ending / FADE.out);
        for (const side of [0, 1]) {
          root.updateWorldMatrix(true, true);
          root.worldToLocal(local.setFromMatrixPosition(chest.matrixWorld));
          local.x += side === 0 ? 0.24 : -0.24;
          local.y += 0.02;
          local.z += 0.3;
          stretch(root.localToWorld(point.copy(local)), amount, side);
        }
      }
    },
    get lean() {
      return lean;
    },
    get eyes() {
      return looking ? eyes : null;
    },
  };
}
