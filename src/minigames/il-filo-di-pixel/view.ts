// Il quaderno di PIXEL aperto sulla panchina vera: carta con la grana, il bordo a matita, l'inchiostro
// che resta dietro la punta e le sbavature. Il foglio si ridisegna solo quando cambia.

import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  TorusGeometry,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { canvasTexture } from '../../world/campus/kit';
import { clearPeople, piazzaStage } from '../../world/campus/stage';
import type { Point } from './figures';
import { STEP, type Run } from './logic';

/** Dove sta il quaderno (sulla panchina di destra, all'arrivo) e quanto è grande il foglio aperto. */
// Sta sopra il quaderno chiuso e la matita lasciati lì dalla piazza.
const AT = { x: 5.92, y: 0.562, z: 10.28 };
const PAGE = { w: 26, h: 18 };
/** Pixel della tela per ogni centimetro. */
const K = 40;
const DISTANCE = 0.8;
const TILT = (72 * Math.PI) / 180;
const PAPER = '#f4efe2';
const INK = '#172a66';
const TRAIL = 4000;

export interface Show {
  /** La punta della matita sul foglio, in centimetri. */
  pen: Point;
  down: boolean;
}

export interface LineView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Il punto del foglio sotto lo schermo (da -1 a 1), in centimetri. */
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  pick(x: number, y: number): Point;
  /** Dove sta nella scena un punto del foglio: per la prova guidata. */
  at(point: Point): Vector3;
  ink(ax: number, ay: number, bx: number, by: number): void;
  blot(x: number, y: number): void;
  draw(run: Run, show: Show, delta: number): void;
  dispose(): void;
}

export function createLineView(
  run: Run,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  reducedMotion: boolean,
): LineView {
  const camera = new PerspectiveCamera(30, 16 / 9, 0.05, 400);
  // Il quaderno intero con un po' di panchina attorno; sopra c'è il cartellino, sotto i numeri.
  const wide = (PAGE.w + 7) / 100;
  const tall = PAGE.h / 0.66 / 100;
  const look = new Vector3(AT.x, AT.y, AT.z);
  camera.position.set(look.x, look.y + Math.sin(TILT) * DISTANCE, look.z + Math.cos(TILT) * DISTANCE);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  const stage = piazzaStage({ camera, ...setup });
  const { scene } = stage;
  const people = clearPeople(scene, (x, z) => Math.hypot(x - AT.x, z - AT.z) < 2.5);

  const world = new Group();
  world.position.set(AT.x, AT.y, AT.z);
  scene.add(world);

  /** La carta vuota, con la grana: si prepara una volta e si ricopia. */
  const blank = document.createElement('canvas');
  blank.width = PAGE.w * K;
  blank.height = PAGE.h * K;
  const paper = blank.getContext('2d')!;
  paper.fillStyle = PAPER;
  paper.fillRect(0, 0, blank.width, blank.height);
  for (let i = 0; i < 9000; i++) {
    paper.fillStyle = i % 3 ? 'rgba(120,100,70,0.07)' : 'rgba(255,255,255,0.5)';
    paper.fillRect((i * 7919) % blank.width, (i * 104729) % blank.height, 2, 2);
  }
  paper.fillStyle = 'rgba(70,110,170,0.16)';
  for (let y = 2 * K; y < blank.height - K; y += 0.8 * K) paper.fillRect(K, y, blank.width - 2 * K, 1);
  const fold = paper.createLinearGradient(blank.width / 2 - K, 0, blank.width / 2 + K, 0);
  fold.addColorStop(0, 'rgba(90,70,40,0)');
  fold.addColorStop(0.5, 'rgba(90,70,40,0.28)');
  fold.addColorStop(1, 'rgba(90,70,40,0)');
  paper.fillStyle = fold;
  paper.fillRect(blank.width / 2 - K, 0, 2 * K, blank.height);

  const texture = canvasTexture(blank.width, blank.height, () => {});
  const pad = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const px = (x: number) => (x + PAGE.w / 2) * K;
  const py = (y: number) => (y + PAGE.h / 2) * K;

  /** Il pezzo di matita che al livello con la memoria sparisce quando ci si arriva. */
  const hidden = run.level.fades
    ? { from: Math.round(run.wire.length * 0.45), to: Math.round(run.wire.length * 0.62) }
    : null;
  let gone = false;

  function trace(from: number, to: number): void {
    pad.beginPath();
    for (let i = from; i <= to; i++) {
      const [x, y] = run.wire[i]!;
      if (i === from) pad.moveTo(px(x), py(y));
      else pad.lineTo(px(x), py(y));
    }
    pad.stroke();
  }

  const trail = new Float32Array(TRAIL * 4);
  let segments = 0;
  const blots: number[] = [];

  function stroke(i: number): void {
    pad.strokeStyle = INK;
    pad.lineWidth = K * 0.16;
    pad.beginPath();
    pad.moveTo(px(trail[i * 4]!), py(trail[i * 4 + 1]!));
    pad.lineTo(px(trail[i * 4 + 2]!), py(trail[i * 4 + 3]!));
    pad.stroke();
  }

  function smear(x: number, y: number): void {
    pad.fillStyle = 'rgba(60,62,110,0.32)';
    for (let i = 0; i < 6; i++) {
      pad.beginPath();
      pad.ellipse(px(x) + i * 5 - 8, py(y) + ((i * 7) % 5) * 3 - 5, K * 0.28, K * 0.16, 0.5, 0, Math.PI * 2);
      pad.fill();
    }
  }

  /** Il foglio da capo: carta, bordo a matita, sbavature e inchiostro. */
  function repaint(): void {
    pad.drawImage(blank, 0, 0);
    pad.lineCap = 'round';
    pad.lineJoin = 'round';
    const parts =
      hidden && gone
        ? [
            [0, hidden.from],
            [hidden.to, run.wire.length - 1],
          ]
        : [[0, run.wire.length - 1]];
    for (const [from, to] of parts) {
      pad.strokeStyle = 'rgba(60,120,200,0.22)';
      pad.lineWidth = run.width * K;
      trace(from!, to!);
      pad.strokeStyle = 'rgba(40,40,52,0.85)';
      pad.lineWidth = 3;
      trace(from!, to!);
    }
    for (let i = 0; i < blots.length; i += 2) smear(blots[i]!, blots[i + 1]!);
    for (let i = 0; i < segments; i++) stroke(i);
    texture.needsUpdate = true;
  }
  repaint();

  const cover = new Mesh(
    new BoxGeometry((PAGE.w + 1.4) / 100, 0.012, (PAGE.h + 1.2) / 100),
    new MeshStandardMaterial({ color: '#2f5a41', roughness: 0.85 }),
  );
  cover.position.y = -0.016;
  const block = new Mesh(
    new BoxGeometry(PAGE.w / 100, 0.01, PAGE.h / 100),
    new MeshStandardMaterial({ color: '#e6dfcb', roughness: 0.9 }),
  );
  block.position.y = -0.0055;
  const page = new Mesh(
    new PlaneGeometry(PAGE.w / 100, PAGE.h / 100).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({
      map: texture,
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: 0.55,
      roughness: 0.95,
      toneMapped: false,
      color: new Color().setScalar(0.42),
    }),
  );
  world.add(cover, block, page);

  // La matita: punta di grafite, legno, fusto giallo, ghiera e gomma.
  const pencil = new Group();
  const piece = (geometry: CylinderGeometry | ConeGeometry, material: Material, y: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.y = y;
    pencil.add(mesh);
  };
  const R = 0.0038;
  // Dal fusto in su la matita è mezza trasparente: la linea da seguire si vede anche sotto.
  const through = { transparent: true, opacity: 0.45, depthWrite: false };
  piece(
    new ConeGeometry(R * 0.35, 0.005, 6).rotateX(Math.PI),
    new MeshStandardMaterial({ color: '#2b2e33', metalness: 0.6, roughness: 0.4 }),
    0.0025,
  );
  piece(
    new CylinderGeometry(R, R * 0.35, 0.012, 6),
    new MeshStandardMaterial({ color: '#d9b184', roughness: 0.8 }),
    0.011,
  );
  piece(
    new CylinderGeometry(R, R, 0.09, 6),
    new MeshStandardMaterial({ color: '#f2a93b', emissive: '#6a4508', roughness: 0.4, ...through }),
    0.062,
  );
  piece(
    new CylinderGeometry(R * 1.08, R * 1.08, 0.012, 12),
    new MeshStandardMaterial({ color: '#c9ced6', metalness: 0.9, roughness: 0.3, ...through }),
    0.113,
  );
  piece(
    new CylinderGeometry(R, R, 0.01, 12),
    new MeshStandardMaterial({ color: '#d96a7c', ...through }),
    0.124,
  );
  pencil.rotation.set(0.85, 0, -0.7);
  pencil.scale.setScalar(0.75);
  world.add(pencil);

  // Da dove riprendere.
  const start = new Mesh(
    new TorusGeometry(Math.max(0.007, run.width / 160), 0.0007, 6, 32).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ color: '#e87a10' }),
  );
  world.add(start);

  const ray = new Vector3();
  const pointer = new Vector3();
  let clock = 0;
  let aspect = 0;

  return {
    scene,
    camera,
    contact: 0.2,
    subject: [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => new Vector3(AT.x + (i * PAGE.w) / 200, AT.y, AT.z + (j * PAGE.h) / 200)),
    ),
    at: ([x, y]) => pointer.set(AT.x + x / 100, AT.y + 0.002, AT.z + y / 100),
    pick(x, y) {
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position);
      ray.multiplyScalar((AT.y - camera.position.y) / ray.y).add(camera.position);
      return [(ray.x - AT.x) * 100, (ray.z - AT.z) * 100];
    },
    ink(ax, ay, bx, by) {
      if (segments >= TRAIL) return;
      trail.set([ax, ay, bx, by], segments * 4);
      stroke(segments++);
      texture.needsUpdate = true;
    },
    blot(x, y) {
      blots.push(x, y);
      smear(x, y);
      texture.needsUpdate = true;
    },
    draw(now, { pen, down }, delta) {
      if (camera.aspect !== aspect) {
        aspect = camera.aspect;
        camera.fov = (2 * Math.atan(Math.max(tall, wide / aspect) / 2 / DISTANCE) * 180) / Math.PI;
        camera.updateProjectionMatrix();
      }
      people.update();
      clock += delta;
      if (hidden && !gone && now.tip >= hidden.from - Math.round(1.5 / STEP)) {
        gone = true;
        repaint();
      }
      const tip = now.wire[now.tip]!;
      const at = down ? pen : tip;
      pencil.position.set(at[0] / 100, down ? 0.001 : 0.008, at[1] / 100);
      // Il cerchio torna anche quando la matita è scappata lontano: da lì si riprende.
      const away = Math.hypot(at[0] - tip[0], at[1] - tip[1]) > 1.2;
      start.visible = now.state === 'playing' && (!down || away);
      start.position.set(tip[0] / 100, 0.001, tip[1] / 100);
      start.scale.setScalar(reducedMotion ? 1 : 1 + Math.sin(clock * 5) * 0.18);
    },
    dispose() {
      people.restore();
      scene.remove(world);
      world.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        (node.material as Material).dispose();
      });
      texture.dispose();
      stage.release();
    },
  };
}
