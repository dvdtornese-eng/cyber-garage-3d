// Il passo giusto: un'animazione di cammino deve andare alla velocità a cui il corpo si sposta,
// altrimenti i piedi scivolano. La velocità naturale si misura sul modello, così vale anche per i nuovi.

import { AnimationMixer, Vector3, type AnimationClip, type Object3D } from 'three';

const SAMPLES = 90;
/** Un piede è a terra finché sta così vicino al suo punto più basso, in metri. */
const CONTACT = 0.015;
/** Sotto, l'appoggio non dice niente (i piedi delle mascotte vanno avanti e indietro). */
const MEANINGFUL = 0.3;
const SCALE = { min: 0.5, max: 2.2 };

/** I due piedi: «foot.l» (che il caricatore rende «footl») oppure «foot_l». */
export function footBones(root: Object3D): Object3D[] {
  const feet: Object3D[] = [];
  root.traverse((node) => {
    if (/^foot[._]?[lr]$/i.test(node.name)) feet.push(node);
  });
  return feet;
}

/** Ciò che tocca terra: l'avampiede (ball_l, ball_r) se il modello lo ha, altrimenti il piede. */
export function soleBones(root: Object3D): Object3D[] {
  const balls: Object3D[] = [];
  root.traverse((node) => {
    if (/^ball[._]?[lr]$/i.test(node.name)) balls.push(node);
  });
  return balls.length === 2 ? balls : footBones(root);
}

/**
 * Metri al secondo coperti dal corpo quando l'animazione va a velocità 1: quanto il piede d'appoggio
 * arretra rispetto al modello. 0 se il modello non ha piedi riconoscibili o l'animazione non li muove.
 */
export function gaitSpeed(
  root: Object3D,
  clip: AnimationClip,
  /** Una piega del corpo applicata sopra l'animazione: accovacciati il passo è diverso. */
  pose?: { apply(): void; restore(): void },
): number {
  const feet = soleBones(root);
  if (feet.length !== 2 || clip.duration <= 0) return 0;

  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  const samples = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    pose?.restore();
    mixer.setTime((clip.duration * i) / SAMPLES);
    pose?.apply();
    root.updateMatrixWorld(true);
    return feet.map((foot) => root.worldToLocal(foot.getWorldPosition(new Vector3())));
  });
  pose?.restore();
  mixer.stopAllAction();
  mixer.uncacheRoot(root);

  const step = clip.duration / SAMPLES;
  const backwards: number[] = [];
  let stride = 0;
  for (const foot of [0, 1]) {
    const floor = Math.min(...samples.map((s) => s[foot]!.y));
    for (let i = 0; i < SAMPLES; i++) {
      const [now, next] = [samples[i]![foot]!, samples[i + 1]![foot]!];
      if (now.y > floor + CONTACT || next.y > floor + CONTACT) continue;
      backwards.push((now.z - next.z) / step);
    }
  }
  for (const [left, right] of samples) stride = Math.max(stride, Math.abs(left!.z - right!.z));
  // La mediana: i momenti in cui il piede si posa o si stacca non spostano la misura.
  backwards.sort((a, b) => a - b);
  const planted = backwards[Math.floor(backwards.length / 2)] ?? 0;
  // Di riserva: un giro di passi copre due volte la massima distanza fra i piedi.
  return planted > MEANINGFUL ? planted : (2 * stride) / clip.duration;
}

/**
 * In che punto del giro (0..1) il primo piede è più avanti del secondo. Due andature si possono mescolare senza
 * che le gambe si incrocino solo se vanno allineate su questo punto.
 */
export function gaitLead(root: Object3D, clip: AnimationClip): number {
  const feet = footBones(root);
  if (feet.length !== 2 || clip.duration <= 0) return 0;
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  const at = new Vector3();
  let best = -Infinity;
  let lead = 0;
  for (let i = 0; i < SAMPLES; i++) {
    mixer.setTime((clip.duration * i) / SAMPLES);
    root.updateMatrixWorld(true);
    const [left, right] = feet.map((foot) => root.worldToLocal(foot.getWorldPosition(at)).z);
    if (left! - right! > best) {
      best = left! - right!;
      lead = i / SAMPLES;
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  return lead;
}

/** Quanto accelerare l'animazione perché segua chi si muove a `speed` m/s. */
export const gaitScale = (speed: number, natural: number): number =>
  natural > 0 ? Math.min(SCALE.max, Math.max(SCALE.min, speed / natural)) : 1;
