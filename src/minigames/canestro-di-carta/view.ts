// L'area pausa vista da chi tira: la stanza vera con la sua luce, il cestino di rete, la pallina di carta,
// il ventilatore e i puntini che dicono dove si mira e dove è passato l'ultimo lancio.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASKET } from '../../content/rooms/garage-break';
import { isTouch } from '../../explorer/touch';
import { disposeTree } from '../../rendering/dispose';
import { addBreakRoom } from '../break-room';
import type { ShellContext } from '../shell/types';
import { fitToHost } from '../strato-su-strato/fit';
import { FOV, frameFor, place as pose, type Pose } from './frame';
import {
  BALL_RADIUS,
  RIM,
  THROW_HEIGHT,
  basketAt,
  reach,
  trace,
  type Game,
  type Level,
  type Reach,
} from './logic';

const COLOR = {
  night: '#16110e',
  wire: '#aab2bf',
  net: '#5a6272',
  paper: '#f2efe6',
  fan: '#2a2f38',
  blade: '#4fd8f0',
  ribbon: '#ff9a3c',
  aim: '#ff9a3c',
  trail: '#fff4e0',
} as const;
/** Il cestino è disegnato con questo raggio; i livelli lo stringono. */
const RADIUS = 0.17;
const TRAIL = 60;
const AIM = 40;
/** Secondi di volo fra un puntino e l'altro della mira. */
const AIM_GAP = 0.05;

const ring = (radius: number, thick: number, y: number) =>
  new THREE.TorusGeometry(radius, thick, 4, 20).rotateX(Math.PI / 2).translate(0, y, 0);

const join = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
};

/** La rete di metallo: fili incrociati a rombi, il fondo e l'anello di base. Il bordo è a parte, più chiaro. */
function netGeometry(): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0);
  const at = (angle: number, y: number) =>
    new THREE.Vector3(Math.cos(angle) * RADIUS, y, Math.sin(angle) * RADIUS);
  const wires = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2).flatMap((angle) =>
    [-0.7, 0.7].map((twist) => {
      const from = at(angle, 0.015);
      const way = at(angle + twist, RIM).sub(from);
      const wire = new THREE.CylinderGeometry(0.004, 0.004, way.length(), 3, 1, true);
      wire.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.clone().normalize()));
      const middle = from.addScaledVector(way, 0.5);
      return wire.translate(middle.x, middle.y, middle.z);
    }),
  );
  const bottom = new THREE.CircleGeometry(RADIUS, 20).rotateX(-Math.PI / 2).translate(0, 0.012, 0);
  return join([...wires, ring(RADIUS, 0.009, 0.015), bottom]);
}

/** La griglia davanti alle pale: due cerchi e quattro raggi. */
function grilleGeometry(): THREE.BufferGeometry {
  const rings = [0.06, 0.115].map((radius) =>
    new THREE.TorusGeometry(radius, 0.004, 3, 20).rotateY(Math.PI / 2),
  );
  const spokes = Array.from({ length: 4 }, (_, i) =>
    new THREE.BoxGeometry(0.006, 0.34, 0.006).rotateX((i * Math.PI) / 4),
  );
  return join([...rings, ...spokes]).translate(-0.045, 0.68, 0);
}

/** Un foglio accartocciato: un sasso di carta, sempre uguale. */
function paperGeometry(): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(BALL_RADIUS, 1);
  const points = ball.getAttribute('position');
  const point = new THREE.Vector3();
  for (let i = 0; i < points.count; i++) {
    point.fromBufferAttribute(points, i);
    // Gli stessi punti si muovono insieme: il foglio non si apre.
    const dent = Math.sin(point.x * 911 + point.y * 577 + point.z * 353);
    point.multiplyScalar(1 + dent * 0.22);
    points.setXYZ(i, point.x, point.y, point.z);
  }
  ball.computeVertexNormals();
  return ball;
}

export interface Scene {
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; contact: number };
  sync(game: Game, delta: number): void;
  /** La mira, o null per toglierla. */
  aim(shot: { angle: number; force: number } | null): void;
  /** Il lancio è partito: si misura tutta la sua strada, con il carrello dov'è. */
  thrown(shot: { angle: number; force: number }): void;
  dispose(): void;
}

export function createScene(
  { quality, environment, canvas, host, reducedMotion, calm, models }: ShellContext,
  level: Level,
): Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLOR.night);

  const sun = new THREE.DirectionalLight('#ffe2bd', 1.7);
  sun.position.set(BASKET[0] - 1.5, 3, BASKET[1] + 1.6);
  sun.target.position.set(BASKET[0] - 1.5, 0, BASKET[1]);
  sun.castShadow = quality.shadowMapSize > 0;
  sun.shadow.mapSize.setScalar(quality.shadowMapSize || 1);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 1.4, bottom: -1.4, near: 1, far: 6 });
  scene.add(sun, sun.target, new THREE.HemisphereLight('#fff1dd', '#40302a', 0.9));

  const leaveRoom = addBreakRoom(scene, models);

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const metal = new THREE.MeshStandardMaterial({ color: COLOR.wire, roughness: 0.35, metalness: 0.8 });
  metal.envMap = environment('studio');
  const gunmetal = new THREE.MeshStandardMaterial({ color: COLOR.net, roughness: 0.4, metalness: 0.8 });
  gunmetal.envMap = metal.envMap;
  const dark = new THREE.MeshStandardMaterial({ color: COLOR.fan, roughness: 0.6 });
  const paper = new THREE.MeshStandardMaterial({ color: COLOR.paper, roughness: 0.9, flatShading: true });
  const sheet3d = paperGeometry();

  const basket = new THREE.Group();
  const body = new THREE.Group();
  add(netGeometry(), gunmetal, body);
  add(ring(RADIUS, 0.012, RIM), metal, body);
  // Due fogli finiti dentro chissà quando.
  add(sheet3d, paper, body).position.set(0.05, 0.055, 0.03);
  add(sheet3d, paper, body).position.set(-0.06, 0.05, -0.02);
  basket.add(body);
  // Il carrello: un pianale basso con le ruote.
  const cart = new THREE.Group();
  add(new THREE.BoxGeometry(0.46, 0.03, 0.4).translate(0, -0.02, 0), dark, cart);
  for (const x of [-0.18, 0.18])
    for (const z of [-0.17, 0.17])
      add(
        new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10).rotateX(Math.PI / 2).translate(x, -0.045, z),
        metal,
        cart,
      );
  basket.add(cart);
  basket.position.set(BASKET[0], 0.07, BASKET[1]);
  scene.add(basket);

  // Il ventilatore soffia verso chi tira: un nastro legato davanti dice quanto.
  const fan = new THREE.Group();
  fan.position.set(BASKET[0] + 0.5, 0, BASKET[1] - 0.35);
  add(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 20).translate(0, 0.015, 0), dark, fan);
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8).translate(0, 0.3, 0), metal, fan);
  add(new THREE.TorusGeometry(0.17, 0.012, 6, 28).rotateY(Math.PI / 2).translate(-0.02, 0.68, 0), metal, fan);
  add(grilleGeometry(), metal, fan);
  const rotor = new THREE.Group();
  rotor.position.set(0, 0.68, 0);
  const blade = new THREE.MeshStandardMaterial({ color: COLOR.blade, roughness: 0.4 });
  for (let i = 0; i < 3; i++)
    add(new THREE.BoxGeometry(0.012, 0.14, 0.07).translate(0, 0.075, 0), blade, rotor).rotation.x =
      (i * Math.PI * 2) / 3;
  fan.add(rotor);
  const strip = new THREE.PlaneGeometry(0.34, 0.035, 12, 1).translate(-0.17, 0, 0);
  const rest = Float32Array.from(strip.getAttribute('position').array);
  const ribbon = add(
    strip,
    new THREE.MeshStandardMaterial({ color: COLOR.ribbon, side: THREE.DoubleSide, roughness: 0.8 }),
    fan,
  );
  ribbon.position.set(-0.04, 0.8, 0);
  scene.add(fan);

  const ball = add(sheet3d, paper);
  // Un filo arancione attorno: si vede anche davanti alle lattine accese.
  const edge = new THREE.Mesh(
    sheet3d,
    new THREE.MeshBasicMaterial({ color: COLOR.aim, side: THREE.BackSide, toneMapped: false }),
  );
  edge.scale.setScalar(1.25);
  ball.add(edge);
  // Un po' più grande del vero: è la cosa da prendere, e si guarda da lontano.
  ball.scale.setScalar(1.35);
  // Il cerchio che chiama il dito: c'è solo finché la pallina aspetta.
  const call = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.008, 6, 40),
    new THREE.MeshBasicMaterial({ color: COLOR.aim, toneMapped: false }),
  );
  scene.add(call);

  const dots = (count: number, color: string, size: number) => {
    const material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), material, count);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const trail = dots(TRAIL, COLOR.trail, 0.012);
  const guide = dots(AIM, COLOR.aim, 0.016);
  const place = new THREE.Matrix4();

  // Di fianco, ad altezza occhi: chi tira a sinistra, il cestino a destra, bancone e distributori dietro.
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 30);
  // Col dito le proporzioni sono quelle del riquadro, senza scritte sopra: serve meno margine.
  const touch = isTouch();
  const calmHalf = touch ? 0.98 : 1.08;
  const origin = BASKET[0] - level.distance;
  /** Fin dove arriva il tiro che si sta mirando o che è in aria, e da dove lo si guarda. */
  const span: Reach = { left: 0, right: 0, top: 0 };
  const wanted: Pose = { x: 0, y: 0, fov: FOV };
  const seen: Pose = { x: 0, y: 0, fov: FOV };
  let aspect = 0;
  /** Senza `delta` la camera è subito al suo posto. */
  function frame(delta?: number): void {
    const ratio = !touch && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : camera.aspect;
    frameFor(level, span, ratio, calmHalf, origin, BASKET[1], wanted);
    // Si allarga in fretta, si stringe con calma: la pallina non arriva mai al bordo.
    const rate = wanted.fov > seen.fov ? 18 : 3;
    const step = delta === undefined || reducedMotion || !aspect ? 1 : 1 - Math.exp(-rate * delta);
    seen.x += (wanted.x - seen.x) * step;
    seen.y += (wanted.y - seen.y) * step;
    seen.fov += (wanted.fov - seen.fov) * step;
    aspect = camera.aspect = ratio;
    pose(camera, seen, origin, BASKET[1]);
  }
  frame();
  const unfit = fitToHost(scene, camera, canvas, host, frame);

  /** Da dove parte la pallina, in questo livello. */
  let start = 0;
  let flying: Game['flight'] = null;
  let mark = 0;
  let clock = 0;
  /** L'ultima mira disegnata: i puntini si rifanno solo quando cambia. */
  const aimed = { angle: 0, force: 0 };
  let now: Game | null = null;

  const dot = (x: number, y: number) => {
    if (guide.count < AIM) guide.setMatrixAt(guide.count++, place.makeTranslation(start + x, y, BASKET[1]));
  };

  return {
    view: { scene, camera, contact: 0.05 },
    sync(game, delta) {
      now = game;
      clock += delta;
      const { flight } = game;
      start = BASKET[0] - level.distance;
      basket.position.x = start + basketAt(game);
      basket.scale.set(level.radius / RADIUS, 1, level.radius / RADIUS);
      // Il bordo sta all'altezza delle regole anche quando il cestino è sul carrello.
      cart.visible = level.cart > 0;
      basket.position.y = level.cart > 0 ? 0.06 : 0;
      body.scale.y = level.cart > 0 ? (RIM - 0.06) / RIM : 1;
      fan.visible = level.wind > 0;
      if (!reducedMotion) rotor.rotation.x += delta * 14;
      const points = strip.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        const along = -rest[i * 3]!;
        const wave = reducedMotion ? 0 : Math.sin(clock * 12 - along * 24) * along * 0.12;
        // Più aria, più il nastro sta teso.
        points.setY(i, rest[i * 3 + 1]! + wave - along * along * (1.5 - level.wind) * 1.6);
      }
      points.needsUpdate = true;

      if (flight !== flying) {
        flying = flight;
        trail.count = 0;
        mark = 0;
      }
      if (flight) {
        ball.position.set(start + flight.x, flight.y, BASKET[1]);
        if (!flight.result) {
          if (!reducedMotion) ball.rotation.z -= delta * 7;
          if ((level.trail || calm) && flight.time >= mark && trail.count < TRAIL) {
            trail.setMatrixAt(trail.count++, place.makeTranslation(ball.position));
            trail.instanceMatrix.needsUpdate = true;
            mark = flight.time + 0.035;
          }
        }
      } else ball.position.set(start, THROW_HEIGHT, BASKET[1]);
      if (!reducedMotion) call.scale.setScalar(1 + Math.sin(clock * 4) * 0.12);
      frame(delta);
    },
    aim(shot) {
      call.visible = shot !== null && shot.force === 0;
      if (!shot) {
        guide.count = 0;
        return;
      }
      // La prossima pallina è già in mano.
      ball.position.set(start, THROW_HEIGHT, BASKET[1]);
      call.position.copy(ball.position);
      if (guide.count && shot.angle === aimed.angle && shot.force === aimed.force) return;
      guide.count = 0;
      aimed.angle = shot.angle;
      aimed.force = shot.force;
      if (now) reach(now, shot.angle, shot.force, span);
      trace(level, shot.angle, shot.force, AIM_GAP, calm ? 1 : level.aim, dot);
      guide.instanceMatrix.needsUpdate = true;
    },
    thrown(shot) {
      if (now) reach(now, shot.angle, shot.force, span);
    },
    dispose() {
      unfit();
      // Gli ambienti sono del gioco: si staccano, non si liberano.
      metal.envMap = gunmetal.envMap = null;
      trail.dispose();
      guide.dispose();
      disposeTree(scene);
      leaveRoom();
    },
  };
}
