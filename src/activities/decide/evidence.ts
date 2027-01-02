// I banchi di «Decidi» con una cosa vera davanti: una fotografia, un muro, un portatile, un telefono.
// Ogni lettura ha il suo cartellino, che si gira quando la si legge, e segna il punto di cui parla.

import * as THREE from 'three';
import clockUrl from '../../assets/photos/orologio.webp?url';
import shadowUrl from '../../assets/photos/ombra.webp?url';
import wallUrl from '../../assets/photos/muro.webp?url';
import type { Id, SimAction } from '../../contracts';
import { createKit, type Detail, type Kit } from '../../explorer/kit';
import { createWall } from '../workshop';
import { CREAM, createRing, createSheet, INK, ORANGE, rounded, stamp, write, type Pen } from '../paper';
import { createBlackout, createWashing } from './energy';
import { ease } from './moving';
import { createChannels, createReception } from './radio';
import { createLaptop, createPhone } from './screens';
import { createAirflow, createFault } from './servers';
import { createDizzy, createGuests } from './virtual';

export interface Card {
  id: Id;
  name: string;
  /** Vuoto finché non si è letto. */
  value: string;
}

export interface EvidenceView {
  mood: string;
  /** Com'è andata la scelta che si vede adesso; `null` prima di scegliere. */
  right: boolean | null;
  cards: readonly Card[];
}

/** La cosa al centro del banco. `settle` da 0 a 1: quanto è avanzata l'ultima novità. */
export interface Hero {
  group: THREE.Group;
  show(view: EvidenceView): void;
  pose(settle: number, time: number): void;
  /** Quanto dura una novità, in secondi. */
  seconds?: number;
}

const SETTLE = 0.7;
const CARD = { width: 1.42, height: 0.56 };

/** Le fotografie sono larghe 576 e alte 400; la stampa ha il bordo bianco. */
const PHOTO = { width: 576, height: 400 };
const PRINT = { width: 2.72, height: 1.89 };
/** Da un punto della foto al posto sulla stampa. */
const spot = (x: number, y: number): [number, number] => [
  (x / PHOTO.width - 0.5) * PRINT.width,
  (0.5 - y / PHOTO.height) * PRINT.height,
];

interface PhotoPlan {
  url: string;
  /** Il punto di ogni lettura: centro e raggio, in pixel della foto. */
  marks: Record<Id, readonly [number, number, number]>;
  /** La lettura che chiede la lente, e ciò che ci si vede dentro. */
  lens?: Id;
  over?(pen: Pen, view: EvidenceView): void;
}

const read = (view: EvidenceView, id: Id) => view.cards.some((card) => card.id === id && card.value !== '');

/** La data stampata nell'angolo, come nelle macchine di una volta. */
function dated(pen: Pen, text: string): void {
  pen.fillStyle = '#ff9a2e';
  pen.shadowColor = '#ff5a00';
  pen.shadowBlur = 8;
  pen.textAlign = 'right';
  pen.textBaseline = 'bottom';
  pen.font = "700 40px 'CG Share Tech Mono', monospace";
  pen.fillText(text, PHOTO.width - 18, PHOTO.height - 12);
  pen.shadowBlur = 0;
}

/** Il cartello di legno appeso al muro della serra, oppure i due chiodi e il segno più chiaro che ha lasciato. */
function board(pen: Pen, state: 'old' | 'gone' | 'new'): void {
  pen.save();
  // Il muro scappa verso destra: il cartello segue la stessa pendenza.
  pen.transform(1, -0.06, 0, 1, 34, 74);
  if (state === 'gone') {
    pen.fillStyle = 'rgba(255, 246, 224, 0.5)';
    pen.fillRect(0, 0, 152, 96);
    pen.strokeStyle = 'rgba(120, 90, 60, 0.35)';
    pen.lineWidth = 2;
    pen.strokeRect(0, 0, 152, 96);
  } else {
    pen.fillStyle = 'rgba(40, 20, 10, 0.35)';
    pen.fillRect(7, 9, 152, 96);
    const wood = pen.createLinearGradient(0, 0, 0, 96);
    wood.addColorStop(0, state === 'new' ? '#3f8f45' : '#6d8d63');
    wood.addColorStop(1, state === 'new' ? '#2c6c34' : '#557350');
    pen.fillStyle = wood;
    pen.fillRect(0, 0, 152, 96);
    pen.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (const y of [31, 63]) pen.fillRect(0, y, 152, 2);
    if (state === 'old') {
      // La vernice vecchia, scrostata.
      pen.fillStyle = '#b79a72';
      for (const [x, y, w, h] of [
        [12, 8, 26, 7],
        [96, 76, 34, 9],
        [128, 20, 12, 12],
        [40, 82, 18, 6],
      ] as const)
        pen.fillRect(x, y, w, h);
    }
    // Una foglia dipinta.
    pen.strokeStyle = pen.fillStyle = state === 'new' ? '#f6efd8' : '#d9d3bd';
    pen.beginPath();
    pen.moveTo(52, 70);
    pen.quadraticCurveTo(46, 26, 104, 22);
    pen.quadraticCurveTo(108, 70, 52, 70);
    pen.fill();
    pen.strokeStyle = state === 'new' ? '#2c6c34' : '#557350';
    pen.lineWidth = 4;
    pen.beginPath();
    pen.moveTo(44, 80);
    pen.lineTo(88, 36);
    pen.stroke();
  }
  for (const x of [14, 138]) {
    pen.fillStyle = '#2b2622';
    pen.beginPath();
    pen.arc(x, 9, 4.5, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = '#d8d2c6';
    pen.fillRect(x - 1.5, 6, 2, 2);
  }
  pen.restore();
}

function drop(pen: Pen): void {
  pen.fillStyle = '#2f9a3c';
  pen.beginPath();
  pen.ellipse(250, 326, 15, 6.5, -0.15, 0, Math.PI * 2);
  pen.fill();
  pen.beginPath();
  pen.ellipse(274, 319, 4, 2, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = 'rgba(255, 255, 255, 0.7)';
  pen.beginPath();
  pen.ellipse(245, 324, 4, 1.4, -0.15, 0, Math.PI * 2);
  pen.fill();
}

const SEVENTEEN = '17:40';
const PHOTOS: Record<string, PhotoPlan> = {
  photo: {
    url: clockUrl,
    marks: { file: [508, 372, 46], muro: [222, 66, 44] },
    lens: 'muro',
    over(pen, view) {
      if (read(view, 'file')) dated(pen, SEVENTEEN);
    },
  },
  drawer: {
    url: shadowUrl,
    marks: { ombra: [272, 200, 84], luce: [92, 130, 80], orologio: [235, 46, 36] },
    lens: 'orologio',
  },
  sign: {
    url: wallUrl,
    marks: {
      chiodi: [110, 118, 92],
      goccia: [254, 326, 34],
      verde: [254, 326, 34],
      undicif: [110, 118, 92],
    },
    lens: 'verde',
    over(pen, view) {
      const done = view.mood === 'parla';
      board(pen, done ? 'new' : 'gone');
      if (!done) drop(pen);
      if (read(view, 'undicif')) dated(pen, '11:00');
    },
  },
};

/** Il cavalletto di legno che tiene su la stampa. */
function easel(kit: Kit): void {
  for (const x of [-1, 1]) {
    kit.box([0.12, 2.5, 0.1], 0x8a5a30, [x, 1.16, -0.2], 'matte', 0.02);
    kit.box([0.12, 0.1, 0.9], 0x7a4c26, [x, 0.05, -0.28], 'matte', 0.02);
  }
  kit.box([3, 0.12, 0.24], 0x9a6a38, [0, 0.44, -0.04], 'matte', 0.03);
  kit.box([2.2, 0.08, 0.08], 0x8a5a30, [0, 2.3, -0.24], 'matte', 0.02);
}

/** La macchina fotografica vista da dietro, con il suo schermetto. */
function camera(detail: Detail): { group: THREE.Group; draw(on: boolean): void } {
  const kit = createKit(1, detail);
  kit.box([0.92, 0.58, 0.3], 0x2a2725, [0, 0.33, 0], 'rubber', 0.07);
  kit.box([0.92, 0.12, 0.3], 0xb9bcc0, [0, 0.64, 0], 'brushed', 0.04);
  kit.box([0.3, 0.16, 0.26], 0xb9bcc0, [-0.04, 0.76, 0], 'brushed', 0.05);
  kit.box([0.16, 0.09, 0.02], 0x0c0d0f, [-0.04, 0.76, 0.14], 'gloss', 0.01);
  kit.cylinder(0.07, 0.07, 0xe8740c, [0.32, 0.73, 0], 'gloss', 20);
  kit.cylinder(0.1, 0.06, 0x8d9094, [-0.32, 0.72, 0], 'metal', 24);
  for (const y of [0.2, 0.34, 0.48]) kit.box([0.1, 0.06, 0.03], 0x4a4643, [0.36, y, 0.15], 'gloss', 0.02);
  const group = kit.build('fotocamera');
  const screen = createSheet(0.6, 0.42, 300, true);
  screen.mesh.position.set(-0.08, 0.34, 0.156);
  group.add(screen.mesh);
  return {
    group,
    draw(on) {
      screen.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 0, '#0f130b');
        pen.fillStyle = on ? '#ff9a2e' : '#3c4a24';
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.font = "700 92px 'CG Share Tech Mono', monospace";
        pen.fillText(on ? SEVENTEEN : '--:--', w / 2, h * 0.45);
        // Il quadrante con il punto di domanda: l'ora non l'ha regolata nessuno.
        if (on) write(pen, '?', { x: 0, y: h * 0.68, width: w, size: 54, align: 'center' });
      });
    },
  };
}

/** Il barattolo di vernice aperto, con il coperchio appoggiato e il pennello. */
function paintPot(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.lathe(
    [
      [0, 0],
      [0.34, 0],
      [0.34, 0.03],
      [0.32, 0.05],
      [0.32, 0.56],
      [0.35, 0.58],
      [0.35, 0.62],
      [0.3, 0.62],
      [0.3, 0.5],
      [0, 0.5],
    ],
    0xb9bcc0,
    [0, 0, 0],
    'brushed',
    36,
  );
  kit.cylinder(0.295, 0.02, 0x2f9a3c, [0, 0.52, 0], 'gloss', 32);
  kit.box([0.5, 0.3, 0.02], 0xf3e7c9, [0, 0.28, 0.325], 'matte', 0.01);
  kit.box([0.36, 0.14, 0.02], 0x2f9a3c, [0, 0.28, 0.335], 'gloss', 0.01);
  kit.cylinder(0.33, 0.04, 0xb9bcc0, [0.56, 0.02, 0.36], 'brushed', 32);
  kit.cylinder(0.2, 0.01, 0x2f9a3c, [0.58, 0.046, 0.34], 'gloss', 24);
  kit.tube(
    [
      [0.02, 0.5, 0],
      [0.2, 0.86, -0.02],
      [0.36, 1.16, -0.04],
    ],
    0.035,
    0x9a6a38,
    'gloss',
  );
  return kit.build('vernice');
}

/** La lente: manico di legno, anello d'ottone e la foto ingrandita dentro. */
function createLens(detail: Detail, image: HTMLImageElement) {
  const R = 0.5;
  const kit = createKit(1, detail);
  kit.add(new THREE.TorusGeometry(R, 0.045, 12, detail === 'high' ? 48 : 28), 0xc69c45, [0, 0, 0], 'metal');
  const handle = new THREE.CylinderGeometry(0.05, 0.065, 0.62, 16);
  handle.translate(0, -R - 0.36, 0);
  handle.rotateZ(0.7);
  kit.add(handle, 0x6b3f22, [0, 0, 0], 'gloss');
  const group = kit.build('lente');
  const glass = createSheet(R * 2, R * 2, 320, true);
  glass.mesh.geometry.dispose();
  glass.mesh.geometry = new THREE.CircleGeometry(R * 0.97, 40);
  glass.mesh.position.z = 0.005;
  group.add(glass.mesh);
  return {
    group,
    look(x: number, y: number, r: number, over?: (pen: Pen) => void) {
      glass.draw((pen, w) => {
        const zoom = w / (r * 2.1);
        pen.translate(w / 2, w / 2);
        pen.scale(zoom, zoom);
        pen.translate(-x, -y);
        pen.imageSmoothingQuality = 'high';
        if (image.complete && image.naturalWidth) pen.drawImage(image, 0, 0, PHOTO.width, PHOTO.height);
        over?.(pen);
      });
    },
  };
}

function createPhotoHero(detail: Detail, look: string): Hero {
  const plan = PHOTOS[look]!;
  const group = new THREE.Group();
  const stand = createKit(1, detail);
  easel(stand);
  stand.box([PRINT.width + 0.16, PRINT.height + 0.16, 0.03], 0xf4efe4, [0, 1.47, 0.02], 'matte', 0.01);
  const tilted = stand.build('cavalletto');
  const print = createSheet(PRINT.width, PRINT.height, PHOTO.width * 2);
  print.mesh.position.set(0, 1.47, 0.038);
  tilted.add(print.mesh);
  tilted.rotation.x = -0.1;
  tilted.position.set(-0.15, 0, -0.55);
  group.add(tilted);

  const ring = createRing(1);
  ring.position.z = 0.05;
  tilted.add(ring);

  const image = new Image();
  let view: EvidenceView | null = null;
  const lens = createLens(detail, image);
  const rest = new THREE.Vector3(1.85, 0.08, 0.2);
  const over = new THREE.Vector3();
  lens.group.scale.setScalar(0.9);
  group.add(lens.group);

  const shot = look === 'photo' ? camera(detail) : null;
  if (shot) {
    shot.group.position.set(-2.05, 0, 0.25);
    shot.group.rotation.y = 0.35;
    group.add(shot.group);
  }
  // La foto delle 9, con il cartello ancora al suo posto, e la vernice trovata nella serra.
  const before = look === 'sign' ? createSheet(1.36, 0.945, PHOTO.width) : null;
  const pot = before ? paintPot(detail) : null;
  if (before && pot) {
    before.mesh.position.set(-1.75, 0.72, 0.32);
    before.mesh.rotation.set(-0.35, 0.22, 0.05);
    pot.position.set(1.72, 0, -0.15);
    group.add(before.mesh, pot);
  }

  let marked: Id | '' = '';
  let using = false;
  const paint = () => {
    if (!view) return;
    const now = view;
    print.draw((pen, w, h) => {
      pen.scale(w / PHOTO.width, h / PHOTO.height);
      pen.fillStyle = '#6b5a48';
      pen.fillRect(0, 0, PHOTO.width, PHOTO.height);
      if (image.complete && image.naturalWidth) pen.drawImage(image, 0, 0, PHOTO.width, PHOTO.height);
      plan.over?.(pen, now);
      if (now.right !== null) stamp(pen, PHOTO.width - 74, 72, 52, now.right);
    });
    before?.draw((pen, w, h) => {
      pen.fillStyle = '#f4efe4';
      pen.fillRect(0, 0, w, h);
      pen.scale(w / PHOTO.width, h / PHOTO.height);
      pen.beginPath();
      pen.rect(20, 20, PHOTO.width - 40, PHOTO.height - 40);
      pen.clip();
      if (image.complete && image.naturalWidth) pen.drawImage(image, 0, 0, PHOTO.width, PHOTO.height);
      board(pen, 'old');
      pen.translate(-18, -14);
      dated(pen, '09:00');
    });
    const at = plan.lens && plan.marks[plan.lens];
    if (at) lens.look(...at, (pen) => plan.over?.(pen, now));
  };
  image.onload = paint;
  image.src = plan.url;

  return {
    group,
    show(next) {
      view = next;
      // Il cerchio sta sull'ultima cosa letta fra quelle che si vedono nella foto.
      marked = next.cards.filter((card) => card.value && plan.marks[card.id]).at(-1)?.id ?? '';
      if (next.right) marked = '';
      using = !!plan.lens && read(next, plan.lens) && next.right === null;
      const mark = marked && plan.marks[marked];
      if (mark) {
        const [x, y] = spot(mark[0], mark[1]);
        ring.position.set(x, 1.47 + y, 0.05);
        ring.scale.setScalar((mark[2] / PHOTO.width) * PRINT.width);
      }
      const at = using && plan.marks[plan.lens!];
      if (at) {
        const [x, y] = spot(at[0], at[1]);
        over.set(x + tilted.position.x, 1.47 + y - 0.02, tilted.position.z + 0.34);
      }
      if (before) before.mesh.visible = read(next, 'nove') || read(next, 'undicif');
      if (pot) pot.visible = read(next, 'serra') || next.mood === 'parla';
      shot?.draw(read(next, 'macchina'));
      paint();
    },
    pose(settle, time) {
      const u = ease(settle);
      ring.visible = marked !== '' && marked !== plan.lens;
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(time * 4) * 0.2;
      const goal = using ? over : rest;
      lens.group.position.lerp(goal, settle >= 1 ? 1 : 0.16);
      lens.group.rotation.x = using ? lens.group.rotation.x * (1 - u) : -1.25;
      if (pot) pot.scale.setScalar(pot.visible ? 0.6 + 0.4 * u : 1);
    },
  };
}

const HEROES: Record<string, (detail: Detail) => Hero> = {
  photo: (detail) => createPhotoHero(detail, 'photo'),
  drawer: (detail) => createPhotoHero(detail, 'drawer'),
  sign: (detail) => createPhotoHero(detail, 'sign'),
  login: createLaptop,
  holiday: createPhone,
  blackout: createBlackout,
  washing: createWashing,
  airflow: createAirflow,
  fault: createFault,
  channels: createChannels,
  reception: createReception,
  dizzy: createDizzy,
  guests: createGuests,
};

export const hasEvidence = (look: string): boolean => look in HEROES;

export interface Evidence {
  group: THREE.Group;
  show(view: EvidenceView): void;
  /** Il cartellino toccato: leggerlo. */
  pick(ray: THREE.Raycaster): SimAction | null;
  update(delta: number): void;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

function paintCard(pen: Pen, w: number, h: number, card: Card): void {
  const open = card.value !== '';
  rounded(pen, 0, 0, w, h, 18, open ? CREAM : '#3a2c20');
  rounded(pen, 0, 0, 16, h, 0, open ? '#8fbf2a' : ORANGE);
  if (!open) {
    // Chiuso: il nome, e una lente che invita a leggerlo.
    pen.fillStyle = CREAM;
    write(pen, card.name, { x: 40, y: h / 2 - 32, width: w - 150, size: 56, lines: 2 });
    pen.strokeStyle = ORANGE;
    pen.lineWidth = 11;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.arc(w - 72, h / 2 - 8, 26, 0, Math.PI * 2);
    pen.moveTo(w - 52, h / 2 + 12);
    pen.lineTo(w - 32, h / 2 + 32);
    pen.stroke();
    return;
  }
  pen.fillStyle = '#a04e08';
  write(pen, card.name, { x: 40, y: 20, width: w - 60, size: 36, lines: 1 });
  pen.fillStyle = INK;
  write(pen, card.value, { x: 40, y: 66, width: w - 60, size: 46, lines: 3 });
}

export function createEvidence(detail: Detail, look: string, calm: boolean): Evidence {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3);
  const desk = createKit(1, detail);
  desk.box([7, 0.1, 4], 0x2f3b36, [0, -0.06, 0.1], 'rubber', 0.04);
  group.add(wall, desk.build('banco'));

  const hero = HEROES[look]!(detail);
  group.add(hero.group);

  const cards = [0, 1, 2].map((i) => {
    const holder = new THREE.Group();
    const sheet = createSheet(CARD.width, CARD.height, 560);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(CARD.width, CARD.height, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x2a1d12, roughness: 0.7 }),
    );
    back.position.z = -0.02;
    back.castShadow = true;
    holder.add(back, sheet.mesh);
    holder.position.set((i - 1) * (CARD.width + 0.1), 0.16, 1.5);
    group.add(holder);
    return { holder, sheet, back, id: '', text: '', turn: 1 };
  });

  let settle = 1;
  let time = 0;
  let last = '';
  const TILT = -0.8;

  return {
    group,
    show(view) {
      const key = `${view.mood}|${view.cards.map((card) => card.id + card.value).join('|')}`;
      if (key === last) return;
      const first = last === '';
      last = key;
      settle = calm || first ? 1 : 0;
      cards.forEach((slot, i) => {
        const card = view.cards[i];
        slot.holder.visible = !!card;
        if (!card) return;
        const text = card.id + card.value;
        if (text === slot.text) return;
        slot.turn = calm || first ? 1 : 0;
        slot.id = card.id;
        slot.text = text;
        slot.sheet.draw((pen, w, h) => paintCard(pen, w, h, card));
      });
      hero.show(view);
      hero.pose(settle, calm ? 0 : time);
    },
    pick(ray) {
      const slot = cards.find(
        ({ holder, back }) => holder.visible && ray.intersectObject(back, false).length > 0,
      );
      return slot ? { type: 'read', id: slot.id } : null;
    },
    update(delta) {
      if (!calm) time += delta;
      settle = Math.min(1, settle + delta / (hero.seconds ?? SETTLE));
      hero.pose(settle, time);
      for (const slot of cards) {
        slot.turn = Math.min(1, slot.turn + delta / 0.45);
        slot.holder.rotation.x = TILT + (1 - ease(slot.turn)) * Math.PI;
      }
    },
    focus: () => ({
      center: new THREE.Vector3(0, 1.06, 0.25),
      radius: 1.74,
      direction: new THREE.Vector3(0, 0.36, 1),
    }),
  };
}
