// Il distintivo sopra le cose che si usano: una spilla con la punta in basso e un disegno che dice che cosa si fa.
// Piena e arancione se c'è da fare, piena e lime se è in uso (lasciata a metà), scura con il bordo lime se è fatta,
// chiara per chi si può solo salutare, spenta se è chiusa. Tutte in un disegno solo: un atlante in canvas e un quadro per segno, rivolto alla camera.

import {
  CanvasTexture,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { isPhone } from '../rendering/device';
import type { SignKind, SignState } from './logic';

const KINDS: readonly SignKind[] = ['play', 'activity', 'discover', 'talk', 'go'];
type Look = 'open' | 'busy' | 'done' | 'idle' | 'off';
const LOOKS: readonly Look[] = ['open', 'busy', 'done', 'idle', 'off'];
const LOOK_OF: Record<SignState, Look> = {
  open: 'open',
  busy: 'busy',
  done: 'done',
  idle: 'idle',
  soon: 'off',
  locked: 'off',
};

/** Una casella dell'atlante, in pixel: la spilla sta in piedi. */
const CELL = { w: 128, h: 160 } as const;
const PAINT: Record<Look, { body: string; rim: string; icon: string }> = {
  open: { body: '#ff8f0c', rim: '#fff1d6', icon: '#1a140c' },
  busy: { body: '#9be01a', rim: '#fff1d6', icon: '#1a140c' },
  done: { body: '#17140f', rim: '#9be01a', icon: '#c9f57a' },
  idle: { body: '#17140f', rim: '#fff1d6', icon: '#fff1d6' },
  off: { body: '#2a2721', rim: '#7d7667', icon: '#a79e8b' },
};

/** La sagoma: un tondo che scende in punta. */
function pin(pen: CanvasRenderingContext2D, grow: number): void {
  const r = 50 + grow;
  pen.beginPath();
  pen.arc(64, 62, r, Math.PI * 0.75, Math.PI * 0.25);
  pen.lineTo(64, 146 + grow * 1.5);
  pen.closePath();
}

/** I disegni, in un quadrato di 64 attorno al centro della spilla. Grossi e pieni: si leggono a 24 pixel. */
const ICON: Record<SignKind, (pen: CanvasRenderingContext2D, back: string) => void> = {
  /** Un controller. */
  play(pen, back) {
    pen.beginPath();
    pen.roundRect(-32, -16, 64, 30, 15);
    pen.fill();
    pen.beginPath();
    pen.ellipse(-22, 12, 10, 14, 0.35, 0, Math.PI * 2);
    pen.ellipse(22, 12, 10, 14, -0.35, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = back;
    pen.fillRect(-25, -5, 16, 5.5);
    pen.fillRect(-19.8, -10.2, 5.5, 16);
    for (const [x, y] of [
      [13, 2],
      [22, -6],
    ] as const) {
      pen.beginPath();
      pen.arc(x, y, 4, 0, Math.PI * 2);
      pen.fill();
    }
  },
  /** Una chiave inglese. */
  activity(pen, back) {
    pen.rotate(Math.PI / 4);
    pen.beginPath();
    pen.roundRect(-6.5, -14, 13, 46, 6.5);
    pen.fill();
    pen.beginPath();
    pen.arc(0, -18, 17, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = back;
    pen.beginPath();
    pen.roundRect(-6.5, -40, 13, 24, 4);
    pen.fill();
  },
  /** Una lente. */
  discover(pen) {
    pen.lineWidth = 9;
    pen.beginPath();
    pen.arc(-6, -6, 18, 0, Math.PI * 2);
    pen.stroke();
    pen.lineWidth = 12;
    pen.beginPath();
    pen.moveTo(10, 10);
    pen.lineTo(25, 25);
    pen.stroke();
  },
  /** Un fumetto. */
  talk(pen, back) {
    pen.beginPath();
    pen.roundRect(-30, -24, 60, 40, 13);
    pen.fill();
    pen.beginPath();
    pen.moveTo(-16, 12);
    pen.lineTo(-16, 30);
    pen.lineTo(4, 12);
    pen.fill();
    pen.fillStyle = back;
    for (const x of [-15, 0, 15]) {
      pen.beginPath();
      pen.arc(x, -4, 4.6, 0, Math.PI * 2);
      pen.fill();
    }
  },
  /** Una porta con la freccia che entra. */
  go(pen, back) {
    pen.beginPath();
    pen.roundRect(-4, -30, 32, 58, 4);
    pen.fill();
    pen.strokeStyle = back;
    pen.lineWidth = 17;
    pen.beginPath();
    pen.moveTo(-34, 0);
    pen.lineTo(14, 0);
    pen.stroke();
    pen.strokeStyle = pen.fillStyle;
    pen.lineWidth = 8;
    pen.beginPath();
    pen.moveTo(-30, 0);
    pen.lineTo(-10, 0);
    pen.stroke();
    pen.beginPath();
    pen.moveTo(-12, -13);
    pen.lineTo(7, 0);
    pen.lineTo(-12, 13);
    pen.fill();
  },
};

/** Il bollino in basso a destra: il triangolo di ciò che si riprende, la spunta di ciò che è fatto, il lucchetto di ciò che è chiuso. */
function mark(pen: CanvasRenderingContext2D, look: Look): void {
  if (look !== 'busy' && look !== 'done' && look !== 'off') return;
  // Sulla spilla lime il bollino è scuro, altrimenti non staccherebbe.
  const { rim, body } = look === 'busy' ? { rim: PAINT.done.body, body: PAINT.done.rim } : PAINT[look];
  pen.save();
  pen.translate(102, 98);
  pen.fillStyle = rim;
  pen.strokeStyle = body;
  pen.lineWidth = 5;
  pen.beginPath();
  pen.arc(0, 0, 20, 0, Math.PI * 2);
  pen.fill();
  pen.stroke();
  pen.fillStyle = pen.strokeStyle = body;
  if (look === 'busy') {
    pen.beginPath();
    pen.moveTo(-6, -10);
    pen.lineTo(11, 0);
    pen.lineTo(-6, 10);
    pen.closePath();
    pen.fill();
  } else if (look === 'done') {
    pen.lineWidth = 7;
    pen.beginPath();
    pen.moveTo(-9, 0);
    pen.lineTo(-2, 8);
    pen.lineTo(10, -7);
    pen.stroke();
  } else {
    pen.fillRect(-9, -2, 18, 13);
    pen.lineWidth = 4;
    pen.beginPath();
    pen.arc(0, -3, 6, Math.PI, 0);
    pen.stroke();
  }
  pen.restore();
}

function atlas(): CanvasTexture {
  // Sul telefono la metà: le spille restano leggibili a pochi pixel e l'atlante pesa un quarto.
  const scale = isPhone() ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = CELL.w * KINDS.length * scale;
  canvas.height = CELL.h * LOOKS.length * scale;
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.scale(scale, scale);
    pen.lineJoin = pen.lineCap = 'round';
    LOOKS.forEach((look, row) =>
      KINDS.forEach((kind, column) => {
        const { body, rim, icon } = PAINT[look];
        pen.save();
        pen.translate(column * CELL.w, row * CELL.h);
        // Un filo scuro fuori dal bordo: la spilla stacca anche dal cielo e dalle vetrine accese.
        pen.fillStyle = 'rgb(12 10 7 / 0.75)';
        pin(pen, 8);
        pen.fill();
        pen.fillStyle = rim;
        pin(pen, 4);
        pen.fill();
        pen.fillStyle = body;
        pin(pen, -4);
        pen.fill();
        pen.translate(64, 62);
        pen.fillStyle = pen.strokeStyle = icon;
        pen.save();
        ICON[kind](pen, body);
        pen.restore();
        pen.translate(-64, -62);
        mark(pen, look);
        pen.restore();
      }),
    );
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export interface Badges {
  mesh: InstancedMesh;
  /** Quale disegno mostra il segno `slot`. */
  show(slot: number, kind: SignKind, state: SignState): void;
  dispose(): void;
}

/** Tutti i segni di un'area, in una chiamata sola. La punta della spilla sta nel punto dato. */
export function createBadges(count: number): Badges {
  const geometry = new PlaneGeometry(CELL.w / CELL.h, 1).translate(0, 0.5, 0);
  const tiles = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
  geometry.setAttribute('tile', tiles);
  const map = atlas();
  const material = new MeshBasicMaterial({
    map,
    transparent: true,
    alphaTest: 0.05,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 tile;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvMapUv = (vMapUv + tile) * vec2(${(1 / KINDS.length).toFixed(6)}, ${(1 / LOOKS.length).toFixed(6)});`,
      );
  };
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = 'segni';
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  // Sopra i vetri e gli altri bagliori, ma dietro i muri.
  mesh.renderOrder = 6;
  return {
    mesh,
    show(slot, kind, state) {
      const column = KINDS.indexOf(kind);
      const row = LOOKS.length - 1 - LOOKS.indexOf(LOOK_OF[state]);
      // Il posto di chi si guarda si ripassa a ogni fotogramma: si carica solo se cambia.
      if (tiles.getX(slot) === column && tiles.getY(slot) === row) return;
      tiles.setXY(slot, column, row);
      tiles.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      map.dispose();
      material.dispose();
    },
  };
}
