// Le immagini dei due schermetti: lo stesso mondo, con le forme spostate quanto dice la simulazione.
// Si disegnano una volta sola; dopo si muovono soltanto i piani.

import * as THREE from 'three';

export type ShapeId = 'cubo' | 'sfera' | 'cono';

export const SCREEN = { width: 1.56, height: 1 };

/** Dove sta ogni forma sullo schermetto: più è lontana, più è piccola e alta verso l'orizzonte. */
export const ON_SCREEN: Record<ShapeId, { x: number; bottom: number; width: number; height: number }> = {
  cubo: { x: 0, bottom: -0.37, width: 0.44, height: 0.44 },
  sfera: { x: -0.36, bottom: -0.16, width: 0.31, height: 0.31 },
  cono: { x: 0.42, bottom: 0.02, width: 0.22, height: 0.29 },
};

type Pen = CanvasRenderingContext2D;

function texture(width: number, height: number, draw: (pen: Pen) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.anisotropy = 4;
  return result;
}

function plane(
  width: number,
  height: number,
  map: THREE.Texture,
  color = 0xffffff,
): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false }),
  );
}

const polygon = (pen: Pen, points: ReadonlyArray<readonly [number, number]>) => {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.closePath();
};

function gradient(pen: Pen, from: [number, number], to: [number, number], stops: string[]): CanvasGradient {
  const result = pen.createLinearGradient(...from, ...to);
  stops.forEach((color, i) => result.addColorStop(i / (stops.length - 1), color));
  return result;
}

/** Il contorno di ogni forma, in un quadro di 256 × 256. */
const OUTLINE: Record<ShapeId, (pen: Pen) => void> = {
  cubo: (pen) =>
    polygon(pen, [
      [8, 66],
      [62, 10],
      [248, 10],
      [248, 192],
      [194, 248],
      [8, 248],
    ]),
  sfera: (pen) => {
    pen.beginPath();
    pen.arc(128, 128, 120, 0, Math.PI * 2);
  },
  cono: (pen) => {
    pen.beginPath();
    pen.moveTo(128, 6);
    pen.lineTo(248, 214);
    pen.bezierCurveTo(218, 260, 38, 260, 8, 214);
    pen.closePath();
  },
};

const FILL: Record<ShapeId, (pen: Pen) => void> = {
  // Legno oliato: tre facce, ognuna con la sua luce, e la venatura.
  cubo(pen) {
    const faces: Array<[Array<[number, number]>, string]> = [
      [
        [
          [8, 66],
          [62, 10],
          [248, 10],
          [194, 66],
        ],
        '#d9a870',
      ],
      [
        [
          [194, 66],
          [248, 10],
          [248, 192],
          [194, 248],
        ],
        '#77523c',
      ],
      [
        [
          [8, 66],
          [194, 66],
          [194, 248],
          [8, 248],
        ],
        '#b8875a',
      ],
    ];
    for (const [points, color] of faces) {
      polygon(pen, points);
      pen.fillStyle = color;
      pen.fill();
    }
    OUTLINE.cubo(pen);
    pen.clip();
    pen.strokeStyle = 'rgba(70, 40, 18, 0.35)';
    for (let i = 0; i < 16; i++) {
      pen.lineWidth = 1.5 + (i % 3);
      pen.beginPath();
      pen.moveTo(0, 74 + i * 12);
      pen.bezierCurveTo(60, 66 + i * 12, 130, 86 + i * 12, 196, 72 + i * 12);
      pen.stroke();
    }
    pen.strokeStyle = 'rgba(255, 228, 190, 0.75)';
    pen.lineWidth = 4;
    pen.beginPath();
    pen.moveTo(8, 66);
    pen.lineTo(194, 66);
    pen.lineTo(194, 248);
    pen.moveTo(194, 66);
    pen.lineTo(248, 10);
    pen.stroke();
  },
  // Sfera d'acciaio: riflette la stanza chiara sopra e il tavolo scuro sotto.
  sfera(pen) {
    OUTLINE.sfera(pen);
    pen.clip();
    pen.fillStyle = gradient(pen, [0, 0], [0, 256], ['#f4f1ea', '#b9bdc0', '#6f7174', '#2d2a27', '#8a6038']);
    pen.fillRect(0, 0, 256, 256);
    const rim = pen.createRadialGradient(128, 128, 70, 128, 128, 122);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, 'rgba(0,0,0,0.5)');
    pen.fillStyle = rim;
    pen.fillRect(0, 0, 256, 256);
    pen.fillStyle = 'rgba(255,255,255,0.9)';
    pen.beginPath();
    pen.ellipse(88, 74, 28, 18, -0.6, 0, Math.PI * 2);
    pen.fill();
  },
  // Cono di ceramica smaltata, color mattone.
  cono(pen) {
    OUTLINE.cono(pen);
    pen.fillStyle = gradient(pen, [8, 0], [248, 0], ['#8c412b', '#d47b55', '#a5533a', '#4e2316']);
    pen.fill();
    pen.clip();
    pen.fillStyle = 'rgba(255, 235, 215, 0.55)';
    polygon(pen, [
      [126, 20],
      [76, 222],
      [96, 228],
    ]);
    pen.fill();
  },
};

function shapeTexture(id: ShapeId, outline: boolean): THREE.CanvasTexture {
  return texture(256, 256, (pen) => {
    if (!outline) return FILL[id](pen);
    // Rimpicciolito un poco: la linea grossa resta tutta nel quadro.
    pen.translate(8, 8);
    pen.scale(240 / 256, 240 / 256);
    OUTLINE[id](pen);
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = 13;
    pen.setLineDash([26, 14]);
    pen.stroke();
  });
}

/** Il mondo dietro le forme: muro, orizzonte e assi del tavolo in prospettiva. Non si sposta. */
function backdrop(): THREE.CanvasTexture {
  return texture(624, 400, (pen) => {
    const horizon = 176;
    pen.fillStyle = gradient(pen, [0, 0], [0, horizon], ['#6f6252', '#d9cdb4']);
    pen.fillRect(0, 0, 624, horizon);
    pen.fillStyle = gradient(pen, [0, horizon], [0, 400], ['#6b4a32', '#3d2b1e']);
    pen.fillRect(0, horizon, 624, 400 - horizon);
    pen.strokeStyle = 'rgba(226, 190, 140, 0.4)';
    pen.lineWidth = 3;
    for (let x = -6; x <= 6; x++) {
      pen.beginPath();
      pen.moveTo(312 + x * 22, horizon);
      pen.lineTo(312 + x * 150, 400);
      pen.stroke();
    }
    for (const y of [188, 210, 248, 312]) {
      pen.beginPath();
      pen.moveTo(0, y);
      pen.lineTo(624, y);
      pen.stroke();
    }
  });
}

export interface ScreenShape {
  id: ShapeId;
  image: THREE.Mesh;
  /** Dove la stessa forma sta nell'immagine dell'altro occhio. */
  ghost: THREE.Mesh;
  /** Il contorno lime della forma scelta. */
  chosen: THREE.Mesh;
}

export interface Screen {
  group: THREE.Group;
  /** Tutto ciò che si spegne quando quell'occhio è chiuso. */
  lit: THREE.Group;
  shapes: ScreenShape[];
}

export function createScreen(ids: readonly ShapeId[]): Screen {
  const group = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.12, metalness: 0.2 }),
  );
  const lit = new THREE.Group();
  const back = plane(SCREEN.width, SCREEN.height, backdrop());
  back.position.z = 0.002;
  lit.add(back);
  // Dalla più lontana alla più vicina, che le passa davanti.
  const order: ShapeId[] = ['cono', 'sfera', 'cubo'];
  const shapes = order
    .filter((id) => ids.includes(id))
    .map((id, i) => {
      const { x, bottom, width, height } = ON_SCREEN[id];
      const y = bottom + height / 2;
      const image = plane(width, height, shapeTexture(id, false));
      const outline = shapeTexture(id, true);
      const ghost = plane(width, height, outline, 0xfff2d6);
      ghost.material.opacity = 0.75;
      const chosen = plane(width * 1.14, height * 1.14, outline, 0x8fdc14);
      image.position.set(x, y, 0.004 + i * 0.003);
      ghost.position.set(x, y, 0.016);
      chosen.position.set(x, y, 0.018);
      image.userData.pick = { shape: id };
      lit.add(image, ghost, chosen);
      return { id, image, ghost, chosen };
    });
  group.add(glass, lit);
  return { group, lit, shapes };
}
