// Dove suona ogni fondo d'ambiente. La chiave è l'area, oppure «area/stanza».
import { layout } from '../content/areas/campus';
import type { Condition, Id, Vec3 } from '../contracts';

export interface Bed {
  sound: Id;
  gain: number;
  /** Sorgente in un punto del mondo: piena entro `near` metri, muta oltre `far`. */
  at?: readonly [x: number, z: number];
  near?: number;
  far?: number;
  /** Suona solo quando è vera. */
  when?: Condition;
  /** Quanta musica toglie quando si è vicini, da 0 a 1: due brani insieme non si capiscono. */
  quiets?: number;
}

export const AMBIENCE: Readonly<Record<string, readonly Bed[]>> = {
  campus: [
    { sound: 'ambience-birds', gain: 0.7 },
    { sound: 'ambience-water', gain: 1, at: layout.fountain, near: 3.5, far: 16 },
    // La radio di Tullio, dopo che si è ritrovata la sua stazione.
    {
      sound: 'ambience-radio',
      gain: 1,
      at: layout.secrets.radio,
      near: 2,
      far: 13,
      when: { kind: 'minigame-done', minigameId: 'radio-tuner' },
      quiets: 0.75,
    },
  ],
  garage: [{ sound: 'ambience-room', gain: 0.8 }],
  // La stanza delle idee è più raccolta.
  'garage/ideas': [{ sound: 'ambience-room', gain: 0.45 }],
};

export function bedsFor(areaId: Id, roomId: Id | null): readonly Bed[] {
  return (roomId === null ? undefined : AMBIENCE[`${areaId}/${roomId}`]) ?? AMBIENCE[areaId] ?? [];
}

/** Volume di un fondo da dove si trova il giocatore. */
export function bedLevel(bed: Bed, position: Vec3 | null): number {
  if (!bed.at) return bed.gain;
  if (!position) return 0;
  const { near = 2, far = 12 } = bed;
  const distance = Math.hypot(position[0] - bed.at[0], position[2] - bed.at[1]);
  const closeness = Math.min(1, Math.max(0, (far - distance) / (far - near)));
  return bed.gain * closeness * closeness;
}
