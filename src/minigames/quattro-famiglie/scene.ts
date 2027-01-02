// Il pannello di sughero: cornice di legno, biglietti di carta appuntati e un filo di lana per famiglia.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { arrange, SIZE, type Game } from './logic';

/** Misure di un biglietto e degli spazi, in unità di scena. */
const W = 1.25;
const H = 0.47;
const GAP_X = 0.1;
const GAP_Y = 0.1;
/** La puntina sta appena sotto il bordo alto: il biglietto le gira intorno. */
const PIN = H / 2 - 0.05;
const WIDE = SIZE * W + (SIZE - 1) * GAP_X + 0.28;
const FRAME = 0.13;
const CARD_Z = 0.022;
/** I fili, nell'ordine in cui si trovano le famiglie, e l'ombra che lasciano sulla carta. */
const YARN = ['#b7382c', '#2d6f98', '#4f7a1e', '#7a3f7c'] as const;
const TINT = ['#f6d5c8', '#cfe2ec', '#dcebbd', '#e7d4ea'] as const;
const BRASS = '#d5a64c';

export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

const cork = () =>
  painted(1024, 512, (c) => {
    c.fillStyle = '#a9774a';
    c.fillRect(0, 0, 1024, 512);
    const grains = ['#8a5d35', '#c4935f', '#9b6b40', '#d2a672', '#6f4a2b', '#b78554'];
    for (let i = 0; i < 9000; i++) {
      c.globalAlpha = 0.35 + scatter(i + 7) * 0.55;
      c.fillStyle = grains[i % grains.length]!;
      c.beginPath();
      c.ellipse(
        scatter(i) * 1024,
        scatter(i + 11000) * 512,
        1.2 + scatter(i + 3) * 4,
        1 + scatter(i + 5) * 2.4,
        scatter(i + 9) * 3,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
    // I buchi lasciati dalle puntine di prima.
    for (let i = 0; i < 60; i++) {
      const x = scatter(i + 501) * 1024;
      const y = scatter(i + 907) * 512;
      c.globalAlpha = 0.7;
      c.fillStyle = '#e0b884';
      c.fillRect(x - 2, y + 1, 5, 2);
      c.fillStyle = '#3c2614';
      c.fillRect(x - 1, y - 2, 3, 3);
    }
    c.globalAlpha = 1;
    const light = c.createRadialGradient(260, 60, 20, 430, 210, 720);
    light.addColorStop(0, 'rgba(255,220,160,0.16)');
    light.addColorStop(1, 'rgba(40,18,4,0.45)');
    c.fillStyle = light;
    c.fillRect(0, 0, 1024, 512);
  });

const oak = () =>
  painted(512, 64, (c) => {
    c.fillStyle = '#80532f';
    c.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 60; i++) {
      c.strokeStyle = i % 3 ? 'rgba(48,26,10,0.45)' : 'rgba(225,175,115,0.3)';
      c.lineWidth = 0.7 + scatter(i) * 1.8;
      const y = scatter(i + 3) * 64;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(170, y + scatter(i + 5) * 10 - 5, 340, y - scatter(i + 7) * 10 + 5, 512, y);
      c.stroke();
    }
  });

const plaster = () =>
  painted(512, 256, (c) => {
    c.fillStyle = '#463d33';
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,240,215,0.04)' : 'rgba(0,0,0,0.07)';
      c.fillRect(scatter(i) * 512, scatter(i + 4000) * 256, 3, 3);
    }
    const light = c.createRadialGradient(170, 40, 10, 240, 120, 330);
    light.addColorStop(0, 'rgba(255,205,140,0.24)');
    light.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = light;
    c.fillRect(0, 0, 512, 256);
  });

/** Un biglietto: carta a righe, un poco strappata sotto, con la parola a inchiostro. */
const paper = (word: string, seed: number) =>
  painted(512, 192, (c) => {
    c.beginPath();
    c.moveTo(3, 5);
    c.lineTo(509, 3);
    c.lineTo(508, 184);
    for (let x = 496; x > 8; x -= 16) c.lineTo(x, 185 + scatter(seed * 40 + x) * 6);
    c.lineTo(4, 186);
    c.closePath();
    c.fillStyle = ['#efe6cf', '#ebe1c8', '#f1e9d5'][seed % 3]!;
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 260; i++) {
      c.fillStyle = i % 2 ? 'rgba(120,95,55,0.1)' : 'rgba(255,255,255,0.35)';
      c.fillRect(scatter(seed * 300 + i) * 512, scatter(seed * 500 + i) * 192, 2 + (i % 5), 1);
    }
    c.fillStyle = 'rgba(70,120,150,0.22)';
    for (const y of [68, 158]) c.fillRect(0, y, 512, 2);
    // L'orecchia in un angolo, non sempre lo stesso.
    if (seed % 3 === 0) {
      c.fillStyle = 'rgba(90,70,35,0.18)';
      c.beginPath();
      c.moveTo(seed % 2 ? 512 : 0, 192);
      c.lineTo(seed % 2 ? 462 : 50, 192);
      c.lineTo(seed % 2 ? 512 : 0, 150);
      c.fill();
    }
    c.restore();
    const text = word.toUpperCase();
    const font = (size: number) => `800 ${size}px 'CG Archivo Narrow', 'Arial Narrow', sans-serif`;
    c.font = font(100);
    c.font = font(Math.floor(100 * Math.min(1, 468 / c.measureText(text).width)));
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#221a10';
    c.fillText(text, 256, 115);
  });

const soft = () =>
  painted(128, 64, (c) => {
    c.shadowColor = 'rgba(0,0,0,1)';
    c.shadowBlur = 12;
    c.shadowOffsetX = 200;
    c.fillRect(14 - 200, 13, 100, 38);
  });

/** La cornice accesa intorno a un biglietto scelto. */
function outline(): THREE.ShapeGeometry {
  const rect = (shape: THREE.Path, w: number, h: number, r: number) =>
    shape
      .moveTo(-w / 2 + r, -h / 2)
      .lineTo(w / 2 - r, -h / 2)
      .quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
      .lineTo(w / 2, h / 2 - r)
      .quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
      .lineTo(-w / 2 + r, h / 2)
      .quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
      .lineTo(-w / 2, -h / 2 + r)
      .quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const ring = new THREE.Shape();
  rect(ring, W + 0.07, H + 0.07, 0.04);
  const hole = new THREE.Path();
  rect(hole, W - 0.01, H - 0.01, 0.02);
  ring.holes.push(hole);
  return new THREE.ShapeGeometry(ring, 4);
}

export function createBoard(
  context: Pick<ShellContext, 'environment' | 'quality' | 'canvas' | 'reducedMotion'>,
  game: Game,
  words: readonly string[],
) {
  const still = context.reducedMotion;
  const rows = game.families.length;
  const tall = Math.max(3, rows) * (H + GAP_Y) - GAP_Y + 0.26;
  const x = (col: number) => (col - (SIZE - 1) / 2) * (W + GAP_X);
  /** L'altezza della puntina di una riga. */
  const y = (row: number) => ((rows - 1) / 2 - row) * (H + GAP_Y) + PIN;

  const stage = createStage(context, true);
  const { scene, camera, keep, mesh, standard } = stage;
  camera.fov = 22;
  scene.background = new THREE.Color('#1a1612');
  scene.environmentIntensity = 0.35;
  const lamp = new THREE.PointLight('#ffc98a', 2.2, 7, 1.6);
  lamp.position.set(-1.8, 1.4, 1.2);
  scene.add(lamp);

  // Il muro, il sughero e la cornice di legno con le sue viti.
  const wall = standard('#ffffff', 0.92);
  wall.map = keep(plaster());
  mesh(new THREE.PlaneGeometry(12, 6.4), wall, [0, 0, -0.14]).castShadow = false;
  const grain = keep(cork());
  const board = standard('#ffffff', 0.96);
  board.map = grain;
  board.bumpMap = grain;
  board.bumpScale = 2;
  mesh(new THREE.BoxGeometry(WIDE, tall, 0.1), board, [0, 0, -0.05]);
  const wood = standard('#ffffff', 0.5);
  wood.map = keep(oak());
  const long = keep(new RoundedBoxGeometry(WIDE + FRAME * 2, FRAME, 0.19, 2, 0.03));
  const short = keep(new RoundedBoxGeometry(tall, FRAME, 0.19, 2, 0.03).rotateZ(Math.PI / 2));
  for (const side of [-1, 1]) {
    mesh(long, wood, [0, side * (tall / 2 + FRAME / 2), -0.02]);
    mesh(short, wood, [side * (WIDE / 2 + FRAME / 2), 0, -0.02]);
  }
  const reflections = context.environment('studio');
  const metal = keep(
    new THREE.MeshStandardMaterial({ metalness: 0.75, roughness: 0.32, envMap: reflections }),
  );

  // La puntina: base larga, collo stretto, testa.
  const pin = keep(
    new THREE.LatheGeometry(
      (
        [
          [0, 0],
          [0.042, 0.002],
          [0.044, 0.014],
          [0.022, 0.026],
          [0.02, 0.046],
          [0.032, 0.06],
          [0.028, 0.072],
          [0, 0.076],
        ] as const
      ).map(([px, py]) => new THREE.Vector2(px, py)),
      20,
    ).rotateX(Math.PI / 2),
  );
  const dummy = new THREE.Object3D();
  /** Le puntine dei biglietti, le viti della cornice e due o tre puntine lasciate lì. */
  const count = game.cards.length;
  const spare: readonly (readonly [number, number, string])[] = [
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sy) => [sx * (WIDE / 2 + FRAME / 2), sy * (tall / 2 + FRAME / 2), '#b48a45'] as const),
    ),
    [WIDE / 2 - 0.09, -tall / 2 + 0.08, '#b7382c'],
    [WIDE / 2 - 0.22, -tall / 2 + 0.06, '#e9e1cd'],
    [-WIDE / 2 + 0.1, tall / 2 - 0.07, '#2d6f98'],
  ];
  const pins = new THREE.InstancedMesh(pin, metal, count + spare.length);
  pins.castShadow = true;
  pins.frustumCulled = false;
  scene.add(pins);
  const color = new THREE.Color();
  spare.forEach(([px, py, hue], i) => {
    dummy.position.set(px, py, i < 4 ? 0.07 : 0);
    dummy.updateMatrix();
    pins.setMatrixAt(count + i, dummy.matrix);
    pins.setColorAt(count + i, color.set(hue));
  });
  for (let i = 0; i < count; i++) pins.setColorAt(i, color.set(BRASS));

  // I biglietti: il bordo basso si solleva appena, e dietro ognuno c'è la sua ombra.
  const sheet = keep(new THREE.PlaneGeometry(W, H, 10, 4));
  const points = sheet.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const u = (points.getX(i) / W) * 2;
    const v = 0.5 - points.getY(i) / H;
    points.setZ(i, 0.028 * v * v * u * u);
  }
  sheet.translate(0, -PIN, 0);
  sheet.computeVertexNormals();
  const frameShape = keep(outline());
  frameShape.translate(0, -PIN, 0);
  const lime = keep(new THREE.MeshBasicMaterial({ color: '#8fdc14', toneMapped: false }));
  const red = keep(new THREE.MeshBasicMaterial({ color: '#d8322a', toneMapped: false }));
  const shade = keep(new THREE.PlaneGeometry(W * 1.24, H * 1.6).translate(0, -PIN, 0));
  const shadow = keep(
    new THREE.MeshBasicMaterial({ map: keep(soft()), transparent: true, opacity: 0.5, depthWrite: false }),
  );
  const white = new THREE.Color('#ffffff');
  const chosen = new THREE.Color('#fbffd0');
  const tints = TINT.map((hue) => new THREE.Color(hue));

  const cards = words.map((word, i) => {
    const material = keep(
      new THREE.MeshStandardMaterial({
        map: keep(paper(word, i)),
        roughness: 0.9,
        alphaTest: 0.5,
        envMapIntensity: 0.6,
      }),
    );
    const node = new THREE.Mesh(sheet, material);
    node.castShadow = node.receiveShadow = true;
    const halo = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(frameShape, lime);
    halo.position.z = -0.004;
    halo.visible = false;
    node.add(halo);
    const below = new THREE.Mesh(shade, shadow);
    scene.add(node, below);
    return {
      node,
      material,
      halo,
      below,
      to: new THREE.Vector2(),
      /** Appuntato un poco storto. */
      tilt: (scatter(i + 17) - 0.5) * 0.055,
      lift: 0,
    };
  });

  /** Ogni biglietto va al suo posto, riga per riga. */
  function layout(): void {
    arrange(game).forEach((card, slot) => {
      cards[card]!.to.set(x(slot % SIZE), y(Math.floor(slot / SIZE)));
    });
  }

  // Un filo per riga, già pronto: passa da una puntina all'altra, con i capi che pendono.
  const threads = game.families.map((_, row) => {
    const at = (px: number, py: number, z = CARD_Z + 0.044) => new THREE.Vector3(px, py, z);
    const py = y(row);
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(
      new THREE.QuadraticBezierCurve3(
        at(x(0) - 0.24, py - 0.13, 0.05),
        at(x(0) - 0.14, py + 0.03),
        at(x(0), py),
      ),
    );
    for (let col = 1; col < SIZE; col++)
      path.add(
        new THREE.QuadraticBezierCurve3(
          at(x(col - 1), py),
          at(x(col) - (W + GAP_X) / 2, py - 0.07),
          at(x(col), py),
        ),
      );
    path.add(
      new THREE.QuadraticBezierCurve3(
        at(x(SIZE - 1), py),
        at(x(SIZE - 1) + 0.18, py + 0.01),
        at(x(SIZE - 1) + 0.22, py - 0.16, 0.05),
      ),
    );
    const geometry = keep(new THREE.TubeGeometry(path, 160, 0.012, 6));
    const node = mesh(geometry, standard(YARN[row]!, 0.85), [0, 0, 0]);
    node.visible = false;
    return { node, geometry, total: geometry.index!.count, grown: 0, on: false };
  });

  // L'inquadratura: tutto il pannello dentro il riquadro libero, guardato appena dal basso.
  const direction = new THREE.Vector3(0, -Math.sin(0.06), Math.cos(0.06));
  const corners = [-1, 1].flatMap((sx) =>
    [-1, 1].map(
      (sy) => new THREE.Vector3(sx * (WIDE / 2 + FRAME + 0.02), sy * (tall / 2 + FRAME + 0.02), 0.08),
    ),
  );
  const projected = new THREE.Vector3();
  let distance = 12;

  function aimCamera(): void {
    camera.position.copy(direction).multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }

  /** Dove finisce sullo schermo, in pixel della finestra, un punto della scena. */
  function onScreen(point: THREE.Vector3, all: DOMRect): readonly [number, number] {
    projected.copy(point).project(camera);
    return [all.left + ((projected.x + 1) / 2) * all.width, all.top + ((1 - projected.y) / 2) * all.height];
  }

  function frame(region: Region): void {
    const all = context.canvas.getBoundingClientRect();
    if (!all.width || !region.width || region.height <= 0) return;
    camera.aspect = region.width / region.height;
    camera.setViewOffset(
      region.width,
      region.height,
      all.left - region.left,
      all.top - region.top,
      all.width,
      all.height,
    );
    for (let turn = 0; turn < 5; turn++) {
      aimCamera();
      let worst = 0;
      for (const corner of corners) {
        const [px, py] = onScreen(corner, all);
        worst = Math.max(
          worst,
          Math.abs(px - region.left - region.width / 2) / (region.width / 2),
          Math.abs(py - region.top - region.height / 2) / (region.height / 2),
        );
      }
      distance *= worst;
    }
    aimCamera();
  }

  let refused: readonly number[] = [];
  let shaking = 0;
  let time = 0;
  layout();
  for (const card of cards) card.node.position.set(card.to.x, card.to.y, CARD_Z);

  const spot = new THREE.Vector3();
  return {
    scene,
    camera,
    frame,
    arrange: layout,
    /** Il riquadro di un biglietto al suo posto, in pixel della finestra. */
    cardBox(i: number): Region {
      const all = context.canvas.getBoundingClientRect();
      const { to } = cards[i]!;
      // Il riquadro da toccare prende anche un poco degli spazi: al telefono serve tutto.
      const half = (H + GAP_Y * 0.6) / 2;
      const [left, top] = onScreen(spot.set(to.x - W / 2, to.y - PIN + half, CARD_Z), all);
      const [right, bottom] = onScreen(spot.set(to.x + W / 2, to.y - PIN - half, CARD_Z), all);
      return { left, top, width: right - left, height: bottom - top };
    },
    /** Un filo si avvolge intorno alla sua riga. */
    tie(row: number): void {
      const thread = threads[row]!;
      thread.on = true;
      thread.grown = still ? 1 : -0.5;
      arrange(game)
        .slice(row * SIZE, (row + 1) * SIZE)
        .forEach((card) => pins.setColorAt(card, color.set(YARN[row]!)));
      pins.instanceColor!.needsUpdate = true;
    },
    /** Gruppo sbagliato: i biglietti scuotono la testa. */
    refuse(group: readonly number[]): void {
      refused = group;
      shaking = 0.8;
    },
    update(delta: number): void {
      time += delta;
      shaking = Math.max(0, shaking - delta);
      const ease = still ? 1 : 1 - Math.exp(-11 * delta);
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i]!;
        const wrong = shaking > 0 && refused.includes(i);
        const up = wrong || game.selected.includes(i);
        const row = game.found.indexOf(game.cards[i]!.family);
        card.lift += ((up ? 1 : 0) - card.lift) * ease;
        const { position } = card.node;
        const shake = wrong && !still ? Math.sin(time * 42) * 0.035 * shaking : 0;
        position.x += (card.to.x - position.x) * ease;
        position.y += (card.to.y - position.y) * ease;
        // Chi è in viaggio passa sopra gli altri.
        const far = Math.min(0.16, Math.hypot(card.to.x - position.x, card.to.y - position.y) * 0.2);
        position.z = CARD_Z + card.lift * 0.09 + far;
        const turn = card.tilt * (1 - card.lift * 0.8) + shake;
        card.node.rotation.z = turn;
        card.node.scale.setScalar(1 + card.lift * 0.04);
        card.below.position.set(
          position.x + 0.025 + card.lift * 0.05,
          position.y - 0.02 - card.lift * 0.05,
          0.004,
        );
        card.below.rotation.z = turn;
        card.material.color.copy(row >= 0 ? tints[row]! : up ? chosen : white);
        card.halo.visible = up;
        card.halo.material = wrong ? red : lime;
        dummy.position.copy(position).z += 0.004;
        dummy.updateMatrix();
        pins.setMatrixAt(i, dummy.matrix);
      }
      pins.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < threads.length; i++) {
        const thread = threads[i]!;
        if (!thread.on) continue;
        // Aspetta che i biglietti siano arrivati, poi scorre da sinistra a destra.
        thread.grown = Math.min(1, thread.grown + delta * 1.8);
        thread.node.visible = thread.grown > 0;
        thread.geometry.setDrawRange(0, Math.floor((thread.total * Math.max(0, thread.grown)) / 36) * 36);
      }
    },
    dispose(): void {
      pins.dispose();
      stage.dispose();
    },
  };
}
