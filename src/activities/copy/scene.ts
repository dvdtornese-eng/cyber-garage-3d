// La scena del banco «Copia»: l'originale nella sua cornice, la macchina in mezzo, la copia dall'altra parte
// e sotto a ognuno la sua impronta. Ciò che si vede viene dalla simulazione.

import * as THREE from 'three';
import type { SimAction, TextKey } from '../../contracts';
import { createKit, type Detail } from '../../explorer/kit';
import type { CopyState } from '../../simulation/copy';
import { createLabel } from '../label';
import { createSheet, LIME, NIGHT, ORANGE, rounded, stamp, type Pen } from '../paper';
import { createWall } from '../workshop';
import { blockAction, copyAction, printAction } from './commands';

export interface CopyScene {
  group: THREE.Group;
  set(state: CopyState): void;
  /** Il blocco, la macchina o un'impronta: ciò che si tocca sulla scena. */
  pick(ray: THREE.Raycaster): SimAction | null;
  update(delta: number): void;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

const ORANGE_HEX = 0xe8740c;
const SHEET = { width: 1.5, height: 1.62, y: 1.32 };
const SIDE = 1.72;
const PRINT = { width: 1.66, height: 0.36 };
const SLIDE_SECONDS = 1.1;
const ease = (u: number) => u * u * (3 - 2 * u);

/** Un biglietto scritto a mano; con `before` si segna in arancione ciò che è cambiato. */
function note(pen: Pen, w: number, h: number, text: string, before = text): void {
  rounded(pen, 0, 0, w, h, 8, '#fbf3dd');
  pen.fillStyle = 'rgba(60, 110, 150, 0.28)';
  for (let y = 92; y < h - 20; y += 58) pen.fillRect(24, y, w - 48, 2);
  pen.fillStyle = 'rgba(200, 65, 47, 0.45)';
  pen.fillRect(58, 0, 2, h);
  // La puntina e l'ombra della piega.
  pen.fillStyle = 'rgba(60, 40, 20, 0.06)';
  pen.fillRect(0, h * 0.5, w, h * 0.5);
  const words = text.split(' ');
  const last = words.pop() ?? '';
  pen.textAlign = 'left';
  pen.textBaseline = 'alphabetic';
  pen.fillStyle = '#1d3f66';
  pen.font = "italic 700 62px 'Segoe Print', 'Bradley Hand', 'CG Barlow', cursive";
  words.forEach((word, i) => pen.fillText(word, 84 + i * 22, 148 + i * 84));
  pen.font = "italic 700 150px 'Segoe Print', 'Bradley Hand', 'CG Barlow', cursive";
  const x = w * 0.56;
  const y = h * 0.84;
  if (text !== before) {
    pen.strokeStyle = ORANGE;
    pen.lineWidth = 9;
    pen.beginPath();
    pen.ellipse(x + 42, y - 52, 84, 88, 0, 0, Math.PI * 2);
    pen.stroke();
  }
  pen.fillText(last, x, y);
}

export function createCopyScene(
  detail: Detail,
  state: CopyState,
  t: (key: TextKey) => string,
  calm = false,
): CopyScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3);
  const kit = createKit(1, detail);
  kit.box([7.4, 0.1, 4], 0x2f3b36, [0, -0.06, 0.1], 'rubber', 0.04);
  for (const x of [-SIDE, SIDE]) {
    // Il leggio: una tavola inclinata con il piedino.
    kit.box([SHEET.width + 0.3, SHEET.height + 0.3, 0.07], 0x8a5a30, [x, SHEET.y, -0.08], 'matte', 0.03);
    kit.box(
      [SHEET.width + 0.44, 0.1, 0.26],
      0x9a6a38,
      [x, SHEET.y - SHEET.height / 2 - 0.13, 0.02],
      'matte',
      0.03,
    );
    kit.box([1.1, 0.5, 0.5], 0x6b4522, [x, 0.22, -0.2], 'matte', 0.04);
    kit.box([0.34, 0.1, 0.06], 0xb9bcc0, [x, SHEET.y + SHEET.height / 2 + 0.06, -0.01], 'metal', 0.02);
  }
  // La macchina: il coperchio, il vetro che si illumina, il tasto e la bocca da cui esce la copia.
  kit.box([1.5, 0.78, 0.95], 0x34383e, [0, 0.4, -0.15], 'gloss', 0.07);
  kit.box([1.44, 0.1, 0.9], 0x4a4f57, [0, 0.86, -0.15], 'gloss', 0.04);
  kit.box([1.5, 0.05, 0.97], ORANGE_HEX, [0, 0.785, -0.15], 'gloss', 0.02);
  kit.box([0.06, 0.16, 0.7], 0x0c0d0f, [0.755, 0.52, -0.15], 'matte', 0.01);
  for (const x of [-0.6, 0.6]) kit.cylinder(0.07, 0.05, 0x1d1f22, [x, 0.02, 0.18], 'rubber', 16);
  group.add(wall, kit.build('banco'));

  const key = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.08, 32).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xb8ff3a, roughness: 0.35, emissive: 0x5a8a10 }),
  );
  key.position.set(0.5, 0.36, 0.34);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.035),
    new THREE.MeshBasicMaterial({ color: 0xe8ffc0, toneMapped: false, transparent: true }),
  );
  glow.position.set(0, 0.8, 0.335);
  glow.visible = false;
  const display = createLabel(0.86, 0.3, LIME, NIGHT);
  display.mesh.position.set(-0.18, 0.38, 0.33);
  group.add(key, glow, display.mesh);

  const original = createSheet(SHEET.width, SHEET.height, 420);
  original.mesh.position.set(-SIDE, SHEET.y, -0.03);
  const copy = createSheet(SHEET.width, SHEET.height, 420);
  copy.mesh.visible = false;
  group.add(original.mesh, copy.mesh);

  // Il blocco: una lastra trasparente davanti all'originale, chiusa da un lucchetto.
  const guard = new THREE.Group();
  const guardKit = createKit(1, detail);
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      guardKit.add(
        new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16).rotateX(Math.PI / 2),
        0xb9bcc0,
        [(x * SHEET.width) / 2, (y * SHEET.height) / 2, 0.05],
        'metal',
      );
  guardKit.box([0.44, 0.36, 0.14], ORANGE_HEX, [0, -SHEET.height / 2 + 0.02, 0.16], 'gloss', 0.05);
  guardKit.tube(
    [
      [-0.13, -SHEET.height / 2 + 0.16, 0.16],
      [-0.13, -SHEET.height / 2 + 0.4, 0.16],
      [0.13, -SHEET.height / 2 + 0.4, 0.16],
      [0.13, -SHEET.height / 2 + 0.16, 0.16],
    ],
    0.035,
    0xc4c9ce,
    'metal',
  );
  guard.add(guardKit.build('blocco'));
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.width + 0.12, SHEET.height + 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xbfe6ff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.05,
      depthWrite: false,
    }),
  );
  pane.position.z = 0.09;
  guard.add(pane);
  guard.position.set(-SIDE, SHEET.y, 0);
  group.add(guard);

  const prints = [-SIDE, SIDE].map((x) => {
    const sheet = createSheet(PRINT.width, PRINT.height, 460, true);
    sheet.mesh.position.set(x, 0.24, 0.62);
    sheet.mesh.rotation.x = -0.55;
    group.add(sheet.mesh);
    return sheet;
  });

  // Ciò che si tocca: forme semplici e invisibili, più grandi delle cose vere.
  const hidden = new THREE.MeshBasicMaterial();
  const touch = (size: [number, number, number], at: [number, number, number], action: SimAction) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(...size), hidden);
    box.position.set(...at);
    box.visible = false;
    box.userData.action = action;
    group.add(box);
    return box;
  };
  const targets = [
    touch([1.9, 1.9, 0.3], [-SIDE, SHEET.y, 0.05], blockAction),
    touch([1.5, 1, 1.1], [0, 0.46, -0.1], copyAction),
    touch([1.8, 0.5, 0.4], [-SIDE, 0.24, 0.62], printAction('original')),
    touch([1.8, 0.5, 0.4], [SIDE, 0.24, 0.62], printAction('copy')),
  ];

  let shown: CopyState | null = null;
  let slide = 1;
  let guarded = state.blocked ? 1 : 0;

  function set(next: CopyState): void {
    const was = shown;
    shown = next;
    if (next.original !== was?.original) original.draw((pen, w, h) => note(pen, w, h, next.original));
    if (next.copy !== was?.copy && next.copy) {
      if (!was?.copy && was && !calm) slide = 0;
      copy.draw((pen, w, h) => note(pen, w, h, next.copy, next.original));
    }
    copy.mesh.visible = next.copy !== '';
    const codes = [next.prints.original, next.prints.copy];
    const before = [was?.prints.original, was?.prints.copy];
    prints.forEach((sheet, i) => {
      if (codes[i] === before[i] && next.compared === was?.compared) return;
      sheet.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 14, NIGHT);
        pen.fillStyle = next.compared === 'different' ? '#ffab4a' : codes[i] ? LIME : '#4a5140';
        pen.font = "700 66px 'CG Share Tech Mono', monospace";
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText(codes[i] || '········', next.compared ? w * 0.42 : w / 2, h / 2 + 2);
        if (next.compared) stamp(pen, w - 52, h / 2, 36, next.compared === 'same');
      });
    });
    const words = next.compared
      ? t(`bench.copy.compared.${next.compared}`)
      : t(next.blocked ? 'bench.copy.status.blocked' : 'bench.copy.status.free');
    display.write(words);
  }

  set(state);

  function pose(): void {
    // La copia esce dalla macchina e sale sul suo leggio.
    const u = ease(slide);
    copy.mesh.position.set(0.5 + (SIDE - 0.5) * u, 0.52 + (SHEET.y - 0.52) * u, -0.15 + 0.12 * u);
    copy.mesh.rotation.set(-1.45 * (1 - u), 0, 0);
    copy.mesh.scale.setScalar(0.55 + 0.45 * u);
    glow.visible = slide < 0.5;
    glow.position.x = Math.sin(slide * Math.PI * 4) * 0.1;
    guard.visible = guarded > 0.01;
    guard.position.z = (1 - ease(guarded)) * 0.9;
    guard.position.y = SHEET.y + (1 - ease(guarded)) * 0.5;
  }
  pose();

  return {
    group,
    set,
    pick(ray) {
      const hit = ray.intersectObjects(targets, false)[0];
      return (hit?.object.userData.action as SimAction | undefined) ?? null;
    },
    update(delta) {
      slide = Math.min(1, slide + delta / SLIDE_SECONDS);
      const want = shown?.blocked ? 1 : 0;
      guarded = calm
        ? want
        : guarded + Math.sign(want - guarded) * Math.min(Math.abs(want - guarded), delta * 2.4);
      pose();
    },
    focus: () => ({
      center: new THREE.Vector3(0, 1.1, 0.1),
      radius: 1.84,
      direction: new THREE.Vector3(0, 0.26, 1),
    }),
  };
}
