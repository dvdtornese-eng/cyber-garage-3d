// Col dito la scena si compone nel riquadro del gioco, fra la barra e la riga in basso, e non su tutta la tela:
// niente di importante finisce sotto le scritte, e attorno si continua a vedere il posto. Col mouse non fa nulla.
// Lo usano più giochi: il suo posto giusto è il guscio.

import type { PerspectiveCamera, Scene } from 'three';
import { isTouch } from '../../explorer/touch';
import './fit.css';

/**
 * `changed`: dopo che le proporzioni della camera sono diventate quelle del riquadro. Torna come si smette.
 */
export function fitToHost(
  scene: Scene,
  camera: PerspectiveCamera,
  canvas: HTMLElement,
  host: HTMLElement,
  changed?: () => void,
): () => void {
  if (!isTouch()) return () => {};
  host.classList.add('mg-fit');
  let stale = true;
  let wanted = 0;
  const watch = new ResizeObserver(() => (stale = true));
  watch.observe(host);
  watch.observe(canvas);

  // Si controlla a ogni disegno: il motore rimette le proporzioni della tela quando la finestra cambia.
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    if (stale || camera.aspect !== wanted) {
      const all = canvas.getBoundingClientRect();
      const box = host.getBoundingClientRect();
      if (all.width && box.width && box.height) {
        stale = false;
        wanted = camera.aspect = box.width / box.height;
        camera.setViewOffset(
          box.width,
          box.height,
          all.left - box.left,
          all.top - box.top,
          all.width,
          all.height,
        );
        changed?.();
      }
    }
    before.apply(this, args);
  };
  return () => watch.disconnect();
}
