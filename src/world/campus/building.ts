// La facciata del Cyber Garage: muri a pannelli, finestre arretrate con le stanze dietro, portale in
// metallo, insegna a lettere scatolate, pensilina con i tiranti e piani alti a facciata continua.

import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  Vector3,
  type BufferGeometry,
  type Group,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { isPhone } from '../../rendering/device';
import {
  ALU,
  CONCRETE,
  createFacadeBatches,
  curtainWall,
  CYAN,
  facadeMaterials,
  NAVY,
  ORANGE,
  roomTexture,
  type FacadeBatches,
} from './facade-kit';
import { hallInterior, wingInterior } from './interiors';
import { buildRear, type Pool } from './building-rear';
import { Batch, C, canvasTexture, merge, random } from './kit';
import { onPhone } from './phone';

export interface Garage {
  /** I materiali che specchiano la piazza: ricevono la sua fotografia. */
  reflective: MeshStandardMaterial[];
  update(time: number): void;
}

/** Fronte del muro, verso la piazza (+Z). */
const FRONT = -19;

function panel(w: number, h: number, d: number): BufferGeometry {
  // Sul telefono una scatola da 12 triangoli invece di 108: lo smusso di 14 mm non si vede.
  if (isPhone()) return new BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, 1, 0.014);
}

/** Cilindro sottile da un punto all'altro: tiranti e corrimano. */
function rod(batch: Batch, color: string, from: Vector3, to: Vector3, radius: number): void {
  const along = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, along.length(), onPhone(6, 4));
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.normalize()));
  const middle = from.clone().add(to).multiplyScalar(0.5);
  batch.add(geometry, color, middle.x, middle.y, middle.z);
}

/** Rivestimento in pannelli di cemento di un rettangolo di muro, con giunti e fori di cassero. */
function cladding(solid: Batch, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  const rand = random(seed);
  const columns = Math.max(1, Math.round((x1 - x0) / 1.5));
  const rows = Math.max(1, Math.round((y1 - y0) / 1.5));
  const w = (x1 - x0) / columns;
  const h = (y1 - y0) / rows;
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const x = x0 + w * (i + 0.5);
      const y = y0 + h * (j + 0.5);
      const tone = CONCRETE[Math.floor(rand() * CONCRETE.length)]!;
      solid.add(panel(w - 0.024, h - 0.024, 0.09), tone, x, y, FRONT - 0.035);
      // Sul telefono i fori di cassero, larghi 5 cm, non si fanno.
      if (isPhone() || w < 0.8 || h < 0.8) continue;
      for (const dx of [-0.3, 0.3])
        for (const dy of [-0.28, 0.28])
          solid.add(new CircleGeometry(0.025, 7), '#80786b', x + dx * w, y + dy * h, FRONT + 0.012);
    }
  }
  // Il fondo scuro che si vede nei giunti.
  solid.box(x1 - x0, y1 - y0, 0.08, '#6c655a', (x0 + x1) / 2, (y0 + y1) / 2, FRONT - 0.1);
}

interface Room {
  art: Texture;
  x: number;
  width: number;
  height: number;
  front: number;
  depth: number;
  /** Quanto è luminoso il fondo: l'atrio è il punto più chiaro della facciata. */
  warmth: number;
}

/** Una stanza vera dietro il vetro: fondo dipinto, pavimento, fianchi, soffitto, lampade e banchi. */
function room(world: Group, solid: Batch, glow: Batch, space: Room): void {
  const { art, x, width, height, front, depth, warmth } = space;
  const lamps = new MeshBasicMaterial({ map: art });
  lamps.color.setScalar(warmth);
  const back = new Mesh(new PlaneGeometry(width, height), lamps);
  back.position.set(x, height / 2, front - depth);
  world.add(back);
  solid.box(width, 0.06, depth, '#5b4534', x, 0.03, front - depth / 2);
  solid.box(width, 0.08, depth, '#3b332b', x, height + 0.04, front - depth / 2);
  for (const side of [-1, 1])
    solid.box(0.08, height, depth, '#6a5848', x + (side * width) / 2, height / 2, front - depth / 2);
  // Ciò che sta vicino al vetro dà profondità quando ci si muove.
  for (let at = -width / 2 + 0.9; at < width / 2 - 0.4; at += 1.7) {
    solid.box(0.02, 0.5, 0.02, NAVY, x + at, height - 0.25, front - 1);
    solid.cylinder(0.05, 0.17, 0.14, NAVY, x + at, height - 0.55, front - 1, 10);
    glow.cylinder(0.11, 0.11, 0.02, '#ffd9a0', x + at, height - 0.63, front - 1, 10);
  }
  for (let at = -width / 2 + 1.3; at < width / 2 - 1; at += 2.7) {
    solid.box(1.5, 0.07, 0.6, C.wood, x + at, 0.82, front - 1.15);
    for (const leg of [-0.68, 0.68]) solid.box(0.06, 0.78, 0.5, '#2f3440', x + at + leg, 0.42, front - 1.15);
    solid.box(0.46, 0.3, 0.04, '#141c28', x + at - 0.2, 1.1, front - 1.3);
    glow.box(0.4, 0.24, 0.01, '#245a6e', x + at - 0.2, 1.1, front - 1.27);
  }
}

/** Arco squadrato e stondato del portale, con lo spigolo smussato. */
function portal(): ExtrudeGeometry {
  const shape = new Shape()
    .moveTo(-3.7, 0)
    .lineTo(-3.7, 4.3)
    .quadraticCurveTo(-3.7, 5.9, -2.1, 5.9)
    .lineTo(2.1, 5.9)
    .quadraticCurveTo(3.7, 5.9, 3.7, 4.3)
    .lineTo(3.7, 0)
    .lineTo(2.7, 0)
    .lineTo(2.7, 3.5)
    .quadraticCurveTo(2.7, 4.1, 2.1, 4.1)
    .lineTo(-2.1, 4.1)
    .quadraticCurveTo(-2.7, 4.1, -2.7, 3.5)
    .lineTo(-2.7, 0);
  return new ExtrudeGeometry(shape, {
    depth: 1.44,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelOffset: -0.035,
    bevelSegments: onPhone(2, 1),
    curveSegments: onPhone(8, 5),
  });
}

/** Le due ante a vetri: telaio di alluminio, maniglione arancione, guida e zerbino. */
function entrance(
  world: Group,
  solid: Batch,
  batches: FacadeBatches,
  metal: Material,
  glass: Material,
): void {
  const frame = new Batch();
  const panes = new Batch();
  const Z = -19.6;
  for (const side of [-1, 1]) {
    for (const x of [0.04, 1.66]) frame.box(0.08, 2.9, 0.09, ALU, side * x, 1.47, Z);
    frame.box(1.62, 0.16, 0.09, ALU, side * 0.85, 0.1, Z);
    frame.box(1.62, 0.1, 0.09, ALU, side * 0.85, 2.88, Z);
    panes.box(1.56, 2.7, 0.02, '#2a3d50', side * 0.85, 1.48, Z);
    frame.cylinder(0.028, 0.028, 1.15, ORANGE, side * 0.22, 1.32, Z + 0.13, 10);
    for (const y of [0.82, 1.82]) frame.box(0.04, 0.04, 0.11, ORANGE, side * 0.22, y, Z + 0.075);
    // Fianco fisso e montante del portale.
    frame.box(0.1, 4.05, 0.14, NAVY, side * 2.66, 2.03, Z);
    frame.box(0.06, 4.05, 0.1, ALU, side * 1.74, 2.03, Z);
    panes.box(0.82, 2.9, 0.02, '#2a3d50', side * 2.2, 1.48, Z);
  }
  frame.box(5.4, 0.12, 0.16, NAVY, 0, 2.99, Z);
  panes.box(5.3, 0.98, 0.02, '#2a3d50', 0, 3.55, Z);
  for (const x of [-0.87, 0.87]) frame.box(0.05, 0.98, 0.08, ALU, x, 3.55, Z);
  const door = frame.mesh(metal, 'receive');
  door.name = 'garage-door';
  door.add(panes.mesh(glass, 'none'));
  world.add(door);

  batches.metal.box(5.4, 0.015, 0.1, ALU, 0, 0.045, Z + 0.09);
  solid.box(2.8, 0.02, 1.1, '#2b2a28', 0, 0.045, -18.9);
  for (let z = -19.38; z < -18.4; z += 0.14) solid.box(2.66, 0.016, 0.06, '#47433d', 0, 0.06, z);
}

/**
 * La luce calda che esce dalla porta e dalle vetrine e si posa sulle lastre; le lampade sui fianchi e sul
 * retro riusano la macchia centrale dello stesso disegno.
 */
function spill(world: Group, pools: readonly Pool[]): void {
  const map = canvasTexture(512, 64, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 64);
    // Una macchia per vetrina e una, più forte, per l'ingresso; la tela copre 26 m per 3,2.
    for (const [x, rx, strength] of [
      [-8.15, 4.6, 0.3],
      [0, 3.4, 0.55],
      [8.15, 4.6, 0.3],
    ] as const) {
      ctx.save();
      ctx.translate(256 + x * (512 / 26), 0);
      ctx.scale(rx * (512 / 26), 60);
      const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      light.addColorStop(0, `rgba(255,176,96,${strength})`);
      light.addColorStop(1, 'rgba(255,176,96,0)');
      ctx.fillStyle = light;
      ctx.fillRect(-1, 0, 2, 1);
      ctx.restore();
    }
  });
  const front = new PlaneGeometry(26, 3.2).rotateX(-Math.PI / 2).translate(0, 0.075, FRONT + 1.6);
  const walls = pools.map(({ x, z, turn, w, d }) => {
    const plane = new PlaneGeometry(w, d);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * (6.8 / 26));
    return plane
      .rotateX(-Math.PI / 2)
      .translate(0, 0, d / 2)
      .rotateY(turn)
      .translate(x, 0.03, z);
  });
  world.add(
    new Mesh(
      merge([front, ...walls]),
      new MeshBasicMaterial({
        map,
        transparent: true,
        blending: AdditiveBlending,
        // La nebbia si sommerebbe anche dove la mappa è nera: riquadri chiari.
        fog: false,
        depthWrite: false,
      }),
    ),
  );
}

/** Lettere scatolate: strati ritagliati uno davanti all'altro, con l'alone ciano dietro. */
function sign(world: Group, title: string, reflective: MeshStandardMaterial[]): void {
  const text = title.toUpperCase();
  const font = '700 128px "Archivo Narrow", "Barlow", system-ui, sans-serif';
  const draw = (blur: number) => (ctx: CanvasRenderingContext2D) => {
    ctx.clearRect(0, 0, 1024, 192);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = blur ? CYAN : '#ffffff';
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = blur;
    for (let pass = blur ? 3 : 1; pass > 0; pass--) ctx.fillText(text, 512, 100, 940);
  };
  const face = canvasTexture(1024, 192, draw(0));
  const halo = canvasTexture(1024, 192, draw(34));
  face.userData.phoneSide = 768;
  // Il carattere del gioco può arrivare dopo: si ridisegna quando è pronto.
  void document.fonts?.load(font).then(() => {
    draw(0)((face.image as HTMLCanvasElement).getContext('2d')!);
    draw(34)((halo.image as HTMLCanvasElement).getContext('2d')!);
    face.needsUpdate = halo.needsUpdate = true;
  });
  const plane = new PlaneGeometry(5.9, 1.106);
  const side = new MeshStandardMaterial({
    map: face,
    color: '#56667f',
    alphaTest: 0.5,
    metalness: 0.7,
    roughness: 0.35,
  });
  const front = new MeshStandardMaterial({
    map: face,
    emissive: '#8fb8c8',
    emissiveMap: face,
    emissiveIntensity: 0.45,
    alphaTest: 0.5,
    metalness: 0.3,
    roughness: 0.3,
  });
  reflective.push(side, front);
  const Y = 4.98;
  // Sul telefono tre strati invece di sei: lo stesso spessore, tre disegni in meno.
  for (const layer of onPhone([0, 1, 2, 3, 4, 5], [1, 3, 5])) {
    const mesh = new Mesh(plane, layer === 5 ? front : side);
    mesh.position.set(0, Y, -18.015 + layer * 0.014);
    world.add(mesh);
  }
  const light = new Mesh(
    plane,
    new MeshBasicMaterial({
      map: halo,
      transparent: true,
      blending: AdditiveBlending,
      // La nebbia si sommerebbe anche dove la mappa è nera: riquadri chiari.
      fog: false,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  light.position.set(0, Y, -18.055);
  world.add(light);
}

/** Rete metallica con punti luce: un disegno di circuito che scorre piano. */
function circuitScreen(world: Group, metal: Batch): (time: number) => void {
  const map = canvasTexture(
    512,
    256,
    (ctx) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 512, 256);
      const rand = random(41);
      ctx.strokeStyle = 'rgba(56,198,232,0.75)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 26; i++) {
        let x = Math.round(rand() * 32) * 16;
        let y = Math.round(rand() * 16) * 16;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let step = 0; step < 4; step++) {
          if (step % 2) y += Math.round((rand() - 0.5) * 8) * 16;
          else x += Math.round(rand() * 8) * 16;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = i % 9 === 0 ? '#8fdc14' : '#bff0ff';
        ctx.fillRect(x - 4, y - 4, 8, 8);
      }
      ctx.fillStyle = 'rgba(56,198,232,0.28)';
      for (let x = 4; x < 512; x += 12) for (let y = 4; y < 256; y += 12) ctx.fillRect(x, y, 2, 2);
    },
    true,
  );
  const screen = new Mesh(
    new PlaneGeometry(6.4, 2.1),
    new MeshBasicMaterial({
      map,
      transparent: true,
      blending: AdditiveBlending,
      // La nebbia si sommerebbe anche dove la mappa è nera: riquadri chiari.
      fog: false,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  screen.position.set(0, 6.55, -20.55);
  world.add(screen);
  for (const x of [-3.24, -1.08, 1.08, 3.24]) metal.box(0.05, 2.24, 0.08, ALU, x, 6.55, -20.57);
  for (const y of [5.46, 7.64]) metal.box(6.54, 0.06, 0.1, ALU, 0, y, -20.57);
  return (time) => map.offset.set((time * 0.015) % 1, 0);
}

/** Tetto: parapetto di vetro, macchine dell'aria, pannelli solari, antenne e piazzola per i droni. */
function roof(solid: Batch, batches: FacadeBatches, glow: Batch): void {
  const { metal, pane } = batches;
  const Y = 10.9;
  for (const [x, z, w, angle] of [
    [0, -21.5, 8.4, 0],
    [-5.6, -22.9, 3.6, -0.75],
    [5.6, -22.9, 3.6, 0.75],
  ] as const) {
    pane.add(new BoxGeometry(w, 0.8, 0.02), '#38607c', x, Y + 0.42, z, angle);
    metal.add(new BoxGeometry(w, 0.06, 0.08), ALU, x, Y + 0.85, z, angle);
  }
  for (const x of [-3.6, -2]) {
    metal.add(panel(1.3, 0.8, 1), '#8d96a1', x, Y + 0.45, -24);
    solid.cylinder(0.34, 0.34, 0.04, '#2b3038', x, Y + 0.87, -24, 14);
    for (let y = 0.2; y < 0.75; y += 0.11) solid.box(1.18, 0.03, 0.02, '#4a525c', x, Y + y, -23.49);
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.6 + i * 1.5;
    metal.add(new BoxGeometry(1.35, 0.05, 0.95).rotateX(0.5), '#1c3152', x, Y + 0.45, -23.2);
    metal.box(1.4, 0.04, 0.05, ALU, x, Y + 0.21, -22.77);
    solid.box(0.05, 0.5, 0.05, NAVY, x, Y + 0.3, -23.5);
  }
  metal.cylinder(0.05, 0.08, 3.4, ALU, -5, Y + 1.7, -25.6, 6);
  for (const [y, w] of [
    [2.6, 0.9],
    [3.05, 0.6],
    [3.4, 0.35],
  ] as const)
    metal.box(w, 0.04, 0.04, ALU, -5, Y + y, -25.6);
  metal.add(new CylinderGeometry(0.42, 0.42, 0.05, 16).rotateX(1.2), ALU, -4.6, Y + 1.5, -25.4);
  glow.box(0.1, 0.1, 0.1, ORANGE, -5, Y + 3.5, -25.6);
  // Piazzola per i droni.
  solid.cylinder(1.5, 1.6, 0.14, '#3b3f47', 3.4, Y + 0.75, -26, 20);
  for (const dx of [-0.9, 0.9]) metal.box(0.12, 0.7, 0.12, NAVY, 3.4 + dx, Y + 0.35, -26);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    glow.box(0.09, 0.05, 0.09, CYAN, 3.4 + Math.sin(a) * 1.35, Y + 0.84, -26 + Math.cos(a) * 1.35);
  }
}

export function buildGarage(world: Group, solid: Batch, glow: Batch, title: string): Garage {
  const batches = createFacadeBatches();
  const wing = roomTexture(3, false, true);
  const materials = facadeMaterials(roomTexture(8));
  const reflective = [materials.metal, materials.pane];

  // Piano terra: due ali con la finestra arretrata e la stanza dietro.
  for (const side of [-1, 1]) {
    const [left, right] = side < 0 ? [-13, -2.75] : [2.75, 13];
    const [w0, w1] = side < 0 ? [-12.2, -4.1] : [4.1, 12.2];
    const middle = (w0 + w1) / 2;
    const width = w1 - w0;
    cladding(solid, left, w0, 0, 4.6, 5 + side);
    cladding(solid, w1, right, 0, 4.6, 9 + side);
    cladding(solid, w0, w1, 3.45, 4.6, 13 + side);
    const space = { x: middle, width, front: FRONT - 0.3, depth: 2.7 };
    room(world, solid, glow, { ...space, art: wing, height: 3.45, warmth: 1.45 });
    wingInterior(solid, glow, space, side);
    // Il resto dell'edificio, dietro le stanze.
    solid.box(10.25, 4.6, 6.8, C.wall, side * 7.875, 2.3, -25.6);
    solid.box(10.25, 1.1, 2.75, C.wall, side * 7.875, 4.02, -20.75);
    // Zoccolo di pietra, davanzale e architrave.
    solid.box(width, 0.7, 0.3, '#8d8578', middle, 0.35, FRONT - 0.15);
    solid.box(width + 0.16, 0.09, 0.42, CONCRETE[2], middle, 0.74, FRONT - 0.06);
    batches.metal.box(width, 0.1, 0.24, NAVY, middle, 3.42, FRONT - 0.14);
    glow.box(width - 0.3, 0.04, 0.05, '#ffd9a0', middle, 3.33, FRONT - 0.4);
    for (let i = 0; i <= 5; i++)
      batches.metal.box(0.07, 2.68, 0.18, ALU, w0 + (width * i) / 5, 2.08, FRONT - 0.18);
    batches.metal.box(width, 0.06, 0.14, ALU, middle, 2.78, FRONT - 0.18);
    batches.pane.box(width, 2.66, 0.02, '#35617f', middle, 2.07, FRONT - 0.25);
    // Pilastro d'angolo con il profilo luminoso.
    batches.metal.add(panel(0.7, 4.6, 0.6), NAVY, side * 12.75, 2.3, FRONT - 0.05);
    batches.metal.box(0.16, 3.7, 0.05, ALU, side * 12.75, 2.4, FRONT + 0.26);
    glow.box(0.07, 3.6, 0.03, CYAN, side * 12.75, 2.4, FRONT + 0.29);
  }

  // Atrio illuminato dietro la porta.
  const hall = { x: 0, width: 5.5, front: -19.68, depth: 2.9 };
  room(world, solid, glow, { ...hall, art: roomTexture(15, true, true), height: 4.1, warmth: 1.8 });
  hallInterior(solid, glow, hall);
  solid.box(5.5, 4.6, 6.4, C.wall, 0, 2.3, -25.8);
  entrance(world, solid, batches, materials.metal, materials.pane);

  // Portale rivestito di metallo, con i giunti e le strisce di luce nel loro profilo.
  batches.metal.add(portal(), NAVY, 0, 0, -19.56);
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4])
    batches.metal.box(0.012, 1.74, 0.01, '#0b1526', x, 4.98, -18.085);
  for (const y of [1.2, 2.4, 3.6])
    for (const x of [-3.2, 3.2]) batches.metal.box(0.94, 0.012, 0.01, '#0b1526', x, y, -18.085);
  for (const x of [-2.82, 2.82]) {
    batches.metal.box(0.12, 3.4, 0.05, ALU, x, 1.75, -18.07);
    glow.box(0.05, 3.3, 0.02, CYAN, x, 1.75, -18.04);
  }
  batches.metal.box(4.3, 0.12, 0.05, ALU, 0, 4.16, -18.07);
  glow.box(4.1, 0.05, 0.02, CYAN, 0, 4.16, -18.04);
  sign(world, title, reflective);

  // Pensilina d'acciaio con due tiranti e i faretti sotto.
  batches.metal.add(panel(8.4, 0.16, 2.4), NAVY, 0, 6.02, -18.8);
  batches.metal.box(8.46, 0.07, 0.1, ALU, 0, 6.02, -17.58);
  glow.box(7.9, 0.02, 0.05, CYAN, 0, 5.93, -17.66);
  for (const x of [-3.2, -1.6, 0, 1.6, 3.2]) {
    batches.metal.cylinder(0.09, 0.11, 0.07, ALU, x, 5.91, -18, 10);
    glow.cylinder(0.065, 0.065, 0.015, '#ffe6bd', x, 5.87, -18, 10);
  }
  for (const x of [-3.7, 3.7]) {
    rod(batches.metal, ALU, new Vector3(x, 7.55, -20.5), new Vector3(x, 6.1, -17.75), 0.035);
    batches.metal.box(0.16, 0.22, 0.12, NAVY, x, 7.55, -20.55);
  }

  const rear = buildRear(solid, glow, batches, materials.rooms);
  world.add(rear.rooms);
  spill(world, rear.pools);

  // Coronamento del piano terra e piani alti a facciata continua.
  solid.slab(26.8, 10.4, 1.4, 0.42, CONCRETE[2], 0, 4.6, -24.2);
  batches.metal.slab(26.9, 10.5, 1.42, 0.07, NAVY, 0, 5.02, -24.2);
  solid.slab(20.6, 6.6, 2, 2.7, '#1a2130', 0, 5.15, -24.9);
  curtainWall(batches, solid, { cx: 0, cz: -24.9, w: 22, d: 8, r: 2.6, y: 5.2, h: 2.62 }, 21);
  solid.slab(23, 8.7, 2.9, 0.4, CONCRETE[1], 0, 7.88, -24.9);
  solid.slab(11.6, 5.6, 2.7, 2.2, '#1a2130', 0, 8.3, -25.2);
  curtainWall(batches, solid, { cx: 0, cz: -25.2, w: 13, d: 7, r: 3.4, y: 8.33, h: 2.14 }, 34);
  solid.slab(14, 7.8, 3.7, 0.32, CONCRETE[0], 0, 10.56, -25.2);
  const update = circuitScreen(world, batches.metal);
  roof(solid, batches, glow);

  // Vasche di graminacee sul tetto del piano terra.
  const rand = random(53);
  for (const side of [-1, 1])
    for (const x of [6.2, 9.2, 12]) {
      batches.metal.add(panel(2.2, 0.34, 0.5), '#7c4a32', side * x, 5.26, -19.55);
      for (let i = 0; i < onPhone(46, 22); i++) {
        const h = 0.25 + rand() * 0.45;
        const blade = new BoxGeometry(onPhone(0.025, 0.045), h, 0.008)
          .translate(0, h / 2, 0)
          .rotateZ((rand() - 0.5) * 0.7);
        const color = rand() > 0.5 ? C.leaf : C.leafLight;
        solid.add(blade, color, side * x + (rand() - 0.5) * 2, 5.4, -19.55 + (rand() - 0.5) * 0.3);
      }
    }

  world.add(
    batches.metal.mesh(materials.metal),
    batches.rooms.mesh(materials.rooms, 'none'),
    batches.pane.mesh(materials.pane, 'none'),
  );
  return { reflective, update };
}
