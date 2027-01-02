// Il portatile con il registro degli accessi e il telefono di Vera: gli schermi cambiano con le letture e le scelte.

import * as THREE from 'three';
import { createKit, type Detail } from '../../explorer/kit';
import type { EvidenceView, Hero } from './evidence';
import { CREAM, createSheet, INK, LIME, NIGHT, ORANGE, rounded, stamp, write, type Pen } from '../paper';

const DIM = '#8c8a7c';
const PANEL = '#1d231a';
const card = (view: EvidenceView, id: string) => view.cards.find((item) => item.id === id);
const read = (view: EvidenceView, id: string) => !!card(view, id)?.value;

export const mono = (pen: Pen, size: number) => (pen.font = `700 ${size}px 'CG Share Tech Mono', monospace`);

export function line(
  pen: Pen,
  width: number,
  color: string,
  ...points: readonly (readonly [number, number])[]
): void {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.lineCap = pen.lineJoin = 'round';
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.stroke();
}

export function dot(pen: Pen, x: number, y: number, r: number, color: string): void {
  pen.fillStyle = color;
  pen.beginPath();
  pen.arc(x, y, r, 0, Math.PI * 2);
  pen.fill();
}

/** Gli apparecchi del registro: portatile, telefono, sconosciuto. */
function device(pen: Pen, kind: 'laptop' | 'phone' | 'unknown', x: number, y: number, color: string): void {
  pen.save();
  pen.translate(x, y);
  if (kind === 'laptop') {
    pen.strokeStyle = color;
    pen.lineWidth = 6;
    pen.strokeRect(-26, -22, 52, 34);
    line(pen, 7, color, [-38, 20], [38, 20]);
  } else if (kind === 'phone') {
    pen.strokeStyle = color;
    pen.lineWidth = 6;
    pen.strokeRect(-15, -28, 30, 54);
    dot(pen, 0, 17, 3.5, color);
  } else {
    pen.setLineDash([9, 8]);
    pen.strokeStyle = color;
    pen.lineWidth = 6;
    pen.strokeRect(-26, -26, 52, 52);
    pen.setLineDash([]);
    pen.fillStyle = color;
    write(pen, '?', { x: -26, y: -21, width: 52, size: 42, align: 'center' });
  }
  pen.restore();
}

/** Un lucchetto: chiuso o aperto. */
function padlock(pen: Pen, x: number, y: number, size: number, closed: boolean, color: string): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 100, size / 100);
  pen.strokeStyle = color;
  pen.lineWidth = 13;
  pen.lineCap = 'round';
  pen.beginPath();
  if (closed) {
    pen.moveTo(-26, 0);
    pen.lineTo(-26, -22);
    pen.arc(0, -22, 26, Math.PI, 0);
    pen.lineTo(26, 0);
  } else {
    pen.moveTo(26, 0);
    pen.lineTo(26, -34);
    pen.arc(52, -34, 26, Math.PI, 0);
    pen.lineTo(78, -24);
  }
  pen.stroke();
  rounded(pen, -42, -2, 84, 62, 10, color);
  dot(pen, 0, 24, 9, NIGHT);
  line(pen, 8, NIGHT, [0, 26], [0, 42]);
  pen.restore();
}

/** Un visino: la testa e le spalle, come nelle rubriche. */
function person(pen: Pen, x: number, y: number, r: number, skin: string, shirt: string, hair: string): void {
  pen.save();
  pen.beginPath();
  pen.arc(x, y, r, 0, Math.PI * 2);
  pen.fillStyle = '#4a4636';
  pen.fill();
  pen.clip();
  dot(pen, x, y + r * 1.05, r * 0.72, shirt);
  dot(pen, x, y - r * 0.2, r * 0.5, hair);
  dot(pen, x, y - r * 0.08, r * 0.42, skin);
  pen.restore();
}
type Face = readonly [skin: string, shirt: string, hair: string];
const VERA: Face = ['#7a4a30', '#1f8a63', '#1f1512'];
const ROCCO: Face = ['#d9a47c', '#c8412f', '#5a3a22'];

// ---------------------------------------------------------------- il portatile

function paintLog(pen: Pen, w: number, h: number, view: EvidenceView): void {
  rounded(pen, 0, 0, w, h, 0, NIGHT);
  rounded(pen, 0, 0, w, 74, 0, PANEL);
  person(pen, 46, 37, 26, ...VERA);
  for (let i = 0; i < 3; i++) dot(pen, w - 34 - i * 34, 37, 9, i ? '#3c4636' : ORANGE);
  if (view.right) {
    padlock(pen, w / 2, h * 0.5, 190, true, LIME);
    for (const [x, kind] of [
      [w * 0.2, 'laptop'],
      [w * 0.8, 'phone'],
    ] as const)
      device(pen, kind, x, h * 0.56, LIME);
    line(pen, 5, LIME, [w * 0.27, h * 0.56], [w * 0.36, h * 0.56]);
    line(pen, 5, LIME, [w * 0.64, h * 0.56], [w * 0.74, h * 0.56]);
    return;
  }
  if (view.right === false) {
    // La porta resta aperta: lo sconosciuto è dentro insieme a Vera.
    padlock(pen, w * 0.4, h * 0.56, 170, false, ORANGE);
    device(pen, 'unknown', w * 0.78, h * 0.58, ORANGE);
    line(pen, 5, ORANGE, [w * 0.7, h * 0.58], [w * 0.58, h * 0.58]);
    return;
  }
  const rows = [
    ['laptop', '08:31', false],
    ['phone', '18:04', false],
    [read(view, 'da') ? 'unknown' : 'laptop', read(view, 'ora') ? '03:12' : '--:--', true],
  ] as const;
  rows.forEach(([kind, hour, odd], i) => {
    const y = 104 + i * 112;
    const lit = odd && (read(view, 'ora') || read(view, 'da'));
    rounded(pen, 24, y, w - 48, 96, 14, lit ? '#4a2408' : PANEL);
    const color = lit ? '#ffab4a' : odd ? DIM : '#c9d6a8';
    device(pen, kind, 90, y + 48, color);
    pen.fillStyle = color;
    mono(pen, 62);
    pen.textAlign = 'left';
    pen.textBaseline = 'middle';
    pen.fillText(hour, 170, y + 50);
    if (odd) {
      // Nella notte: la luna; e Vera che dorme, quando lo si sa.
      if (read(view, 'ora')) {
        dot(pen, 410, y + 48, 24, '#ffd98a');
        dot(pen, 421, y + 40, 21, lit ? '#4a2408' : PANEL);
      }
      if (read(view, 'vera')) {
        person(pen, w - 150, y + 48, 32, ...VERA);
        pen.fillStyle = '#ffd98a';
        mono(pen, 38);
        pen.fillText('z', w - 104, y + 42);
        mono(pen, 26);
        pen.fillText('z', w - 78, y + 24);
      }
    } else {
      person(pen, w - 150, y + 48, 30, ...VERA);
      line(pen, 9, LIME, [w - 92, y + 50], [w - 78, y + 64], [w - 52, y + 32]);
    }
  });
}

export function createLaptop(detail: Detail): Hero {
  const group = new THREE.Group();
  const body = createKit(1, detail);
  body.box([2.9, 0.09, 1.25], 0x6f7378, [0, 0.07, 0], 'brushed', 0.04);
  for (let row = 0; row < 4; row++)
    for (let key = 0; key < 13; key++)
      body.box([0.17, 0.03, 0.13], 0x1d1f22, [(key - 6) * 0.2, 0.125, -0.36 + row * 0.17], 'rubber', 0.015);
  body.box([0.8, 0.012, 0.36], 0x5d6166, [0, 0.12, 0.38], 'metal', 0.01);
  group.add(body.build('portatile'));

  const lidKit = createKit(1, detail);
  lidKit.box([2.9, 1.86, 0.07], 0x6f7378, [0, 0.95, 0], 'brushed', 0.05);
  lidKit.box([2.76, 1.72, 0.02], 0x0c0d0f, [0, 0.96, 0.036], 'gloss', 0.03);
  const lid = lidKit.build('schermo');
  const screen = createSheet(2.6, 1.56, 900, true);
  screen.mesh.position.set(0, 0.98, 0.05);
  lid.add(screen.mesh);
  lid.position.set(0, 0.11, -0.6);
  lid.rotation.x = -0.16;
  group.add(lid);
  group.position.set(0, 0, -0.1);
  group.rotation.y = 0.06;

  // La sveglia ferma sull'ora dell'accesso, e la tazza.
  const clockKit = createKit(1, detail);
  clockKit.box([0.86, 0.46, 0.34], 0xe8740c, [0, 0.27, 0], 'gloss', 0.08);
  clockKit.box([0.74, 0.32, 0.03], 0x0f130b, [0, 0.28, 0.16], 'gloss', 0.02);
  clockKit.cylinder(0.1, 0.05, 0x2a2622, [0, 0.52, 0], 'rubber', 24);
  const alarm = clockKit.build('sveglia');
  const face = createSheet(0.68, 0.27, 260, true);
  face.mesh.position.set(0, 0.28, 0.18);
  alarm.add(face.mesh);
  alarm.position.set(2.15, 0, 0.15);
  alarm.rotation.y = -0.38;
  const mug = createKit(1, detail);
  mug.lathe(
    [
      [0, 0],
      [0.24, 0],
      [0.27, 0.05],
      [0.27, 0.56],
      [0.24, 0.56],
      [0.23, 0.1],
      [0, 0.1],
    ],
    0xf3e7c9,
    [0, 0, 0],
    'gloss',
    36,
  );
  mug.cylinder(0.232, 0.01, 0x3a2114, [0, 0.46, 0], 'gloss', 32);
  mug.tube(
    [
      [-0.26, 0.44, 0],
      [-0.44, 0.4, 0],
      [-0.44, 0.18, 0],
      [-0.26, 0.14, 0],
    ],
    0.035,
    0xf3e7c9,
    'gloss',
  );
  const cup = mug.build('tazza');
  cup.position.set(-2.1, 0, 0.2);
  group.add(alarm, cup);

  let night = false;
  return {
    group,
    show(view) {
      screen.draw((pen, w, h) => paintLog(pen, w, h, view));
      night = read(view, 'ora');
      face.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 0, NIGHT);
        pen.fillStyle = night ? '#ff9a2e' : '#3c4a24';
        mono(pen, 92);
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText(night ? '03:12' : '--:--', w / 2, h / 2 + 4);
      });
    },
    pose(settle, time) {
      // La sveglia trilla appena si legge l'ora.
      alarm.rotation.z = night && settle < 1 ? Math.sin(time * 60) * 0.05 * (1 - settle) : 0;
    },
  };
}

// ---------------------------------------------------------------- il telefono

/** Prima delle ferie: il calendario delle consegne, e quanto dell'account si presta. */
function paintBefore(pen: Pen, w: number, view: EvidenceView): void {
  person(pen, 90, 120, 46, ...(read(view, 'chi') ? ROCCO : VERA));
  line(pen, 7, DIM, [160, 120], [w - 110, 120]);
  padlock(pen, w - 76, 108, 62, view.right !== false, view.right === false ? ORANGE : LIME);
  const open = read(view, 'serve');
  for (let row = 0; row < 4; row++)
    for (let day = 0; day < 5; day++) {
      const due = (row * 5 + day) % 4 === 1;
      const x = 34 + day * 84;
      const y = 210 + row * 82;
      rounded(pen, x, y, 74, 70, 10, due && open ? LIME : PANEL);
      if (due && open) {
        pen.strokeStyle = NIGHT;
        pen.lineWidth = 6;
        pen.strokeRect(x + 20, y + 22, 34, 30);
        line(pen, 6, NIGHT, [x + 20, y + 32], [x + 54, y + 32]);
      }
    }
  // Posta, conti e chiavi: fuori dal calendario, e chiusi.
  const inside = read(view, 'dentro');
  [0, 1, 2].forEach((i) => {
    const x = 34 + i * 142;
    const bad = view.right === false;
    rounded(pen, x, 560, 124, 124, 16, inside ? (bad ? '#4a2408' : '#2c3324') : PANEL);
    const color = inside ? (bad ? '#ffab4a' : '#c9d6a8') : '#4a5140';
    if (i === 0) {
      pen.strokeStyle = color;
      pen.lineWidth = 6;
      pen.strokeRect(x + 30, 596, 64, 46);
      line(pen, 6, color, [x + 30, 598], [x + 62, 624], [x + 94, 598]);
    } else if (i === 1) {
      for (const [n, tall] of [26, 44, 60].entries())
        rounded(pen, x + 30 + n * 23, 650 - tall, 16, tall, 3, color);
    } else {
      pen.strokeStyle = color;
      pen.lineWidth = 8;
      pen.beginPath();
      pen.arc(x + 44, 622, 15, 0, Math.PI * 2);
      pen.stroke();
      line(pen, 8, color, [x + 60, 622], [x + 98, 622], [x + 98, 636]);
      line(pen, 8, color, [x + 82, 622], [x + 82, 634]);
    }
  });
}

/** Durante: il messaggio che mette fretta, da un numero mai visto. */
function paintDuring(pen: Pen, w: number, view: EvidenceView): void {
  const known = read(view, 'numero');
  if (view.right) {
    // Si chiama Vera al numero di sempre.
    person(pen, w / 2, 250, 120, ...VERA);
    for (const [i, alpha] of [0.9, 0.5, 0.25].entries()) {
      pen.globalAlpha = alpha;
      pen.strokeStyle = LIME;
      pen.lineWidth = 7;
      pen.beginPath();
      pen.arc(w / 2, 250, 142 + i * 26, 0, Math.PI * 2);
      pen.stroke();
    }
    pen.globalAlpha = 1;
    dot(pen, w / 2, 590, 62, LIME);
    pen.save();
    pen.translate(w / 2, 590);
    pen.rotate(-0.75);
    line(pen, 17, NIGHT, [-24, 12], [-24, 0], [24, 0], [24, 12]);
    pen.restore();
    return;
  }
  if (known) {
    dot(pen, 84, 120, 46, '#4a2408');
    pen.fillStyle = '#ffab4a';
    write(pen, '?', { x: 38, y: 88, width: 92, size: 62, align: 'center' });
  } else dot(pen, 84, 120, 46, '#4a4636');
  pen.fillStyle = known ? '#ffab4a' : DIM;
  mono(pen, 42);
  pen.textAlign = 'left';
  pen.textBaseline = 'middle';
  pen.fillText('+·· ··· ····', 152, 122);
  const bubble = (y: number, tall: number, text: string, hot: boolean) => {
    rounded(pen, 30, y, w - 84, tall, 26, hot ? '#f0b48a' : CREAM);
    pen.fillStyle = INK;
    if (text) write(pen, text, { x: 58, y: y + 26, width: w - 140, size: 44, lines: 3 });
    else for (const i of [0, 1, 2]) dot(pen, 84 + i * 40, y + tall / 2, 11, '#a08a68');
  };
  bubble(206, 190, card(view, 'testo')?.value ?? '', false);
  bubble(418, 150, card(view, 'fretta')?.value ?? '', read(view, 'fretta'));
  // Sei caselle: il codice che nessuno deve chiedere.
  for (let i = 0; i < 6; i++) {
    rounded(pen, 34 + i * 70, 606, 58, 76, 10, view.right === false ? '#4a2408' : PANEL);
    dot(pen, 63 + i * 70, 644, 8, view.right === false ? '#ffab4a' : DIM);
  }
}

/** Dopo: Vera è tornata, e l'accesso di Rocco è ancora acceso. */
function paintAfter(pen: Pen, w: number, view: EvidenceView): void {
  const rows = [
    [VERA, true, read(view, 'ritorno')],
    [ROCCO, view.right !== true, read(view, 'ancora')],
  ] as const;
  rows.forEach(([who, on, known], i) => {
    const y = 110 + i * 190;
    const odd = i === 1 && known && on;
    rounded(pen, 24, y, w - 48, 164, 22, odd ? '#4a2408' : PANEL);
    person(pen, 104, y + 82, 54, ...who);
    const color = !known ? '#4a5140' : on ? (i ? ORANGE : LIME) : '#6a705c';
    rounded(pen, w - 184, y + 50, 124, 64, 32, color);
    dot(pen, known && !on ? w - 152 : w - 92, y + 82, 25, CREAM);
  });
  // Il registro degli ingressi: una riga di presenze regolari.
  const quiet = read(view, 'registro');
  for (let i = 0; i < 6; i++) {
    const tall = [70, 104, 86, 110, 78, 96][i]!;
    rounded(pen, 46 + i * 68, 670 - tall, 42, tall, 8, quiet ? '#8fbf2a' : PANEL);
  }
}

export function createPhone(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([1.56, 2.62, 0.13], 0x22252a, [0, 1.42, 0], 'gloss', 0.09);
  kit.box([1.6, 2.5, 0.07], 0xb9bcc0, [0, 1.42, 0], 'brushed', 0.03);
  // Il sostegno di legno.
  kit.box([1.3, 0.16, 0.62], 0x8a5a30, [0, 0.08, 0.02], 'matte', 0.04);
  kit.box([1.3, 0.14, 0.1], 0x9a6a38, [0, 0.2, 0.17], 'matte', 0.03);
  const phone = kit.build('telefono');
  const screen = createSheet(1.42, 2.38, 460, true);
  screen.mesh.position.set(0, 1.45, 0.07);
  phone.add(screen.mesh);
  phone.position.set(0, 0, -0.35);
  phone.rotation.x = -0.1;
  group.add(phone);

  // La cartolina dal mare, appoggiata al suo ceppo.
  const post = new THREE.Group();
  const postcard = createSheet(1.5, 1.04, 520);
  postcard.mesh.position.set(0, 0.62, 0);
  const stump = createKit(1, detail);
  stump.box([0.9, 0.14, 0.24], 0x8a5a30, [0, 0.07, 0], 'matte', 0.03);
  stump.box([1.56, 1.1, 0.02], 0xf4efe4, [0, 0.62, -0.015], 'matte', 0.01);
  post.add(stump.build('cartolina'), postcard.mesh);
  post.position.set(-1.85, 0, 0.05);
  post.rotation.set(-0.12, 0.34, 0);
  group.add(post);
  postcard.draw((pen, w, h) => {
    const sky = pen.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, '#6fb7d8');
    sky.addColorStop(1, '#ffe2b0');
    pen.fillStyle = sky;
    pen.fillRect(0, 0, w, h);
    dot(pen, w * 0.74, h * 0.3, 34, '#fff3c4');
    const sea = pen.createLinearGradient(0, h * 0.55, 0, h * 0.8);
    sea.addColorStop(0, '#2c8fa8');
    sea.addColorStop(1, '#8fd6cf');
    pen.fillStyle = sea;
    pen.fillRect(0, h * 0.55, w, h * 0.3);
    for (let i = 0; i < 7; i++)
      line(
        pen,
        3,
        'rgba(255, 255, 255, 0.65)',
        [30 + i * 72, h * (0.62 + (i % 3) * 0.05)],
        [66 + i * 72, h * (0.62 + (i % 3) * 0.05)],
      );
    pen.fillStyle = '#ecd29a';
    pen.beginPath();
    pen.moveTo(0, h);
    pen.lineTo(0, h * 0.84);
    pen.quadraticCurveTo(w * 0.5, h * 0.72, w, h * 0.86);
    pen.lineTo(w, h);
    pen.fill();
    // L'ombrellone a spicchi e la sdraio.
    line(pen, 7, '#7a4c26', [w * 0.3, h * 0.92], [w * 0.34, h * 0.42]);
    for (let i = 0; i < 6; i++) {
      pen.fillStyle = i % 2 ? '#f4efe4' : '#e8740c';
      pen.beginPath();
      pen.moveTo(w * 0.34, h * 0.4);
      pen.arc(w * 0.34, h * 0.56, 96, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6);
      pen.fill();
    }
    line(pen, 9, '#c8412f', [w * 0.44, h * 0.8], [w * 0.52, h * 0.9], [w * 0.64, h * 0.9]);
  });

  // Il mazzo di chiavi della bottega, con la targhetta.
  const ring = createKit(1, detail);
  ring.add(new THREE.TorusGeometry(0.2, 0.022, 10, 32).rotateX(Math.PI / 2), 0xb9bcc0, [0, 0.03, 0], 'metal');
  for (const [angle, color, length] of [
    [0.2, 0xc69c45, 0.62],
    [0.75, 0xb9bcc0, 0.54],
    [-0.4, 0xc69c45, 0.5],
  ] as const) {
    ring.place(new THREE.Matrix4().makeRotationY(angle));
    ring.cylinder(0.15, 0.045, color, [0.36, 0.05, 0], 'metal', 24);
    ring.box([length, 0.04, 0.07], color, [0.46 + length / 2, 0.05, 0], 'metal', 0.01);
    for (const at of [0.62, 0.8, 0.95])
      ring.box([0.06, 0.04, 0.1], color, [0.4 + length * at, 0.05, 0.07], 'metal', 0.01);
  }
  ring.place(null);
  ring.box([0.5, 0.05, 0.28], 0xe8740c, [-0.42, 0.05, 0.05], 'gloss', 0.02);
  const keys = ring.build('chiavi');
  keys.position.set(1.55, 0, 0.1);
  keys.rotation.y = 0.35;
  group.add(keys);

  let asks = false;
  return {
    group,
    show(view) {
      const during = !!card(view, 'testo');
      const after = !!card(view, 'ancora');
      asks = during && view.right === null;
      screen.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 0, NIGHT);
        pen.fillStyle = DIM;
        mono(pen, 28);
        pen.textAlign = 'left';
        pen.textBaseline = 'middle';
        pen.fillText(during ? '14:07' : '09:30', 30, 32);
        rounded(pen, w - 78, 20, 46, 22, 5, '#8fbf2a');
        if (during) paintDuring(pen, w, view);
        else if (after) paintAfter(pen, w, view);
        else paintBefore(pen, w, view);
        if (view.right !== null) stamp(pen, w - 76, h - 84, 52, view.right);
      });
    },
    pose(settle, time) {
      // Il messaggio arriva: il telefono vibra.
      phone.rotation.z = asks && settle < 1 ? Math.sin(time * 70) * 0.018 * (1 - settle) : 0;
    },
  };
}
