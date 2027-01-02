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

/** Dove stanno le due suole in `SAMPLES` momenti del giro. Null senza piedi riconoscibili. */
function soles(
  root: Object3D,
  clip: AnimationClip,
  pose?: { apply(): void; restore(): void },
): Vector3[][] | null {
  const feet = soleBones(root);
  if (feet.length !== 2 || clip.duration <= 0) return null;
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
  return samples;
}

/** A che altezza, sopra la base del corpo, sta ogni suola quando è a terra nei movimenti detti. */
export function gaitFloors(root: Object3D, clips: readonly AnimationClip[], names: string[]): number[] {
  const floors = [Infinity, Infinity];
  for (const clip of clips) {
    if (!names.includes(clip.name)) continue;
    for (const pair of soles(root, clip) ?? [])
      for (const foot of [0, 1]) floors[foot] = Math.min(floors[foot]!, pair[foot]!.y);
  }
  return floors.map((floor) => (floor === Infinity ? 0 : floor));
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
  const samples = soles(root, clip, pose);
  if (!samples) return 0;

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
 * Il giro legato alla strada: a che punto deve arrivare il passo dopo `metres` metri percorsi. Il piede a terra
 * resta fermo anche se nel movimento non arretra sempre alla stessa velocità, e segue chi rallenta o si scansa.
 */
export function gaitTrack(
  root: Object3D,
  clip: AnimationClip,
): ((phase: number, metres: number) => number) | null {
  const samples = soles(root, clip);
  if (!samples) return null;
  const floors = [0, 1].map((foot) => Math.min(...samples.map((s) => s[foot]!.y)));
  // Quanto arretra, in ogni tratto, il piede che sta a terra (se ce ne sono due, quello che spinge di più).
  const planted = Array.from({ length: SAMPLES }, (_, i) => {
    let most: number | null = null;
    for (const foot of [0, 1]) {
      const [now, next] = [samples[i]![foot]!, samples[i + 1]![foot]!];
      if (Math.max(now.y, next.y) > floors[foot]! + CONTACT) continue;
      most = Math.max(most ?? -Infinity, now.z - next.z);
    }
    return most;
  });
  const known = planted.filter((value) => value !== null && value > 0).sort((a, b) => a! - b!);
  const usual = known[Math.floor(known.length / 2)];
  if (!usual) return null;
  /** La strada fatta all'inizio di ogni tratto; in volo, o se il piede si posa, vale il passo solito. */
  const road = [0];
  for (const value of planted) road.push(road.at(-1)! + Math.max(usual / 4, value ?? usual));
  const round = road[SAMPLES]!;
  return (phase, metres) => {
    const at = (((phase % 1) + 1) % 1) * SAMPLES;
    const i = Math.floor(at);
    const walked = road[i]! + (road[i + 1]! - road[i]!) * (at - i) + metres;
    const left = walked % round;
    let low = 0;
    let high = SAMPLES;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (road[middle]! <= left) low = middle;
      else high = middle;
    }
    return (low + (left - road[low]!) / (road[low + 1]! - road[low]!)) / SAMPLES;
  };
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
