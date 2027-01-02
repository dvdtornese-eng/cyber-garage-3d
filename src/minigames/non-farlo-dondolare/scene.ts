// Il carrello sul binario, il cavo, il pezzo appeso e la cassa dove posarlo, sul tavolo delle prove.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import lightUrl from '../../assets/rooms/robotics-light.webp?url';
import light from '../../assets/rooms/robotics-light.json';
import { isTouch } from '../../explorer/touch';
import { CELL } from '../../content/rooms/garage-robotics';
import { addRoom } from '../shell/room';
import { keepInView, onScreen } from '../strato-su-strato/inview';
import { createStage, keepWidth, painted } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { MAX_SWING, steadiness, travel, type Rules } from './logic';

const RAIL = 2.35;
const RIM = 0.36;
/** Il cavo più lungo si accorcia un poco a schermo: sotto deve restare la cassa. */
const LONGEST = 1.5;
const CLEAR = 2.5;
/** Verde: fermo. Arancione: quasi. Rosso: così si urta il passaggio. */
const COLORS = { still: '#b8ff3a', near: '#ff9d1f', far: '#ff4638' } as const;

const stripes = () =>
  painted(64, 256, (c) => {
    c.fillStyle = '#fa9f0b';
    c.fillRect(0, 0, 64, 256);
    c.fillStyle = '#1f1b16';
    for (let y = -64; y < 256; y += 48) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(64, y + 40);
      c.lineTo(64, y + 64);
      c.lineTo(0, y + 24);
      c.fill();
    }
  });

/** La camera davanti al binario. `low`: telefono di traverso, il carrello non deve finire sotto il livello. */
export function pose(camera: THREE.PerspectiveCamera, low: boolean): void {
  camera.position.set(0, 1.95, 7.8);
  camera.lookAt(0, 1.4, 0);
  if (low) {
    camera.zoom = 0.85;
    camera.setViewOffset(camera.aspect, 1, 0, -0.09, camera.aspect, 1);
    camera.updateProjectionMatrix();
  }
}

/** Carrello a fine corsa, peso che dondola quanto può, e le due casse: tutto questo resta in vista. */
export function extremes(rules: Rules): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const length = Math.min(LONGEST, rules.cable);
  for (const side of [-1, 1]) {
    const cart = side * travel(rules);
    points.push(new THREE.Vector3(cart + side * 0.23, RAIL + 0.27, 0.17));
    // Il peso pende 22 cm sotto il gancio ed è largo altrettanto.
    for (const swing of [-MAX_SWING, -MAX_SWING / 2, 0, MAX_SWING / 2, MAX_SWING]) {
      const x = cart + Math.sin(swing) * (length + 0.22);
      const y = RAIL - Math.cos(swing) * (length + 0.22);
      for (const edge of [-0.22, 0.22])
        points.push(new THREE.Vector3(x + edge, y, 0), new THREE.Vector3(x, y + edge, 0));
    }
    const crate = (side * rules.distance) / 2 + side * (rules.margin + 0.2);
    points.push(new THREE.Vector3(crate, 0, 0.29), new THREE.Vector3(crate, RIM, 0.29));
  }
  return points;
}

export function createSwayScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality' | 'canvas' | 'host'>,
  rules: Rules,
) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  pose(camera, isTouch() && window.innerHeight <= 560);
  // Ciò che sta fra la camera e il gioco (il muro della porta, uno sgabello) non si disegna. Nelle finestre
  // strette si vede più pavimento, e il taglio arretra.
  camera.near = camera.position.z - CLEAR;
  keepWidth(scene, camera, 1.35, (narrow) => {
    camera.near = camera.position.z - (narrow ? CLEAR + 1 : CLEAR);
  });
  const points = extremes(rules);
  const unkeep = keepInView(scene, camera, context.canvas, context.host, (base) => onScreen(base, points));
  // Dietro c'è la cella del braccio: il carrello sta appena fuori dalla barriera.
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-robotics',
    light: lightUrl,
    scale: light.scala,
    at: [-CELL.x, 0, -(CELL.z + CELL.d / 2 + 0.45)],
  });

  const steel = standard('#8b8f94', 0.35, 0.85);
  const dark = standard('#26221d', 0.4, 0.6);
  const orange = standard('#fa9f0b', 0.45, 0.25);
  const plywood = standard('#c59a63', 0.65);
  const block = (
    size: readonly [number, number, number],
    material: THREE.Material,
    at: readonly [number, number, number],
    parent: THREE.Object3D = scene,
  ) => mesh(new RoundedBoxGeometry(...size, 2, Math.min(...size) * 0.2), material, at, parent);

  // Il binario, con i suoi due montanti.
  block([5, 0.11, 0.16], steel, [0, RAIL + 0.16, 0]);
  for (const side of [-2.45, 2.45]) block([0.14, RAIL + 0.2, 0.18], steel, [side, (RAIL + 0.2) / 2, -0.05]);

  const cart = new THREE.Group();
  scene.add(cart);
  block([0.46, 0.22, 0.3], orange, [0, RAIL + 0.08, 0], cart);
  for (const side of [-0.15, 0.15])
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 18), steel, [side, RAIL + 0.22, 0], cart).rotation.x =
      Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 20), steel, [0, RAIL, 0], cart).rotation.x = Math.PI / 2;

  // Cavo, gancio e pezzo: girano insieme attorno al perno.
  const length = Math.min(LONGEST, rules.cable);
  const pendulum = new THREE.Group();
  pendulum.position.y = RAIL;
  cart.add(pendulum);
  const wire = new THREE.MeshBasicMaterial({ color: COLORS.still, toneMapped: false });
  const cable = mesh(new THREE.CylinderGeometry(0.026, 0.026, 1, 8), wire, [0, -length / 2, 0], pendulum);
  cable.scale.y = length;
  const load = new THREE.Group();
  load.position.y = -length;
  pendulum.add(load);
  mesh(new THREE.TorusGeometry(0.06, 0.018, 10, 24), steel, [0, 0, 0], load);

  // Un pezzo diverso per ogni cassa: ingranaggio, motore, pacco di celle.
  const pieces = [new THREE.Group(), new THREE.Group(), new THREE.Group()] as const;
  for (const piece of pieces) {
    piece.position.y = -0.22;
    load.add(piece);
  }
  const gear = pieces[0];
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 32), orange, [0, 0, 0], gear).rotation.x = Math.PI / 2;
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5;
    block([0.07, 0.07, 0.08], orange, [Math.cos(angle) * 0.19, Math.sin(angle) * 0.19, 0], gear).rotation.z =
      angle;
  }
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 20), steel, [0, 0, 0], gear).rotation.x = Math.PI / 2;
  const motor = pieces[1];
  mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 32), steel, [0, -0.02, 0], motor);
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 32), dark, [0, 0.08, 0], motor);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 14), dark, [0, 0.16, 0], motor);
  const pack = pieces[2];
  block([0.38, 0.22, 0.22], standard('#2f5a41', 0.5), [0, -0.02, 0], pack);
  for (const side of [-0.09, 0.09])
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 14), steel, [side, 0.12, 0], pack);

  // La cassa: compensato, con il bordo di gomma largo quanto il margine concesso.
  const crate = new THREE.Group();
  scene.add(crate);
  const glowing = standard('#ffb02e', 0.5);
  glowing.emissive.set('#ffb02e');
  glowing.emissiveIntensity = 0.85;
  const wide = rules.margin * 2 + 0.34;
  block([wide, 0.04, 0.5], plywood, [0, 0.03, 0], crate);
  for (const z of [-0.25, 0.25]) block([wide + 0.06, RIM - 0.08, 0.04], plywood, [0, 0.15, z], crate);
  for (const x of [-wide / 2, wide / 2]) {
    block([0.05, RIM - 0.04, 0.54], plywood, [x, 0.17, 0], crate);
    block([0.08, 0.05, 0.58], glowing, [x, RIM - 0.01, 0], crate);
  }
  for (const z of [-0.25, 0.25]) block([wide, 0.04, 0.06], glowing, [0, RIM - 0.08, z], crate);
  // La cassa da riempire è illuminata, con una freccia sopra.
  const shine = new THREE.PointLight('#ffd98a', 1.4, 1.8, 2);
  shine.position.set(0, 0.75, 0.45);
  crate.add(shine);
  const pointer = new THREE.Group();
  crate.add(pointer);
  const paintArrow = keep(new THREE.MeshBasicMaterial({ color: '#ffd23f', toneMapped: false }));
  mesh(new THREE.ConeGeometry(0.16, 0.18, 4), paintArrow, [0, 0.58, 0.3], pointer).rotation.x = Math.PI;
  mesh(new THREE.BoxGeometry(0.08, 0.16, 0.06), paintArrow, [0, 0.74, 0.3], pointer);
  const lamp = standard('#3a4a1c', 0.4);
  lamp.emissive.set('#b8ff3a');
  lamp.emissiveIntensity = 0;
  block([0.16, 0.07, 0.03], lamp, [0, 0.2, 0.29], crate);

  // Il passaggio stretto: due montanti a strisce, il pezzo deve passarci in mezzo.
  if (rules.gate) {
    const paint = standard('#ffffff', 0.5);
    paint.map = keep(stripes());
    for (const z of [-0.34, 0.34]) block([0.1, 1.15, 0.1], paint, [0, 0.575, z]);
  }

  // Un arco di puntini segna fin dove arriva l'oscillazione.
  const ink = keep(new THREE.MeshBasicMaterial({ color: '#b8ff3a', toneMapped: false }));
  const dot = keep(new THREE.SphereGeometry(0.018, 10, 8));
  const arc = Array.from({ length: 29 }, (_, i) => {
    const degrees = (i - 14) * 3;
    const angle = (degrees * Math.PI) / 180;
    const bead = new THREE.Mesh(dot, ink);
    bead.position.set(Math.sin(angle) * 0.55, RAIL - Math.cos(angle) * 0.55, 0.06);
    cart.add(bead);
    return { bead, degrees };
  });

  return {
    scene,
    camera,
    /** Dove stanno carrello e pezzo, e quanto è ampia l'oscillazione. */
    pose(x: number, angle: number, swing: number): void {
      cart.position.x = x;
      pendulum.rotation.z = angle;
      for (const { bead, degrees } of arc) bead.visible = Math.abs(degrees) <= Math.max(1, swing);
      const color = COLORS[steadiness(rules, swing)];
      ink.color.set(color);
      wire.color.set(color);
      // Sopra la cassa la freccia lascia il posto al peso.
      pointer.visible = Math.abs(x - crate.position.x) > rules.margin + 0.15;
    },
    /** La freccia saltella: `time` in secondi. */
    bob(time: number): void {
      pointer.position.y = Math.abs(Math.sin(time * 3)) * 0.08;
    },
    /** Il punto della cassa, o del peso appeso, scritto in `into`. */
    spot(what: 'crate' | 'load', into: THREE.Vector3): THREE.Vector3 {
      if (what === 'crate') return into.set(crate.position.x, 0.3, 0.25);
      load.getWorldPosition(into);
      into.y -= 0.22;
      return into;
    },
    /** La cassa da riempire: dove sta e quale pezzo è appeso. */
    next(at: number, which: number): void {
      crate.position.x = at;
      lamp.emissiveIntensity = 0;
      pieces.forEach((piece, i) => (piece.visible = i === which % pieces.length));
      load.position.y = -length;
      cable.scale.y = length;
      cable.position.y = -length / 2;
    },
    /** Il cavo cala e il pezzo entra nella cassa: da 0 a 1. */
    lower(amount: number): void {
      const depth = length + amount * Math.max(0, RAIL - length - 0.22 - 0.22);
      load.position.y = -depth;
      cable.scale.y = depth;
      cable.position.y = -depth / 2;
      lamp.emissiveIntensity = amount;
      pointer.visible = false;
    },
    dispose(): void {
      unkeep();
      removeRoom();
      stage.dispose();
    },
  };
}
