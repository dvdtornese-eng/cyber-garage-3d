// La livella: cornice gialla, liquido verde sotto il vetro, tre viti che la sollevano. La bolla è disegnata come si vede
// in una livella vera: il bordo scuro, la luce in alto e il riflesso in basso.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { CELL, DEEP, HOLD, RING, VENT, WALL, WIDE, placeOf, type Glass, type Level } from './logic';

const MARGIN = 10;
const FOV = 24;
const PITCH = 0.95;
/** Quanto si inclina al massimo, e a che altezza sta sulle viti. */
const LEAN = 0.2;
const HIGH = 0.34;
/** Il liquido sotto il vetro: il fondo, e la bolla appena sotto il vetro. */
const FLOOR = -0.035;
const TOP = 0.018;
const BUBBLES = 2;

const liquid = (level: Level) =>
  painted(1024, 640, (c) => {
    const green = c.createRadialGradient(460, 250, 40, 512, 320, 640);
    green.addColorStop(0, '#d8f35a');
    green.addColorStop(0.45, '#9fd62c');
    green.addColorStop(1, '#4f8a12');
    c.fillStyle = green;
    c.fillRect(0, 0, 1024, 640);
    // La luce che passa nel liquido, a onde.
    c.globalAlpha = 0.1;
    c.strokeStyle = '#f7ffd0';
    for (let i = 0; i < 34; i++) {
      c.lineWidth = 3 + scatter(i) * 9;
      c.beginPath();
      const y = scatter(i + 40) * 640;
      c.moveTo(-20, y);
      c.bezierCurveTo(
        300,
        y + 70 * (scatter(i + 7) - 0.5),
        640,
        y - 90 * (scatter(i + 9) - 0.5),
        1050,
        y + 30,
      );
      c.stroke();
    }
    c.globalAlpha = 1;
    const at = (spot: readonly [number, number]) => {
      const { x, z } = placeOf(spot);
      return [(x / WIDE + 0.5) * 1024, (z / DEEP + 0.5) * 640] as const;
    };
    const scale = 1024 / WIDE;
    const [tx, ty] = at(level.target);
    c.fillStyle = 'rgba(246,255,210,0.42)';
    c.beginPath();
    c.arc(tx, ty, RING * scale, 0, 7);
    c.fill();
    for (const spot of level.vents) {
      const [x, y] = at(spot);
      const dark = c.createRadialGradient(x, y, VENT * scale * 0.6, x, y, VENT * scale * 2.3);
      dark.addColorStop(0, 'rgba(20,40,4,0.6)');
      dark.addColorStop(1, 'rgba(20,40,4,0)');
      c.fillStyle = dark;
      c.fillRect(x - 120, y - 120, 240, 240);
    }
  });

const bubbleFace = () =>
  painted(256, 256, (c) => {
    const body = c.createRadialGradient(128, 128, 20, 128, 128, 120);
    body.addColorStop(0, 'rgba(240,255,190,0.5)');
    body.addColorStop(0.62, 'rgba(226,250,150,0.5)');
    body.addColorStop(0.84, 'rgba(60,98,10,0.85)');
    body.addColorStop(0.95, 'rgba(36,62,4,0.95)');
    body.addColorStop(1, 'rgba(36,62,4,0)');
    c.fillStyle = body;
    c.beginPath();
    c.arc(128, 128, 122, 0, 7);
    c.fill();
    c.filter = 'blur(3px)';
    c.fillStyle = 'rgba(255,255,255,0.96)';
    c.beginPath();
    c.ellipse(92, 76, 30, 17, -0.6, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(244,255,200,0.9)';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(128, 128, 84, 0.35, 1.5);
    c.stroke();
  });

const ringFace = () =>
  painted(256, 256, (c) => {
    c.strokeStyle = '#17210a';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(128, 128, 112, 0, 7);
    c.stroke();
    c.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(128 + Math.cos((i * Math.PI) / 2) * 112, 128 + Math.sin((i * Math.PI) / 2) * 112);
      c.lineTo(128 + Math.cos((i * Math.PI) / 2) * 88, 128 + Math.sin((i * Math.PI) / 2) * 88);
      c.stroke();
    }
  });

/** I riflessi del vetro: due strisce oblique che scorrono quando si inclina. */
const shine = () =>
  painted(512, 320, (c) => {
    c.clearRect(0, 0, 512, 320);
    for (const [x, wide, alpha] of [
      [120, 60, 0.2],
      [205, 18, 0.16],
      [390, 34, 0.12],
    ] as const) {
      c.fillStyle = `rgba(255,255,255,${alpha})`;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + wide, 0);
      c.lineTo(x + wide - 120, 320);
      c.lineTo(x - 120, 320);
      c.fill();
    }
  });

export function createLevelScene(context: ShellContext, level: Level) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.environmentIntensity = 0.75;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.4, 3, 1.1);
      light.intensity = 2.2;
      light.color.set('#ffe7c8');
      Object.assign(light.shadow.camera, { left: -1.5, right: 1.5, top: 1.2, bottom: -1.2 });
    }
  const plate = new THREE.Group();
  plate.position.y = HIGH;
  scene.add(plate);
  const body = new THREE.Group();
  plate.add(body);

  const yellow = standard('#f0a91c', 0.38, 0.15);
  const black = standard('#1c1e1f', 0.5);
  const steel = standard('#b9c1c4', 0.3, 0.85);
  const brass = standard('#c9963a', 0.32, 0.8);
  const [outX, outZ] = [WIDE / 2 + 0.06, DEEP / 2 + 0.06];
  for (const side of [-1, 1]) {
    mesh(new RoundedBoxGeometry(WIDE + 0.24, 0.13, 0.12, 4, 0.03), yellow, [0, -0.02, side * outZ], body);
    mesh(new RoundedBoxGeometry(0.12, 0.13, DEEP + 0.2, 4, 0.03), yellow, [side * outX, -0.02, 0], body);
    mesh(
      new RoundedBoxGeometry(0.1, 0.15, DEEP + 0.28, 4, 0.03),
      black,
      [side * (outX + 0.1), -0.02, 0],
      body,
    );
    mesh(new THREE.BoxGeometry(WIDE, 0.012, 0.012), black, [0, TOP + 0.02, side * (DEEP / 2 + 0.004)], body);
    mesh(new THREE.BoxGeometry(0.012, 0.012, DEEP), black, [side * (WIDE / 2 + 0.004), TOP + 0.02, 0], body);
    for (const z of [-1, 1]) {
      const screw = mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.012, 18),
        steel,
        [side * outX, 0.047, z * outZ],
        body,
      );
      screw.castShadow = false;
      mesh(
        new THREE.BoxGeometry(0.032, 0.004, 0.006),
        black,
        [side * outX, 0.055, z * outZ],
        body,
      ).rotation.y = side + z;
    }
  }
  // Le tacche nere sulla cornice, come su un metro.
  for (let i = 1; i < 16; i++)
    mesh(
      new THREE.BoxGeometry(0.004, 0.004, i % 2 ? 0.025 : 0.045),
      black,
      [(i / 16 - 0.5) * WIDE, 0.046, outZ - 0.03],
      body,
    );
  mesh(new THREE.BoxGeometry(WIDE + 0.02, 0.03, DEEP + 0.02), black, [0, FLOOR - 0.02, 0], body);

  const wet = mesh(
    new THREE.PlaneGeometry(WIDE, DEEP).rotateX(-Math.PI / 2),
    keep(
      new THREE.MeshStandardMaterial({
        map: keep(liquid(level)),
        emissive: '#86c41c',
        emissiveIntensity: 0.16,
        roughness: 0.5,
      }),
    ),
    [0, FLOOR, 0],
    plate,
  );
  wet.castShadow = false;
  const wallPaint = standard('#f7f2e2', 0.35);
  for (const [x1, y1, x2, y2] of level.walls) {
    const long = Math.hypot(x2 - x1, y2 - y1) * CELL + WALL * 2;
    const wall = mesh(
      new RoundedBoxGeometry(long, TOP - FLOOR + 0.006, WALL * 2, 3, 0.009),
      wallPaint,
      [((x1 + x2) / 2) * CELL - WIDE / 2, (TOP + FLOOR) / 2, ((y1 + y2) / 2) * CELL - DEEP / 2],
      body,
    );
    if (x1 === x2) wall.rotation.y = Math.PI / 2;
  }
  for (const spot of level.vents) {
    const { x, z } = placeOf(spot);
    mesh(new THREE.TorusGeometry(VENT, 0.011, 10, 32).rotateX(Math.PI / 2), brass, [x, TOP - 0.004, z], body);
    const hole = mesh(
      new THREE.CircleGeometry(VENT, 28).rotateX(-Math.PI / 2),
      standard('#0c0f08', 0.9),
      [x, TOP - 0.01, z],
      body,
    );
    hole.castShadow = false;
  }
  mergeStill(body, [], keep);

  const flat = (map: THREE.Texture, wide: number, deep: number, y: number, order: number) => {
    const made = mesh(
      new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2),
      keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })),
      [0, y, 0],
      plate,
    );
    made.castShadow = made.receiveShadow = false;
    made.renderOrder = order;
    return made;
  };
  const home = placeOf(level.target);
  const ring = flat(keep(ringFace()), RING * 2.3, RING * 2.3, TOP + 0.001, 2);
  ring.position.set(home.x, TOP + 0.001, home.z);
  // L'anello che si riempie finché la bolla sta ferma.
  const gauge = new THREE.RingGeometry(RING * 1.1, RING * 1.32, 48, 1, Math.PI / 2, -Math.PI * 2).rotateX(
    -Math.PI / 2,
  );
  const filling = mesh(
    gauge,
    keep(new THREE.MeshBasicMaterial({ color: '#ff7a1a', side: THREE.DoubleSide, toneMapped: false })),
    [home.x, TOP + 0.003, home.z],
    plate,
  );
  filling.castShadow = filling.receiveShadow = false;
  const face = keep(bubbleFace());
  const light = keep(
    painted(128, 128, (c) => {
      const soft = c.createRadialGradient(64, 64, 4, 64, 64, 62);
      soft.addColorStop(0, 'rgba(252,255,214,0.95)');
      soft.addColorStop(0.5, 'rgba(244,255,170,0.4)');
      soft.addColorStop(0.72, 'rgba(38,66,6,0.28)');
      soft.addColorStop(1, 'rgba(38,66,6,0)');
      c.fillStyle = soft;
      c.fillRect(0, 0, 128, 128);
    }),
  );
  const bubbles = Array.from({ length: BUBBLES }, () => ({
    lens: flat(face, 2.08, 2.08, TOP - 0.002, 4),
    glow: flat(light, 2.5, 2.5, FLOOR + 0.002, 3),
  }));
  const gloss = keep(shine());
  gloss.wrapS = THREE.RepeatWrapping;
  flat(gloss, WIDE, DEEP, TOP + 0.012, 5);

  // Le tre viti: due dietro, una davanti. Si allungano con il piano.
  const legs = [
    [-WIDE / 2 + 0.12, -DEEP / 2 - 0.06],
    [WIDE / 2 - 0.12, -DEEP / 2 - 0.06],
    [0, DEEP / 2 + 0.06],
  ].map(([x, z]) => {
    mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.03, 28), black, [x!, 0.015, z!]);
    const wheel = mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.035, 18), brass, [x!, 0.075, z!]);
    const rod = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 14).translate(0, 0.5, 0), steel, [
      x!,
      0.03,
      z!,
    ]);
    return { rod, wheel, at: new THREE.Vector3(x, -0.07, z) };
  });
  // Sul banco: una chiave inglese e due bulloni, per dare la misura.
  const around = new THREE.Group();
  scene.add(around);
  const wrench = new THREE.Group();
  wrench.position.set(-1.34, 0.02, 0.28);
  wrench.rotation.y = 1.15;
  around.add(wrench);
  mesh(new RoundedBoxGeometry(0.52, 0.03, 0.06, 3, 0.012), steel, [0, 0, 0], wrench);
  for (const side of [-1, 1])
    mesh(
      new THREE.TorusGeometry(0.055, 0.022, 10, 24, side > 0 ? 4.6 : Math.PI * 2).rotateX(Math.PI / 2),
      steel,
      [side * 0.29, 0, 0],
      wrench,
    );
  for (const [x, z] of [
    [1.28, 0.34],
    [1.42, 0.16],
  ] as const) {
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 6), steel, [x, 0.02, z], around);
    mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.13, 16), steel, [x, 0.1, z], around);
  }
  mergeStill(around, [], keep);

  const spot = new THREE.Vector3();
  let fitted = '';
  const fit = () => {
    const height = context.canvas.clientHeight || 562;
    const open = context.free();
    const above = open.top + MARGIN;
    const below = Math.max(0, height - open.bottom) + MARGIN;
    const name = `${height} ${above} ${below} ${camera.aspect}`;
    if (name === fitted) return;
    fitted = name;
    const free = Math.max(120, height - above - below);
    const view = Math.max((1.28 * height) / free, 2.02 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const middle = 0.02 - ((above - below) / 2 / height) * view * 1.2;
    camera.fov = FOV;
    camera.position.set(0, HIGH * 0.8 + far * Math.sin(PITCH), middle + far * Math.cos(PITCH));
    camera.lookAt(0, HIGH * 0.8, middle);
    camera.updateProjectionMatrix();
  };

  return {
    scene,
    camera,
    bubble: (glass: Glass, into: THREE.Vector3) =>
      plate.localToWorld(into.set(glass.bubbles[0]!.x, TOP, glass.bubbles[0]!.z)),
    ring: (into: THREE.Vector3) => plate.localToWorld(into.set(home.x, TOP, home.z)),
    pose(glass: Glass, tilt: { x: number; z: number }, fresh: number, won: boolean, time: number): void {
      // Alzare il lato destro gira intorno all'asse che guarda verso chi gioca, alzare quello vicino intorno all'altro.
      plate.rotation.set(-tilt.z * LEAN, 0, tilt.x * LEAN);
      plate.updateMatrixWorld();
      for (const leg of legs) {
        spot.copy(leg.at);
        plate.localToWorld(spot);
        leg.rod.scale.y = Math.max(0.02, spot.y - 0.03);
        leg.wheel.rotation.y = spot.y * 60;
      }
      gloss.offset.x = tilt.x * 0.12 - tilt.z * 0.05;
      bubbles.forEach(({ lens, glow }, i) => {
        const one = glass.bubbles[i];
        lens.visible = glow.visible = !!one;
        if (!one) return;
        const speed = Math.hypot(one.vx, one.vz);
        // Corre: si allunga. Ferma: respira appena. Appena entrata: cresce.
        const long = 1 + Math.min(0.32, speed * 0.5);
        const size = one.r * (i === 0 || glass.bubbles.length > 1 ? Math.min(1, 0.2 + fresh) : 1);
        const wobble = won ? Math.sin(time * 11) * 0.05 : Math.sin(time * 3 + i) * 0.015;
        lens.position.set(one.x, TOP - 0.002, one.z);
        if (speed > 0.02) lens.rotation.y = -Math.atan2(one.vz, one.vx);
        lens.scale.set(size * (long + wobble), 1, size * (1 / long - wobble));
        glow.position.set(one.x + 0.018, FLOOR + 0.002, one.z + 0.022);
        glow.scale.setScalar(size);
      });
      const part = Math.min(1, glass.held / HOLD);
      filling.visible = part > 0.02;
      gauge.setDrawRange(0, Math.ceil(part * 48) * 6);
    },
    fit,
    dispose: stage.dispose,
  };
}
