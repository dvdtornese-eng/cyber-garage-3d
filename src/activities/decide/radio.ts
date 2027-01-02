// I banchi della radio: quante reti ci sono su ogni canale, e la voce lontana coperta dal fruscio.

import * as THREE from 'three';
import { createKit, type Detail } from '../../explorer/kit';
import { CREAM, createSheet, INK, LIME, NIGHT, rounded } from '../paper';
import type { EvidenceView, Hero } from './evidence';
import { createGlow, ease, mix } from './moving';
import { mono } from './screens';

const GREEN = 0x9be02a;
const AMBER = 0xff9a2e;
const RED = 0xff4a22;
const read = (view: EvidenceView, id: string) =>
  view.cards.some((card) => card.id === id && card.value !== '');

// ---------------------------------------------------------------- i canali

/** Da un canale al suo posto sul banco. */
const place = (channel: number) => (channel - 6) * 0.36;
const HILLS = [
  { id: 'uno', channel: 1, nets: 5 },
  { id: 'sei', channel: 6, nets: 3 },
  { id: 'undici', channel: 11, nets: 1 },
];
const CHOSEN: Record<string, number> = { c1: 1, c6: 6, c9: 9, c11: 11 };
const TALL = 0.27;

/** Una collina larga quattro canali: così si vede chi si sovrappone a chi. */
function hill(depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const half = 0.84;
  shape.moveTo(-half, 0);
  for (let i = 1; i < 32; i++) {
    const u = (i / 32) * 2 - 1;
    shape.lineTo(u * half, Math.cos((u * Math.PI) / 2) ** 1.4);
  }
  shape.lineTo(half, 0);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
}

const plastic = (color: number, opacity: number) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

/** Una scatola della rete con le sue antenne. */
function router(detail: Detail, color: number, antennas: number): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([0.34, 0.09, 0.22], color, [0, 0.05, 0], 'gloss', 0.03);
  for (let i = 0; i < antennas; i++) {
    const x = antennas > 1 ? (i / (antennas - 1) - 0.5) * 0.24 : 0;
    kit.box([0.022, 0.24, 0.022], 0x22252a, [x, 0.2, -0.09], 'rubber', 0.008);
  }
  for (let i = 0; i < 3; i++)
    kit.box([0.025, 0.012, 0.01], 0xb8ff3a, [-0.08 + i * 0.05, 0.055, 0.112], 'glow', 0);
  return kit.build('rete');
}

export function createChannels(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([4.7, 0.12, 1.5], 0x8a5a30, [0, 0.02, -0.2], 'gloss', 0.03);
  kit.box([4.5, 0.03, 1.3], 0x1c2b2a, [0, 0.09, -0.2], 'matte', 0.01);
  for (let channel = 0; channel <= 12; channel++)
    kit.box(
      [0.012, 0.006, 1.28],
      channel % 5 === 1 ? 0x6fa59a : 0x35504c,
      [place(channel), 0.108, -0.2],
      'matte',
      0,
    );
  group.add(kit.build('canali'));

  const strip = createSheet(4.5, 0.3, 1500);
  strip.mesh.rotation.x = -0.9;
  strip.mesh.position.set(0, 0.17, 0.52);
  group.add(strip.mesh);

  const colors = [0xff5a2a, 0xffa030, 0xffd45a];
  const geometry = hill(0.16);
  const hills = HILLS.map(({ channel, nets }, i) => {
    const mesh = new THREE.Mesh(geometry, plastic(colors[i]!, 0.72));
    mesh.position.set(place(channel), 0.11, -0.42);
    // Le reti dei vicini in fila davanti alla collina: si contano.
    const boxes = Array.from({ length: nets }, (_, n) => {
      const box = router(detail, [0xf3e7c9, 0x2f6f7a, 0xc8412f, 0x8d9094, 0x5f8f3a][n]!, 1 + (n % 3));
      const x = nets === 1 ? 0.34 : (n - (nets - 1) / 2) * 0.31;
      box.position.set(place(channel) + x, 0.11, nets === 1 ? 0 : 0.02 + (n % 2) * 0.12);
      box.scale.setScalar(0.8);
      return box;
    });
    group.add(mesh, ...boxes);
    return { mesh, boxes, nets, at: 0.16 };
  });
  // La rete del Garage, davanti a tutte.
  const mineMaterial = plastic(0xb8ff3a, 0.82);
  const mine = new THREE.Mesh(geometry, mineMaterial);
  const garage = router(detail, 0xe8740c, 3);
  garage.scale.setScalar(1.35);
  group.add(mine, garage);

  let view: EvidenceView | null = null;
  let channel = 0;
  return {
    group,
    seconds: 1.1,
    show(next) {
      view = next;
      channel = CHOSEN[next.mood] ?? 0;
      mine.visible = channel > 0;
      const color = next.right ? 0xb8ff3a : 0xff4a22;
      mineMaterial.color.set(color);
      mineMaterial.emissive.set(color);
      strip.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 14, CREAM);
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        for (let n = 1; n <= 11; n++) {
          const x = (place(n) / 4.5 + 0.5) * w;
          const main = HILLS.find((item) => item.channel === n);
          const known = main && read(next, main.id);
          if (n === channel) rounded(pen, x - 48, 6, 96, h - 12, 14, next.right ? '#6fa51c' : '#c8412f');
          else if (main) rounded(pen, x - 48, 6, 96, h - 12, 14, known ? '#3a2c20' : '#d8c9a4');
          pen.fillStyle = n === channel || known ? CREAM : main ? INK : '#a08a68';
          mono(pen, main || n === channel ? 78 : 52);
          pen.fillText(String(n), x, h / 2 + 4);
        }
      });
    },
    pose(settle, time) {
      if (!view) return;
      const u = ease(settle);
      hills.forEach((item, i) => {
        const known = read(view!, HILLS[i]!.id);
        const goal = known ? item.nets * TALL : 0.1;
        item.at = settle >= 1 ? goal : mix(item.at, goal, 0.12);
        item.mesh.scale.set(1, item.at + (known ? Math.sin(time * 2.4 + i) * 0.02 : 0), 1);
        for (const box of item.boxes) box.visible = known;
      });
      // In mezzo a tante reti il segnale del Garage trema; sul canale giusto sta fermo.
      const shake = view.right === false ? Math.sin(time * 23) * 0.07 * (0.6 + 0.4 * Math.sin(time * 5)) : 0;
      mine.position.set(place(channel), 0.115, 0.02);
      mine.scale.set(1, Math.max(0.01, u * (1.05 + shake)), 1);
      garage.position.set(channel ? mix(1.95, place(channel), u) : 1.95, 0.11, channel ? 0.36 : 0.2);
      garage.rotation.y = channel ? 0 : -0.35;
      garage.visible = true;
    },
  };
}

// ---------------------------------------------------------------- la voce lontana

const BARS = 46;
interface Sound {
  voice: number;
  noise: number;
}
const SOUNDS: Record<string, Sound> = {
  volume: { voice: 0.62, noise: 0.72 },
  frequenza: { voice: 0, noise: 0.42 },
  sistemo: { voice: 0.9, noise: 0.03 },
  parlo: { voice: 0.3, noise: 0.42 },
};
/** Un numero fra 0 e 1, sempre lo stesso per lo stesso posto. */
const scatter = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export function createReception(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // La radio di Tullio: legno, tela dell'altoparlante, scala luminosa.
  const X = -0.42;
  kit.box([2.5, 1.5, 0.72], 0x7a4420, [X, 0.83, -0.5], 'gloss', 0.16);
  kit.box([2.3, 1.3, 0.04], 0x5c3216, [X, 0.83, -0.13], 'gloss', 0.05);
  kit.box([0.86, 0.94, 0.03], 0xc9ab74, [X - 0.64, 0.92, -0.105], 'matte', 0.03);
  for (let i = 0; i < 9; i++)
    kit.box([0.84, 0.022, 0.02], 0x8a6a3c, [X - 0.64, 0.53 + i * 0.098, -0.085], 'matte', 0.005);
  kit.box([0.08, 0.94, 0.05], 0xc69c45, [X - 0.64, 0.92, -0.08], 'metal', 0.02);
  kit.box([1.22, 0.64, 0.03], 0x11160c, [X + 0.5, 1.06, -0.1], 'gloss', 0.02);
  for (const x of [-0.9, 0.9]) kit.box([0.22, 0.09, 0.5], 0x2a1d12, [X + x, 0.045, -0.45], 'rubber', 0.02);
  for (const y of [0.72, 1.4]) kit.box([1.26, 0.03, 0.04], 0xc69c45, [X + 0.5, y, -0.09], 'metal', 0.01);
  group.add(kit.build('radio'));
  const knobs = [0.14, 0.86].map((dx) => {
    const knob = createKit(1, detail);
    knob.cylinder(0.15, 0.11, 0xf3e7c9, [0, 0, 0], 'gloss', 32);
    knob.cylinder(0.11, 0.05, 0xc69c45, [0, 0.07, 0], 'metal', 32);
    knob.box([0.02, 0.02, 0.1], 0x2a1d12, [0, 0.1, -0.06], 'matte', 0);
    const holder = new THREE.Group();
    holder.rotation.x = Math.PI / 2;
    holder.position.set(X + dx, 0.46, -0.06);
    const body = knob.build('manopola');
    holder.add(body);
    group.add(holder);
    return body;
  });
  // La scala delle stazioni, con l'ago.
  const scale = createSheet(1.16, 0.14, 520, true);
  scale.mesh.position.set(X + 0.5, 0.81, -0.078);
  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.15, 0.012),
    new THREE.MeshBasicMaterial({ color: RED, toneMapped: false }),
  );
  group.add(scale.mesh, needle);

  // Ciò che esce dall'altoparlante, a colonnine: la voce in verde, il fruscio in arancione.
  const sound = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.015, 1, 0.012),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    BARS,
  );
  sound.frustumCulled = false;
  sound.position.set(X + 0.5, 1.13, -0.075);
  group.add(sound);
  const matrix = new THREE.Matrix4();
  const shade = new THREE.Color();
  const clean = new THREE.Color(0xb8ff3a);
  const dirty = new THREE.Color(0xff7a2a);

  // L'armadio di ferro, con dentro l'antenna.
  const box = createKit(1, detail);
  const A = 1.62;
  box.box([0.8, 1.9, 0.04], 0x5b6670, [A, 0.97, -0.82], 'brushed', 0.01);
  for (const x of [A - 0.4, A + 0.4]) box.box([0.05, 1.9, 0.62], 0x5b6670, [x, 0.97, -0.52], 'brushed', 0.01);
  for (const y of [0.04, 1.92]) box.box([0.85, 0.06, 0.64], 0x4a545e, [A, y, -0.52], 'brushed', 0.015);
  box.box([0.74, 1.8, 0.01], 0x14181c, [A, 0.97, -0.79], 'matte', 0);
  group.add(box.build('armadio'));
  const leaf = createKit(1, detail);
  leaf.box([0.8, 1.8, 0.04], 0x6c7884, [0.4, 0, 0], 'brushed', 0.02);
  for (let i = 0; i < 4; i++)
    leaf.box([0.4, 0.02, 0.01], 0x2c343c, [0.4, 0.62 - i * 0.07, 0.024], 'matte', 0);
  leaf.box([0.05, 0.22, 0.05], 0xd6d9dc, [0.7, 0, 0.04], 'metal', 0.015);
  const door = new THREE.Group();
  door.add(leaf.build('porta'));
  door.position.set(A - 0.4, 0.97, -0.19);
  group.add(door);
  const mast = createKit(1, detail);
  mast.cylinder(0.2, 0.05, 0x2a2622, [0, 0.03, 0], 'rubber', 28);
  for (const [r, from, to] of [
    [0.028, 0.05, 0.6],
    [0.02, 0.6, 1.05],
    [0.012, 1.05, 1.4],
  ] as const)
    mast.cylinder(r, to - from, 0xd6d9dc, [0, (from + to) / 2, 0], 'metal', 14);
  for (const [y, half] of [
    [0.8, 0.3],
    [1, 0.24],
    [1.2, 0.17],
  ] as const)
    mast.box([half * 2, 0.022, 0.022], 0xe8740c, [0, y, 0], 'gloss', 0.008);
  mast.add(new THREE.SphereGeometry(0.035, 14, 10), 0xe8740c, [0, 1.42, 0], 'gloss');
  const antenna = mast.build('antenna');
  group.add(antenna);
  // Gli anelli che arrivano all'antenna quando è libera.
  const waves = [0, 1, 2].map(() => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.014, 8, 40),
      new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, toneMapped: false, depthWrite: false }),
    );
    ring.raycast = () => {};
    group.add(ring);
    return ring;
  });

  // La lampada vecchia che ronza, e il microfono.
  const old = createKit(1, detail);
  old.cylinder(0.2, 0.06, 0x3f5a3a, [-2.08, 0.03, 0.05], 'gloss', 28);
  old.tube(
    [
      [-2.08, 0.05, 0.05],
      [-2.16, 0.5, 0.05],
      [-2.02, 0.94, 0.08],
    ],
    0.02,
    0xc69c45,
  );
  old.lathe(
    [
      [0.05, 0.24],
      [0.09, 0.22],
      [0.25, 0.02],
      [0.26, 0],
      [0.24, 0],
      [0.06, 0.2],
    ],
    0x3f5a3a,
    [-2, 0.84, 0.08],
    'gloss',
    32,
  );
  old.tube(
    [
      [-2.1, 0.03, -0.1],
      [-1.9, 0.03, -0.4],
      [-1.7, 0.1, -0.7],
    ],
    0.016,
    0x2a2622,
    'rubber',
  );
  group.add(old.build('lampada'));
  const bulb = createGlow(new THREE.SphereGeometry(0.085, 18, 14), AMBER, [-2, 0.86, 0.08], 1.3);
  group.add(bulb.group);
  const mic = createKit(1, detail);
  mic.cylinder(0.15, 0.04, 0x2a2622, [0, 0.02, 0], 'rubber', 24);
  mic.cylinder(0.018, 0.42, 0xb9bcc0, [0, 0.25, 0], 'metal', 12);
  mic.box([0.2, 0.32, 0.16], 0xb9bcc0, [0, 0.6, 0], 'brushed', 0.07);
  for (let i = 0; i < 5; i++) mic.box([0.21, 0.014, 0.17], 0x2a2622, [0, 0.5 + i * 0.05, 0], 'matte', 0.005);
  const microphone = mic.build('microfono');
  group.add(microphone);

  let view: EvidenceView | null = null;
  const now: Sound = { voice: 0, noise: 0.3 };
  return {
    group,
    seconds: 1.6,
    show(next) {
      view = next;
      const tuned = read(next, 'manopola') || next.right !== null;
      scale.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 6, tuned ? '#ffe2a0' : NIGHT);
        for (let i = 0; i <= 26; i++) {
          pen.fillStyle = tuned ? INK : '#4a5140';
          pen.fillRect(14 + (i * (w - 28)) / 26 - 1.5, 6, 3, i % 5 ? 14 : 26);
        }
        if (tuned) {
          pen.fillStyle = LIME;
          pen.strokeStyle = INK;
          pen.fillRect(w * 0.62 - 15, 34, 30, 20);
          pen.strokeRect(w * 0.62 - 15, 34, 30, 20);
        }
      });
      microphone.visible = next.mood === 'parlo';
    },
    pose(settle, time) {
      if (!view) return;
      const u = ease(settle);
      const { mood } = view;
      const tuned = read(view, 'manopola') || view.right !== null;
      const goal = SOUNDS[mood] ?? { voice: tuned ? 0.3 : 0.08, noise: 0.42 };
      const k = settle >= 1 ? 1 : 0.1;
      now.voice = mix(now.voice, goal.voice, k);
      now.noise = mix(now.noise, goal.noise, k);
      const beat = Math.floor(time * 16);
      for (let i = 0; i < BARS; i++) {
        // Le sillabe scorrono; il fruscio cambia di continuo e non ha forma.
        const at = i * 0.2 - time * 3;
        const syllable = Math.max(0, Math.sin(at * 0.9)) ** 0.7 * (0.55 + 0.45 * Math.sin(at * 2.7 + 1));
        const word = now.voice * Math.max(0, syllable) * 0.44;
        const hiss = now.noise * scatter(i + beat * 53) * 0.44;
        const tall = Math.min(0.52, 0.012 + word + hiss);
        matrix.makeScale(1, tall, 1).setPosition((i / (BARS - 1) - 0.5) * 1.08, 0, 0);
        sound.setMatrixAt(i, matrix);
        sound.setColorAt(i, shade.copy(clean).lerp(dirty, hiss / (word + hiss + 0.01)));
      }
      sound.instanceMatrix.needsUpdate = true;
      sound.instanceColor!.needsUpdate = true;

      const off =
        mood === 'frequenza'
          ? mix(0.62, 0.3, u)
          : tuned
            ? mood === 'start' && !read(view, 'antenna')
              ? mix(0.2, 0.62, u)
              : 0.62
            : 0.2;
      needle.position.set(X + 0.5 + (off - 0.5) * 1.16, 0.81, -0.066);
      knobs[1]!.rotation.y = -off * 5;
      knobs[0]!.rotation.y = mood === 'volume' ? -2.3 * u : 0;

      const seen = read(view, 'antenna') || view.right !== null;
      const latest = view.cards.filter((card) => card.value).at(-1)?.id;
      door.rotation.y = -(seen ? (latest === 'antenna' && mood === 'start' ? u : 1) : 0) * 1.9;
      const free = mood === 'sistemo' ? u : 0;
      // Fuori dall'armadio e in alto, sopra la radio.
      antenna.position.set(
        mix(A, X + 0.95, free),
        mix(0.08, 1.56, free) + Math.sin(free * Math.PI) * 0.3,
        mix(-0.55, -0.5, free),
      );
      antenna.scale.setScalar(mix(1, 0.74, free));
      waves.forEach((ring, i) => {
        const turn = (time * 0.5 + i / 3) % 1;
        ring.visible = free > 0.95;
        ring.position.set(X + 0.95, 2.45, -0.45);
        ring.scale.setScalar(2.1 - turn * 1.8);
        ring.material.opacity = Math.sin(turn * Math.PI) * 0.8;
      });
      const lit = mood === 'sistemo' ? 1 - u : 1;
      const known = read(view, 'lampada') || view.right !== null;
      bulb.set(lit * (known ? 0.7 + 0.3 * Math.sign(Math.sin(time * 31) + 0.3) : 0.5));
      microphone.position.set(0.95, 0, mix(1.2, 0.35, u));
      microphone.rotation.y = -0.4;
    },
  };
}
