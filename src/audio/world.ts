// I suoni che nascono in un punto del mondo: voci, tocchi, porte. A destra o a sinistra secondo la telecamera, più
// piani con la distanza, smorzati dietro un muro. Pochi insieme: vincono i più vicini.

import type { Vec3 } from '../contracts/common';
import type { WorldSound } from '../contracts/audio';
import type { Collider } from '../contracts/world';

/** Metri oltre i quali non si sente più, se chi suona non dice altro: una voce normale. */
export const REACH = 9;
/** Quanti suoni nel mondo insieme. */
export const LIMIT = 4;
const FADE = 0.03;
/** Fin qui il suono è pieno. */
const NEAR = 1.5;
const BEHIND_WALL = 0.4;

/** 1 vicino, 0 alla portata: cala con dolcezza. */
export function loudness(distance: number, reach: number): number {
  if (distance >= reach) return 0;
  const far = Math.max(0, distance - NEAR) / Math.max(0.1, reach - NEAR);
  return (1 - far) ** 2;
}

/** true se fra i due punti (sul piano) c'è un muro. */
export function walled(colliders: readonly Collider[], from: Vec3, to: Vec3): boolean {
  return colliders.some((wall) => {
    if (!wall.wall || wall.kind !== 'box') return false;
    const turn = wall.rotation ?? 0;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    /** Un punto visto dal muro. */
    const local = ([x, , z]: Vec3) => {
      const dx = x - wall.center[0];
      const dz = z - wall.center[1];
      return [dx * cos - dz * sin, dx * sin + dz * cos] as const;
    };
    const a = local(from);
    const b = local(to);
    let enter = 0;
    let leave = 1;
    for (const axis of [0, 1] as const) {
      const half = wall.size[axis] / 2;
      const way = b[axis] - a[axis];
      if (way === 0) {
        if (Math.abs(a[axis]) > half) return false;
        continue;
      }
      const one = (-half - a[axis]) / way;
      const two = (half - a[axis]) / way;
      enter = Math.max(enter, Math.min(one, two));
      leave = Math.min(leave, Math.max(one, two));
    }
    return enter < leave;
  });
}

export interface Ears {
  /** Dove sta chi ascolta, e la sua destra sul piano (x, z). */
  position(): Vec3 | null;
  right(): readonly [number, number] | null;
  walls(): readonly Collider[];
}

interface Playing {
  sound: WorldSound;
  source: AudioBufferSourceNode;
  gain: GainNode;
  side: StereoPannerNode | null;
  at: Vec3;
  level: number;
  pan: number;
  volume: number;
  distance: number;
  over: boolean;
}

export function createWorldSounds(ears: Ears) {
  const playing = new Set<Playing>();

  /** Volume, lato e distanza di un suono in quel punto. */
  function place(at: Vec3, reach: number) {
    const here = ears.position();
    if (!here) return { level: 1, pan: 0, distance: 0 };
    const dx = at[0] - here[0];
    const dz = at[2] - here[2];
    const distance = Math.hypot(dx, dz);
    const right = ears.right();
    const pan = right && distance > 0.2 ? ((dx * right[0] + dz * right[1]) / distance) * 0.8 : 0;
    const muffle = walled(ears.walls(), here, at) ? BEHIND_WALL : 1;
    return { level: loudness(distance, reach) * muffle, pan, distance };
  }

  function finish(voice: Playing, context: BaseAudioContext, fade: boolean): void {
    if (voice.over) return;
    voice.over = true;
    playing.delete(voice);
    const done = () => {
      voice.source.disconnect();
      voice.gain.disconnect();
      voice.side?.disconnect();
    };
    if (fade) {
      voice.gain.gain.setTargetAtTime(0, context.currentTime, FADE / 3);
      voice.source.onended = done;
      voice.source.stop(context.currentTime + FADE);
    } else done();
    voice.sound.ended?.(true);
  }

  return {
    /**
     * Suona i campioni già pronti su `output`, con `volume` a piena vicinanza. Se è lontano o non c'è posto chiama
     * `ended(false)` e basta.
     */
    play(context: AudioContext, output: AudioNode, sound: WorldSound, buffer: AudioBuffer, volume = 1): void {
      const at = (typeof sound.at === 'function' ? sound.at() : sound.at) ?? null;
      const reach = sound.reach ?? REACH;
      const spot = at && place(at, reach);
      if (!at || !spot || spot.level <= 0) return sound.ended?.(false);
      if (playing.size >= LIMIT) {
        const farthest = [...playing].reduce((a, b) => (b.distance > a.distance ? b : a));
        if (spot.distance >= farthest.distance) return sound.ended?.(false);
        finish(farthest, context, true);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      const side = context.createStereoPanner?.() ?? null;
      source.buffer = buffer;
      const start = context.currentTime;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(spot.level * volume, start + FADE);
      source.connect(gain);
      if (side) {
        side.pan.value = spot.pan;
        gain.connect(side);
        side.connect(output);
      } else gain.connect(output);
      const voice: Playing = { sound, source, gain, side, at, ...spot, volume, over: false };
      playing.add(voice);
      source.onended = () => finish(voice, context, false);
      source.start();
      sound.started?.({
        get time() {
          return Math.max(0, Math.min(buffer.duration, context.currentTime - start));
        },
        duration: buffer.duration,
        stop: () => finish(voice, context, true),
      });
    },
    /** A ogni fotogramma: chi parla cammina, chi ascolta si gira. */
    update(context: AudioContext): void {
      for (const voice of playing) {
        const now = typeof voice.sound.at === 'function' ? voice.sound.at() : voice.sound.at;
        if (now) voice.at = now;
        const { level, pan, distance } = place(voice.at, voice.sound.reach ?? REACH);
        voice.distance = distance;
        // Solo quando cambia davvero, per non riempire l'orologio audio di comandi.
        if (Math.abs(level - voice.level) > 0.02) {
          voice.level = level;
          voice.gain.gain.setTargetAtTime(level * voice.volume, context.currentTime, 0.08);
        }
        if (voice.side && Math.abs(pan - voice.pan) > 0.02) {
          voice.pan = pan;
          voice.side.pan.setTargetAtTime(pan, context.currentTime, 0.08);
        }
      }
    },
    stop(context: AudioContext): void {
      for (const voice of [...playing]) finish(voice, context, true);
    },
    get count(): number {
      return playing.size;
    },
  };
}

const TAP_RATE = 24000;
const TAP_SECONDS = 0.09;
/** Il suono del tocco: una nota breve e morbida, fatta in codice. */
export function tapSamples(): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(TAP_RATE * TAP_SECONDS));
  for (let i = 0; i < samples.length; i++) {
    const t = i / TAP_RATE;
    const rise = Math.min(1, t / 0.004);
    const fall = Math.exp(-t / 0.022) * (1 - i / samples.length);
    samples[i] =
      0.35 * rise * fall * (Math.sin(2 * Math.PI * 660 * t) + 0.4 * Math.sin(2 * Math.PI * 990 * t));
  }
  return samples;
}
export const TAP_SOURCE = { samples: tapSamples(), rate: TAP_RATE };
