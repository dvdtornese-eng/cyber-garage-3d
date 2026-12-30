// Movimento del braccio grande: prende la cassetta da una parte e la posa dall'altra, avanti e indietro.
// Le misure sono quelle di scripts/stanze/braccio.py e robotica.py.

import { MathUtils } from 'three';

export const UPPER = 0.95;
export const FORE = 0.9;
/** Altezza della spalla da terra. */
export const SHOULDER = 1.15;
/** Dal polso al centro della presa. */
export const GRIP = 0.34;
/** Distanza delle due posizioni di carico dal centro, e altezza del centro della cassetta. */
export const REACH = 1.25;
export const LOAD = 0.89;
const LIFT = 0.62;
/** Secondi per portare la cassetta da una parte all'altra. */
export const HALF = 8;

export interface ArmPose {
  /** Giro attorno alla base: 0 a est, -π a ovest passando dal davanti. */
  yaw: number;
  /** Angoli dei due segmenti rispetto all'orizzontale. */
  shoulder: number;
  elbow: number;
  /** Altezza del centro della presa. */
  height: number;
  held: boolean;
  /** Da che parte sta la cassetta quando è posata. */
  side: 0 | 1;
}

export const createPose = (): ArmPose => ({
  yaw: 0,
  shoulder: 0,
  elbow: 0,
  height: 0,
  held: false,
  side: 0,
});

/** Avanzamento morbido fra due istanti. */
const ease = (t: number, from: number, to: number): number => MathUtils.smootherstep(t, from, to);

export function poseAt(time: number, pose: ArmPose): ArmPose {
  const half = Math.floor(time / HALF) % 2;
  const t = time % HALF;
  const swing = ease(t, 2.7, 5.2);
  pose.yaw = -Math.PI * (half ? 1 - swing : swing);
  // Scende, stringe, sale; gira; scende, lascia, sale.
  const down = ease(t, 0.2, 1.3) - ease(t, 1.7, 2.8) + ease(t, 5.1, 6.2) - ease(t, 6.6, 7.7);
  pose.height = LOAD + LIFT * (1 - down);
  pose.held = t >= 1.5 && t < 6.4;
  pose.side = (t < 1.5 ? half : 1 - half) as 0 | 1;

  const y = pose.height + GRIP - SHOULDER;
  const span = Math.hypot(REACH, y);
  const base = Math.atan2(y, REACH);
  pose.shoulder = base + Math.acos((UPPER ** 2 + span ** 2 - FORE ** 2) / (2 * UPPER * span));
  pose.elbow = base - Math.acos((FORE ** 2 + span ** 2 - UPPER ** 2) / (2 * FORE * span));
  return pose;
}
