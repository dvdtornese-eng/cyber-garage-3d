// Ciò che si muove resta in vista anche agli estremi dei comandi: se uscirebbe dallo schermo o finirebbe dietro
// le scritte, la scena si rimpicciolisce e scorre in su o in giù, solo quanto serve. La camera non si muove.
// Lo usano più giochi: il suo posto giusto è il guscio.

import * as THREE from 'three';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Shift {
  /** 1: la scena com'è. */
  scale: number;
  /** Di quanti pixel scende. */
  lift: number;
}

const MARGIN = 6;
const LEAST = 0.4;
/** Le scritte che coprono la scena: la barra del livello, i conti e i tasti del gioco. */
const WORDS = '.mg-bar, .mg-aside, .mg-pad, .mg-corner, .ly-count, .tf-score, .ul-hud > *';

/** I punti del mondo come li vede la camera: x e y da -1 a 1. */
export function onScreen(camera: THREE.PerspectiveCamera, world: readonly THREE.Vector3[]): THREE.Vector3[] {
  camera.updateMatrixWorld();
  return world.map((point) => point.clone().project(camera));
}

/**
 * La scala più grande, e lo spostamento più piccolo, con cui tutti i `points` (visti dalla camera) stanno
 * nella `region` di una tela `width` × `height` senza finire sotto uno degli `obstacles`.
 */
export function fitInView(
  points: readonly THREE.Vector3[],
  width: number,
  height: number,
  region: Rect,
  obstacles: readonly Rect[],
): Shift {
  for (let step = 100; step >= LEAST * 100; step--) {
    const scale = step / 100;
    let low = -Infinity;
    let high = Infinity;
    let wide = false;
    /** Gli spostamenti che porterebbero un punto sotto una scritta. */
    const banned: [number, number][] = [];
    for (const point of points) {
      const x = (width / 2) * (1 + scale * point.x);
      const y = (height / 2) * (1 - scale * point.y);
      wide ||= x < region.left + MARGIN || x > region.right - MARGIN;
      low = Math.max(low, region.top + MARGIN - y);
      high = Math.min(high, region.bottom - MARGIN - y);
      for (const box of obstacles)
        if (x > box.left - MARGIN && x < box.right + MARGIN)
          banned.push([box.top - MARGIN - y, box.bottom + MARGIN - y]);
    }
    if (wide || low > high) continue;
    banned.sort((a, b) => a[0] - b[0]);
    const joined: [number, number][] = [];
    for (const [from, to] of banned) {
      const last = joined.at(-1);
      if (last && from <= last[1]) last[1] = Math.max(last[1], to);
      else joined.push([from, to]);
    }
    const free = [Math.max(low, Math.min(high, 0)), ...joined.flat()]
      .filter((lift) => lift >= low && lift <= high && !joined.some(([a, b]) => lift > a && lift < b))
      .sort((a, b) => Math.abs(a) - Math.abs(b));
    if (free.length) return { scale, lift: free[0]! };
  }
  return { scale: LEAST, lift: 0 };
}

const matrix = new THREE.Matrix4();

/** Applica lo spostamento alla camera: vale anche per i raggi del mouse. */
export function applyShift(camera: THREE.PerspectiveCamera, { scale, lift }: Shift, height: number): void {
  if (scale === 1 && lift === 0) return;
  matrix.set(scale, 0, 0, 0, 0, scale, 0, (-2 * lift) / height, 0, 0, 1, 0, 0, 0, 0, 1);
  camera.projectionMatrix.premultiply(matrix);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/**
 * Da chiamare dopo `keepWidth` e `fitToHost`: parte dalla loro inquadratura. `points` sono gli estremi di ciò
 * che si muove, visti dalla camera (`onScreen`). Torna come si smette.
 */
export function keepInView(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  canvas: HTMLElement,
  host: HTMLElement,
  points: (camera: THREE.PerspectiveCamera) => readonly THREE.Vector3[],
): () => void {
  const root = host.closest<HTMLElement>('.mg');
  if (!root) return () => {};
  const base = new THREE.Matrix4();
  let shift: Shift = { scale: 1, lift: 0 };
  let height = 1;
  let stale = true;
  const watch = new ResizeObserver(() => (stale = true));
  for (const node of [host, canvas, root.querySelector('.mg-bar')]) if (node) watch.observe(node);

  function measure(): void {
    const all = canvas.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    const top = root!.querySelector('.mg-cabinet')?.getBoundingClientRect().top;
    if (!all.width || !all.height || !box.height || top === undefined) return;
    const local = (r: DOMRect): Rect => ({
      left: r.left - all.left,
      top: r.top - all.top,
      right: r.right - all.left,
      bottom: r.bottom - all.top,
    });
    const words = [...root!.querySelectorAll(WORDS)]
      .map((node) => node.getBoundingClientRect())
      .filter((r) => r.width && r.height)
      .map(local);
    const region = { left: 0, right: all.width, top: top - all.top, bottom: box.bottom - all.top };
    height = all.height;
    shift = fitInView(points(camera), all.width, height, region, words);
    // Lo leggono le prove nel browser, per sapere dove finisce sullo schermo un punto della scena.
    canvas.dataset.shift = `${shift.scale} ${shift.lift / height}`;
    stale = false;
  }

  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    // Si riparte ogni volta dall'inquadratura di base.
    camera.updateProjectionMatrix();
    if (stale || !base.equals(camera.projectionMatrix)) {
      base.copy(camera.projectionMatrix);
      measure();
    }
    applyShift(camera, shift, height);
  };
  return () => {
    watch.disconnect();
    // La scena può restare per la prossima partita: torna com'era.
    scene.onBeforeRender = before;
  };
}
