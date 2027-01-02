// Lo schermo dello strumento: quadrettatura, onda, soglia e le tre tacche del binario.
// Si ridisegna sempre sulla stessa tela, che la scena libera con la sua texture.

import * as THREE from 'three';
import { lit, type WaveState } from '../../simulation/wave';
import { NOTCHES, NOTCH_SQUARE, SQUARE, SQUARES, THRESHOLD, wavelength, waveHeight } from './logic';

export const ROWS = 7;
const CELL = 64;
/** Quadretti che l'onda percorre in un secondo: uguale per tutte, così più fitta vuol dire più onde. */
export const SPEED = 3;
const SOLID: number[] = [];
const DASH = [14, 12];
const TICK = [6, 10];

export interface WaveScreen {
  mesh: THREE.Mesh;
  draw(state: WaveState, time: number): void;
}

export function createScreen(words: { off: string; threshold: string }): WaveScreen {
  const canvas = document.createElement('canvas');
  canvas.width = SQUARES * CELL;
  canvas.height = ROWS * CELL;
  const pen = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SQUARES * SQUARE, ROWS * SQUARE),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  mesh.raycast = () => {};
  const middle = canvas.height / 2;

  function line(x1: number, y1: number, x2: number, y2: number): void {
    pen.beginPath();
    pen.moveTo(x1, y1);
    pen.lineTo(x2, y2);
    pen.stroke();
  }

  return {
    mesh,
    draw(state, time) {
      pen.setLineDash(SOLID);
      pen.fillStyle = '#121a0e';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.strokeStyle = '#2b3a22';
      pen.lineWidth = 2;
      for (let x = 0; x <= SQUARES; x++) line(x * CELL, 0, x * CELL, canvas.height);
      for (let y = 0; y <= ROWS; y++) line(0, y * CELL, canvas.width, y * CELL);

      // La tacca del ricevitore: una fascia chiara dietro l'onda.
      const here = NOTCH_SQUARE[state.distance as 1 | 2 | 3] * CELL;
      pen.fillStyle = 'rgba(250, 159, 11, 0.2)';
      pen.fillRect(here - CELL * 0.6, 0, CELL * 1.2, canvas.height);

      // La soglia: sopra queste righe il ricevitore sente.
      pen.setLineDash(DASH);
      pen.strokeStyle = '#d9a441';
      pen.lineWidth = 3;
      for (const side of [-1, 1]) {
        const y = middle + side * THRESHOLD * CELL;
        line(0, y, canvas.width, y);
      }
      pen.setLineDash(TICK);
      for (const n of NOTCHES) line(NOTCH_SQUARE[n] * CELL, 0, NOTCH_SQUARE[n] * CELL, canvas.height);
      pen.setLineDash(SOLID);

      pen.strokeStyle = '#b8ff3a';
      pen.lineWidth = 9;
      pen.lineJoin = 'round';
      pen.beginPath();
      const length = wavelength(state.freq);
      for (let px = 0; px <= canvas.width; px += 6) {
        const square = px / CELL;
        const height = state.on ? waveHeight(state.amp, square) : 0;
        const y = middle - Math.sin(((square - time * SPEED) / length) * Math.PI * 2) * height * CELL;
        if (px === 0) pen.moveTo(px, y);
        else pen.lineTo(px, y);
      }
      pen.stroke();

      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillStyle = '#ffd68a';
      pen.font = '700 40px system-ui, sans-serif';
      for (const n of NOTCHES) pen.fillText(String(n), NOTCH_SQUARE[n] * CELL, canvas.height - 30);
      pen.textAlign = 'left';
      pen.font = '700 30px system-ui, sans-serif';
      pen.lineWidth = 10;
      pen.strokeStyle = '#121a0e';
      pen.strokeText(words.threshold, 12, middle - THRESHOLD * CELL - 22);
      pen.fillText(words.threshold, 12, middle - THRESHOLD * CELL - 22);
      if (!state.on) {
        pen.fillStyle = '#fff6e2';
        pen.font = '700 52px system-ui, sans-serif';
        pen.fillText(words.off, 12, 44);
      }
      // Tondo pieno: il ricevitore sente. Vuoto: non sente. Non basta il colore.
      pen.beginPath();
      pen.arc(here, 34, 18, 0, Math.PI * 2);
      pen.lineWidth = 6;
      pen.strokeStyle = '#ffd68a';
      pen.stroke();
      if (lit(state)) {
        pen.fillStyle = '#ffd68a';
        pen.fill();
      }
      texture.needsUpdate = true;
    },
  };
}
