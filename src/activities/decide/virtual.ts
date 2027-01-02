// I banchi della realtà virtuale: gli occhi che corrono mentre il corpo sta fermo, e una stanza adatta a tre ospiti.

import * as THREE from 'three';
import { createKit, type Detail, type Vec } from '../../explorer/kit';
import { createSheet, CREAM, INK, LIME, NIGHT, ORANGE, rounded, type Pen } from '../paper';
import type { EvidenceView, Hero } from './evidence';
import { createFlow, createGlow, ease, mix } from './moving';
import { dot, line } from './screens';

const GREEN = 0x9be02a;
const AMBER = 0xff9a2e;
const RED = 0xff4a22;
const read = (view: EvidenceView, id: string) =>
  view.cards.some((card) => card.id === id && card.value !== '');

/** Il visore, visto da davanti: guscio, lenti scure, cinghia. */
function headset(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([0.92, 0.5, 0.34], 0xeeeae0, [0, 0, 0], 'gloss', 0.15);
  kit.box([0.8, 0.38, 0.05], 0x14171b, [0, 0, 0.17], 'gloss', 0.1);
  for (const x of [-0.28, 0.28]) kit.cylinder(0.001, 0.001, 0x14171b, [x, 0, 0.2], 'gloss', 6);
  for (const [x, y] of [
    [-0.32, 0.12],
    [0.32, 0.12],
    [-0.32, -0.12],
    [0.32, -0.12],
  ] as const)
    kit.add(new THREE.SphereGeometry(0.03, 12, 8), 0x3f8fa8, [x, y, 0.19], 'gloss');
  kit.tube(
    [
      [-0.44, 0.02, -0.05],
      [-0.52, 0.06, -0.4],
      [-0.3, 0.1, -0.72],
      [0.3, 0.1, -0.72],
      [0.52, 0.06, -0.4],
      [0.44, 0.02, -0.05],
    ],
    0.045,
    0x2a2622,
    'rubber',
  );
  return kit.build('visore');
}

// ---------------------------------------------------------------- perché gira la testa

const FRAMES = 11;

export function createDizzy(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // La finestra: ciò che vede l'ospite dentro il visore.
  const [W, H, Y] = [2.7, 1.5, 1.42];
  for (const y of [Y - H / 2 - 0.1, Y + H / 2 + 0.1])
    kit.box([W + 0.42, 0.22, 0.5], 0xeeeae0, [0, y, -0.45], 'gloss', 0.1);
  for (const x of [-W / 2 - 0.1, W / 2 + 0.1])
    kit.box([0.22, H + 0.42, 0.5], 0xeeeae0, [x, Y, -0.45], 'gloss', 0.1);
  for (const x of [-W / 2 - 0.02, W / 2 + 0.02])
    kit.box([0.06, H, 0.46], 0x14171b, [x, Y, -0.42], 'rubber', 0.01);
  for (const y of [Y - H / 2 - 0.02, Y + H / 2 + 0.02])
    kit.box([W, 0.06, 0.46], 0x14171b, [0, y, -0.42], 'rubber', 0.01);
  for (const x of [-W / 2 - 0.16, W / 2 + 0.16])
    kit.box([0.12, 0.6, 0.3], 0x2a2622, [x, Y, -0.55], 'rubber', 0.04);
  for (const x of [-0.9, 0.9]) kit.box([0.2, 0.5, 0.4], 0x2a2622, [x, 0.24, -0.5], 'rubber', 0.04);
  kit.box([2.4, 0.08, 0.7], 0x2a2622, [0, 0.04, -0.45], 'rubber', 0.03);
  group.add(kit.build('visore'));

  // Il corridoio: cornici che vengono incontro, strette in fondo. Sta tutto dietro la finestra.
  const world = new THREE.Group();
  world.position.set(0, Y, -0.5);
  group.add(world);
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(2.95, 1.75),
    new THREE.MeshBasicMaterial({ color: 0x130f2c, toneMapped: false }),
  );
  back.position.set(0, Y, -0.66);
  group.add(back);
  const edge = new THREE.TorusGeometry(1, 0.032, 4, 4);
  edge.rotateZ(Math.PI / 4);
  const frames = new THREE.InstancedMesh(edge, new THREE.MeshBasicMaterial({ toneMapped: false }), FRAMES);
  frames.frustumCulled = false;
  world.add(frames);
  const matrix = new THREE.Matrix4();
  const shade = new THREE.Color();
  // L'arco del salto breve, con il punto dove si arriva.
  const arc = createFlow(
    [
      [-0.75, -0.62, 0.22],
      [-0.3, 0.1, 0.18],
      [0.25, 0.14, 0.14],
      [0.62, -0.42, 0.1],
    ],
    GREEN,
    12,
    0.045,
  );
  const landing = createGlow(
    new THREE.TorusGeometry(0.24, 0.03, 10, 36).rotateX(-1.2),
    GREEN,
    [0.64, -0.5, 0.14],
    0.8,
  );
  world.add(arc.mesh, landing.group);

  // La livella è l'orecchio interno: se sei fermo la bolla sta in mezzo.
  const level = createKit(1, detail);
  level.box([1.3, 0.24, 0.3], 0xe8740c, [0, 0.13, 0], 'gloss', 0.05);
  level.box([0.62, 0.05, 0.16], 0x14171b, [0, 0.24, 0], 'matte', 0.02);
  for (const x of [-0.5, 0.5]) level.box([0.14, 0.02, 0.2], 0xf3e7c9, [x, 0.255, 0], 'matte', 0.005);
  const spirit = level.build('livella');
  const tube = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.46, 8, 20).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x8fd42a,
      emissive: 0x5f9a14,
      emissiveIntensity: 0.5,
      roughness: 0.08,
      transparent: true,
      opacity: 0.8,
    }),
  );
  tube.position.set(0, 0.29, 0.03);
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 18, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfafff0,
      roughness: 0.1,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
    }),
  );
  bubble.scale.set(1.7, 0.8, 1);
  bubble.position.set(0, 0.335, 0.07);
  spirit.add(tube, bubble);
  for (const x of [-0.11, 0.11]) {
    const mark = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.008, 6, 24).rotateY(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x14171b }),
    );
    mark.position.set(x, 0.29, 0.03);
    spirit.add(mark);
  }
  spirit.position.set(0, 0, 0.45);
  spirit.rotation.x = 0.28;
  group.add(spirit);

  // La pausa: un bicchiere d'acqua.
  const rest = createKit(1, detail);
  rest.cylinder(0.3, 0.03, 0x8a5a30, [0, 0.015, 0], 'gloss', 32);
  rest.cylinder(0.125, 0.3, 0x8fd0e8, [0, 0.19, 0], 'gloss', 28);
  const pause = rest.build('pausa');
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.14, 0.46, 32, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.3,
      roughness: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  cup.position.y = 0.26;
  pause.add(cup);
  pause.position.set(1.55, 0, 0.4);
  group.add(pause);
  const alarm = createGlow(new THREE.SphereGeometry(0.07, 16, 12), GREEN, [-1.55, 0.3, 0.4], 0.7);
  const post = createKit(1, detail);
  post.cylinder(0.16, 0.05, 0x2a2622, [-1.55, 0.03, 0.4], 'rubber', 24);
  post.cylinder(0.03, 0.22, 0xb9bcc0, [-1.55, 0.14, 0.4], 'metal', 12);
  group.add(post.build('spia'), alarm.group);

  let view: EvidenceView | null = null;
  let travelled = 0;
  let before = 0;
  return {
    group,
    seconds: 1.3,
    show(next) {
      view = next;
      const good = next.mood === 'salti';
      arc.mesh.visible = landing.group.visible = good;
    },
    pose(settle, time) {
      if (!view) return;
      const u = ease(settle);
      const { mood } = view;
      const runs = read(view, 'occhi') || view.right !== null;
      const speed = mood === 'correre' ? 1.5 : mood === 'salti' ? 0 : runs ? 0.55 : 0.08;
      travelled += Math.max(0, time - before) * speed;
      before = time;
      // A scatti: l'immagine resta indietro e poi salta.
      const late = (read(view, 'ritardo') && mood !== 'salti') || mood === 'insisto';
      const shown = late ? Math.floor(travelled * 7) / 7 : travelled;
      for (let i = 0; i < FRAMES; i++) {
        const at = (i / FRAMES + shown) % 1;
        // La prospettiva è nella misura: vicino è grande e in avanti.
        const near = 1 / (1 + (1 - at) * 7);
        const size = near * 1.45;
        matrix.makeScale(size * 1.16, size * 0.72, 1).setPosition(0, 0, -0.14 + at * 0.1);
        frames.setMatrixAt(i, matrix);
        // Nasce nel buio in fondo e svanisce prima di uscire dalla finestra.
        const pale = Math.min(1, at * 1.5, (1 - at) * 9);
        frames.setColorAt(
          i,
          shade.setHSL(mood === 'salti' ? 0.45 : 0.74 - at * 0.16, 0.85, 0.1 + pale * 0.52),
        );
      }
      frames.instanceMatrix.needsUpdate = true;
      frames.instanceColor!.needsUpdate = true;
      const sway = mood === 'scuoti' ? 0.13 : mood === 'insisto' ? 0.08 : mood === 'correre' ? 0.07 : 0;
      world.rotation.z = Math.sin(time * (mood === 'scuoti' ? 2.6 : 1.7)) * sway * u;
      if (mood === 'salti') {
        arc.run(time, 0.42);
        landing.set(0.75 + 0.25 * Math.sin(time * 5));
      }
      // La bolla non si muove mai: è questo il disaccordo.
      const ear = read(view, 'orecchio') || view.right !== null;
      tube.material.emissiveIntensity = ear ? 1.1 + 0.3 * Math.sin(time * 4) : 0.35;
      const bad = view.right === false;
      alarm.set(
        bad ? 0.6 + 0.4 * Math.sign(Math.sin(time * 9)) : view.right ? 1 : 0.25,
        bad ? RED : view.right ? GREEN : AMBER,
      );
      pause.visible = mood === 'salti';
      pause.scale.setScalar(0.5 + 0.5 * u);
    },
  };
}

// ---------------------------------------------------------------- una stanza per tutti

type Who = 'sara' | 'nico' | 'ale';
const GUESTS: readonly Who[] = ['sara', 'nico', 'ale'];
/** Chi riesce a giocare con ogni idea. */
const WORKS: Record<string, Record<Who, boolean>> = {
  cammina: { sara: false, nico: true, ale: true },
  alto: { sara: false, nico: true, ale: false },
  tutti: { sara: true, nico: true, ale: true },
  veloce: { sara: true, nico: false, ale: false },
};

/** Il cartello di ogni ospite: la sedia, la testa che gira, l'orecchio. */
function paintGuest(pen: Pen, w: number, h: number, who: Who, known: boolean, good: boolean | null): void {
  rounded(pen, 0, 0, w, h, 26, good === null ? CREAM : good ? '#dff0b4' : '#f4c0a4');
  const ink = known ? INK : '#b7a581';
  const [x, y] = [w / 2, h / 2];
  if (!known) {
    pen.fillStyle = ink;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = "700 190px 'CG Barlow', sans-serif";
    pen.fillText('?', x, y + 10);
  } else if (who === 'sara') {
    // Seduto sulla sua sedia a ruote.
    dot(pen, x - 24, y - 88, 24, ink);
    line(pen, 26, ink, [x - 26, y - 44], [x - 20, y + 14], [x + 40, y + 16], [x + 60, y + 74]);
    line(pen, 16, ink, [x - 22, y - 22], [x + 26, y - 10]);
    pen.strokeStyle = ORANGE;
    pen.lineWidth = 15;
    pen.beginPath();
    pen.arc(x - 18, y + 44, 56, -0.3, 4.1);
    pen.stroke();
  } else if (who === 'nico') {
    // La testa con la spirale.
    pen.strokeStyle = ink;
    pen.lineWidth = 15;
    pen.beginPath();
    pen.arc(x, y + 14, 74, 0, Math.PI * 2);
    pen.stroke();
    pen.strokeStyle = ORANGE;
    pen.lineWidth = 12;
    pen.lineCap = 'round';
    pen.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = i * 0.24;
      const r = 4 + i * 0.72;
      const [px, py] = [x + Math.cos(a) * r, y + 14 + Math.sin(a) * r];
      if (i) pen.lineTo(px, py);
      else pen.moveTo(px, py);
    }
    pen.stroke();
  } else {
    // L'orecchio, con il suono che non arriva.
    pen.strokeStyle = ink;
    pen.lineWidth = 16;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(x - 46, y - 20);
    pen.bezierCurveTo(x - 50, y - 110, x + 62, y - 110, x + 54, y - 16);
    pen.bezierCurveTo(x + 50, y + 30, x + 14, y + 34, x + 12, y + 66);
    pen.bezierCurveTo(x + 8, y + 104, x - 40, y + 104, x - 42, y + 62);
    pen.stroke();
    pen.beginPath();
    pen.moveTo(x - 16, y - 18);
    pen.bezierCurveTo(x - 16, y - 62, x + 26, y - 62, x + 22, y - 18);
    pen.bezierCurveTo(x + 18, y + 6, x - 4, y + 4, x - 8, y + 26);
    pen.stroke();
    line(pen, 15, ORANGE, [x - 84, y + 92], [x + 84, y - 92]);
  }
}

export function createGuests(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // La pedana di prova, tonda, con il bordo di sicurezza.
  kit.cylinder(1.45, 0.1, 0x2a2540, [0, 0.03, -0.1], 'matte', 64);
  kit.cylinder(1.32, 0.02, 0x3a3358, [0, 0.085, -0.1], 'rubber', 64);
  // I tre pali con il cartello.
  GUESTS.forEach((_, i) => {
    const x = (i - 1) * 1.5;
    kit.cylinder(0.22, 0.05, 0x2a2622, [x, 0.03, -0.95], 'rubber', 28);
    kit.cylinder(0.035, 1.3, 0xb9bcc0, [x, 0.68, -0.95], 'metal', 14);
    kit.box([0.98, 0.98, 0.07], 0x8a5a30, [x, 1.66, -0.96], 'gloss', 0.05);
  });
  group.add(kit.build('pedana'));
  const edge = createGlow(
    new THREE.TorusGeometry(1.38, 0.022, 10, 72).rotateX(Math.PI / 2),
    0x58c6ff,
    [0, 0.1, -0.1],
  );
  group.add(edge.group);
  const posters = GUESTS.map((who, i) => {
    const sheet = createSheet(0.88, 0.88, 300);
    sheet.mesh.position.set((i - 1) * 1.5, 1.66, -0.92);
    const lamp = createGlow(
      new THREE.SphereGeometry(0.085, 20, 14),
      GREEN,
      [(i - 1) * 1.5, 2.26, -0.95],
      0.8,
    );
    group.add(sheet.mesh, lamp.group);
    return { who, sheet, lamp };
  });
  const visor = headset(detail);
  visor.scale.setScalar(0.8);
  group.add(visor);

  // Che cosa compare con ogni idea.
  const ideas: Record<string, THREE.Group> = {};
  const idea = (name: string, build: (part: ReturnType<typeof createKit>, into: THREE.Group) => void) => {
    const part = createKit(1, detail);
    const into = new THREE.Group();
    build(part, into);
    into.add(part.build(name));
    ideas[name] = into;
    group.add(into);
  };
  // Una fila di passi che esce dalla pedana: la stanza non basta.
  idea('cammina', (part) => {
    for (let i = 0; i < 9; i++) {
      const x = -2.1 + i * 0.53;
      part.place(new THREE.Matrix4().makeTranslation(x, 0.11, 0.3 + (i % 2) * 0.24));
      part.box([0.26, 0.03, 0.11], 0xffa030, [0, 0, 0], 'glow', 0.04);
      part.box([0.09, 0.03, 0.09], 0xffa030, [-0.2, 0, 0], 'glow', 0.03);
    }
    part.place(null);
  });
  // Una colonna alta con i tasti in cima, e una tromba che parla.
  const high = createFlow(
    [
      [-0.55, 1.0, 0.3],
      [-0.2, 1.08, 0.4],
      [0.15, 1.12, 0.5],
    ],
    AMBER,
    5,
    0.05,
  );
  idea('alto', (part, into) => {
    part.cylinder(0.26, 0.06, 0x2a2622, [0.72, 0.13, 0.15], 'rubber', 28);
    part.cylinder(0.055, 1.5, 0xb9bcc0, [0.72, 0.86, 0.15], 'metal', 16);
    part.box([0.66, 0.36, 0.12], 0x22252a, [0.72, 1.68, 0.15], 'gloss', 0.05);
    for (const [x, color] of [
      [0.54, 0xff4a22],
      [0.72, 0xffd45a],
      [0.9, 0x9be02a],
    ] as const)
      part.add(new THREE.SphereGeometry(0.065, 18, 12), color, [x, 1.68, 0.22], 'glow');
    part.cylinder(0.2, 0.05, 0x2a2622, [-0.85, 0.12, 0.25], 'rubber', 24);
    part.cylinder(0.03, 0.82, 0xb9bcc0, [-0.85, 0.52, 0.25], 'metal', 12);
    const horn = new THREE.CylinderGeometry(0.24, 0.06, 0.36, 28, 1, true);
    horn.rotateZ(-Math.PI / 2);
    part.add(horn, 0xe8740c, [-0.74, 0.98, 0.25], 'gloss');
    into.add(high.mesh);
  });
  // La sedia comoda, i comandi bassi, il salto e le scritte.
  const jump = createFlow(
    [
      [-0.35, 0.5, 0.45],
      [0.05, 1.0, 0.5],
      [0.5, 0.95, 0.5],
      [0.95, 0.16, 0.45],
    ],
    GREEN,
    10,
    0.045,
  );
  const spot = createGlow(
    new THREE.TorusGeometry(0.2, 0.025, 10, 32).rotateX(Math.PI / 2),
    GREEN,
    [0.96, 0.13, 0.45],
    0.6,
  );
  const words = createSheet(1.12, 0.36, 460, true);
  idea('tutti', (part, into) => {
    part.box([0.62, 0.12, 0.56], 0x2f6f7a, [-0.72, 0.46, 0.1], 'matte', 0.05);
    part.box([0.62, 0.66, 0.12], 0x2f6f7a, [-0.72, 0.82, -0.18], 'matte', 0.05);
    for (const x of [-1.06, -0.38]) {
      part.box([0.07, 0.07, 0.48], 0x8a5a30, [x, 0.66, 0.1], 'gloss', 0.02);
      const wheel = new THREE.TorusGeometry(0.3, 0.03, 10, 36);
      wheel.rotateY(Math.PI / 2);
      part.add(wheel, 0x2a2622, [x, 0.42, 0.0], 'rubber');
      const inner = new THREE.TorusGeometry(0.25, 0.012, 8, 36);
      inner.rotateY(Math.PI / 2);
      part.add(inner, 0xd6d9dc, [x + Math.sign(x + 0.72) * 0.03, 0.42, 0], 'metal');
    }
    words.mesh.position.set(0.5, 1.16, 0.3);
    words.draw((pen, w, h) => {
      rounded(pen, 0, 0, w, h, 24, NIGHT);
      rounded(pen, 20, 26, 12, h - 52, 6, ORANGE);
      for (const [i, wide] of [360, 250, 310].entries())
        rounded(pen, 56, 30 + i * 34, wide, 20, 10, i === 1 ? LIME : CREAM);
    });
    into.add(jump.mesh, spot.group, words.mesh);
  });
  // Il volo che strappa e le casse enormi.
  const rush = [0.35, 0.75, 1.15].map((y, i) => {
    const points: Vec[] = [
      [-1.4, y, 0.35],
      [-0.4, y + 0.3, 0.55],
      [0.4, y - 0.15, 0.5],
      [1.4, y + 0.2, 0.35],
    ];
    return createFlow(points, [RED, AMBER, RED][i]!, 9, 0.075);
  });
  const cones: THREE.Mesh[] = [];
  idea('veloce', (part, into) => {
    for (const x of [-1.72, 1.72]) {
      part.box([0.6, 1.16, 0.46], 0x22252a, [x, 0.6, 0.05], 'gloss', 0.04);
      for (const [y, r] of [
        [0.42, 0.22],
        [0.9, 0.14],
      ] as const) {
        const cone = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r * 0.45, 0.08, 32).rotateX(Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0xe8740c, roughness: 0.5 }),
        );
        cone.position.set(x, y, 0.28);
        cones.push(cone);
        into.add(cone);
      }
    }
    into.add(...rush.map((flow) => flow.mesh));
  });

  let view: EvidenceView | null = null;
  return {
    group,
    seconds: 1,
    show(next) {
      view = next;
      const works = WORKS[next.mood];
      for (const { who, sheet } of posters)
        sheet.draw((pen, w, h) =>
          paintGuest(pen, w, h, who, read(next, who) || !!works, works ? works[who] : null),
        );
      for (const [name, part] of Object.entries(ideas)) part.visible = name === next.mood;
    },
    pose(settle, time) {
      if (!view) return;
      const u = ease(settle);
      const works = WORKS[view.mood];
      posters.forEach(({ who, lamp }, i) => {
        // Le lampade si accendono una dopo l'altra: chi può giocare e chi no.
        const on = works ? Math.min(1, Math.max(0, settle * 4 - i - 0.4)) : 0;
        lamp.set(works ? on : read(view!, who) ? 0.35 : 0.08, !works ? AMBER : works[who] ? GREEN : RED);
      });
      edge.set(0.75 + 0.25 * Math.sin(time * 2), view.mood === 'cammina' ? RED : 0x58c6ff);
      const part = ideas[view.mood];
      if (part) part.scale.setScalar(mix(0.6, 1, u));
      const fast = view.mood === 'veloce';
      // Il visore aspetta al centro; con un'idea in prova le lascia il posto.
      visor.position.set(
        0,
        works ? (fast ? 0.55 : 0.02) : 0.62 + Math.sin(time * 1.6) * 0.03,
        works ? 0.72 : 0.2,
      );
      visor.visible = !works || fast;
      visor.rotation.set(
        0,
        works ? Math.sin(time * 9) * 0.4 : Math.sin(time * 0.7) * 0.35,
        fast ? Math.sin(time * 13) * 0.25 : 0,
      );
      if (view.mood === 'alto') high.run(time, 0.7);
      if (view.mood === 'tutti') {
        jump.run(time, 0.45);
        spot.set(0.75 + 0.25 * Math.sin(time * 5));
      }
      if (fast) {
        for (const flow of rush) flow.run(time, 1.3);
        for (const cone of cones) cone.scale.setScalar(1 + 0.09 * Math.sin(time * 38));
      }
    },
  };
}
