// La cabina del tasto: il tasto di ottone sul suo legno, la lampada a bulbo, la striscia sul leggio, il
// cartello delle lettere e, lontano, l'altra lampada.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { withSurfaces } from '../../rendering/surfaces';
import { merge, paint } from '../../world/campus/kit';
import { createStage, keepWidth, painted } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { drawChart, drawStrip, sheet, type Paper } from './papers';

/** Di quanto gira la leva quando è giù. */
const DOWN = 0.12;
const LAMP = [0, 0.07, -0.24] as const;

export function createKeyView(
  context: Pick<ShellContext, 'environment' | 'quality' | 't' | 'reducedMotion' | 'canvas'>,
) {
  const { t, reducedMotion, canvas } = context;
  const stage = createStage(context);
  const { scene, camera, mesh, keep, standard } = stage;
  scene.environmentIntensity = 0.9;
  camera.position.set(0, 1.62, 2.75);
  camera.lookAt(0, 0.4, -0.02);
  camera.updateMatrixWorld();
  keepWidth(scene, camera, 1.7);

  const brass = standard('#dcaa4c', 0.28, 1);
  const black = standard('#17171a', 0.22, 0.15);
  const steel = standard('#c9ced3', 0.32, 0.9);
  const wood = keep(withSurfaces(new THREE.MeshStandardMaterial({ vertexColors: true })));

  /** Tanti pezzi dello stesso materiale, un disegno solo. */
  const solid = (
    parts: THREE.BufferGeometry[],
    material: THREE.Material,
    parent: THREE.Object3D = scene,
  ): THREE.Mesh => {
    const flat = parts.map((part) => {
      if (!part.index) return part;
      const copy = part.toNonIndexed();
      part.dispose();
      return copy;
    });
    return mesh(merge(flat), material, [0, 0, 0], parent);
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.008) =>
    new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z);
  const rod = (r: number, h: number, x: number, y: number, z: number, sides = 16) =>
    new THREE.CylinderGeometry(r, r, h, sides).translate(x, y, z);
  /** Un perno di traverso, lungo z. */
  const pin = (r: number, h: number, x: number, y: number, z: number) =>
    rod(r, h, 0, 0, 0)
      .rotateX(Math.PI / 2)
      .translate(x, y, z);
  /** Un pezzo tornito: coppie raggio, altezza, dal basso in su. */
  const turned = (profile: readonly (readonly [number, number])[], x = 0, y = 0, z = 0, sides = 28) =>
    new THREE.LatheGeometry(
      profile.map(([r, h]) => new THREE.Vector2(r, h)),
      sides,
    ).translate(x, y, z);
  const screw = (x: number, y: number, z: number) =>
    turned(
      [
        [0.018, 0],
        [0.017, 0.007],
        [0.01, 0.012],
        [0, 0.012],
      ],
      x,
      y,
      z,
      12,
    );
  const tube = (points: readonly (readonly number[])[], radius: number, steps: number) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))),
      steps,
      radius,
      6,
    );

  // Il tasto.
  const telegraph = new THREE.Group();
  telegraph.position.set(1.12, 0, 0.18);
  telegraph.rotation.y = -0.4;
  telegraph.scale.setScalar(1.12);
  scene.add(telegraph);
  solid([paint(box(0.86, 0.08, 0.44, 0, 0.04, 0, 0.02), '#8a5530', 'wood')], wood, telegraph);
  const knurl = [
    [0.012, 0],
    [0.034, 0.006],
    [0.034, 0.028],
    [0.02, 0.036],
    [0, 0.036],
  ] as const;
  solid(
    [
      box(0.68, 0.012, 0.22, -0.01, 0.086, 0, 0.004),
      ...[-0.085, 0.085].flatMap((z) => [
        rod(0.022, 0.1, -0.08, 0.14, z),
        new THREE.SphereGeometry(0.026, 14, 10).translate(-0.08, 0.195, z),
      ]),
      pin(0.012, 0.2, -0.08, 0.175, 0),
      rod(0.032, 0.01, 0.19, 0.096, 0),
      rod(0.022, 0.018, -0.26, 0.098, 0),
      ...[-0.13, 0.13].flatMap((z) => [
        rod(0.014, 0.07, -0.36, 0.115, z, 12),
        turned(knurl, -0.36, 0.1, z, 16),
      ]),
      ...[-0.39, 0.39].flatMap((x) => [-0.175, 0.175].map((z) => screw(x, 0.08, z))),
    ],
    brass,
    telegraph,
  );
  const lever = new THREE.Group();
  lever.position.set(-0.08, 0.175, 0);
  telegraph.add(lever);
  solid(
    [
      box(0.64, 0.042, 0.056, 0.1, 0, 0, 0.018),
      pin(0.036, 0.08, 0, 0, 0),
      rod(0.019, 0.06, 0.37, 0.046, 0),
      rod(0.012, 0.09, -0.18, -0.005, 0, 10),
      turned(knurl, -0.18, 0.026, 0, 16),
      rod(0.015, 0.032, 0.27, -0.034, 0, 10),
    ],
    brass,
    lever,
  );
  solid(
    [
      turned(
        [
          [0.046, 0],
          [0.04, 0.012],
          [0.022, 0.022],
          [0.026, 0.034],
          [0.086, 0.048],
          [0.094, 0.068],
          [0.078, 0.084],
          [0.04, 0.094],
          [0, 0.096],
        ],
        0.37,
        0.062,
        0,
      ),
    ],
    black,
    lever,
  );
  const coil = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [Math.cos(a) * 0.024, (i / 48) * 0.062, Math.sin(a) * 0.024];
  });
  const spring = solid([tube(coil, 0.0052, 96)], steel, telegraph);
  spring.position.set(0.05, 0.092, 0);
  telegraph.updateMatrixWorld(true);
  const terminal = telegraph.localToWorld(new THREE.Vector3(-0.36, 0.14, -0.13)).toArray();

  // La lampada a bulbo, col suo filo fino al tasto.
  const lamp = new THREE.Group();
  lamp.position.set(...LAMP);
  scene.add(lamp);
  solid(
    [
      paint(
        turned([
          [0, -0.07],
          [0.2, -0.07],
          [0.2, 0.03],
          [0.17, 0.05],
          [0.155, 0.076],
          [0, 0.076],
        ]),
        '#6e4124',
        'wood',
      ),
    ],
    wood,
    lamp,
  );
  solid(
    [
      turned([
        [0.105, 0.076],
        [0.1, 0.092],
        [0.062, 0.104],
        [0.056, 0.2],
        [0.076, 0.214],
        [0.076, 0.238],
        [0.05, 0.244],
        [0, 0.244],
      ]),
    ],
    brass,
    lamp,
  );
  solid(
    [-0.022, 0.022].map((x) => rod(0.005, 0.22, x * 1.4, 0.35, 0, 6)),
    steel,
    lamp,
  );
  const wire = keep(new THREE.MeshBasicMaterial({ color: '#6b5a4a', toneMapped: false }));
  mesh(
    tube(
      [
        [-0.031, 0.455, 0],
        [-0.045, 0.49, 0],
        [-0.022, 0.47, 0.012],
        [0, 0.5, 0],
        [0.022, 0.47, -0.012],
        [0.045, 0.49, 0],
        [0.031, 0.455, 0],
      ],
      0.007,
      40,
    ),
    wire,
    [0, 0, 0],
    lamp,
  ).castShadow = false;
  const glass = keep(
    new THREE.MeshStandardMaterial({
      color: '#d9ecf2',
      roughness: 0.06,
      metalness: 0.3,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      emissive: '#ffa21f',
    }),
  );
  mesh(
    turned([
      [0.05, 0.238],
      [0.058, 0.285],
      [0.102, 0.34],
      [0.15, 0.42],
      [0.166, 0.49],
      [0.15, 0.57],
      [0.106, 0.628],
      [0.05, 0.66],
      [0, 0.666],
    ]),
    glass,
    [0, 0, 0],
    lamp,
  ).castShadow = false;
  const round = keep(
    painted(128, 128, (c) => {
      const light = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      light.addColorStop(0, 'rgba(255,235,170,1)');
      light.addColorStop(0.35, 'rgba(255,180,70,0.5)');
      light.addColorStop(1, 'rgba(255,160,40,0)');
      c.fillStyle = light;
      c.fillRect(0, 0, 128, 128);
    }),
  );
  const halo = (size: number, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const material = keep(
      new THREE.SpriteMaterial({
        map: round,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const sprite = new THREE.Sprite(material);
    sprite.scale.setScalar(size);
    sprite.position.set(x, y, z);
    parent.add(sprite);
    return material;
  };
  const glow = halo(0.95, lamp, 0, 0.47, 0.02);
  const shine = new THREE.PointLight('#ffb050', 0, 3.5);
  shine.position.set(0, 0.5, 0.2);
  lamp.add(shine);
  solid(
    [
      tube(
        [
          terminal,
          [terminal[0] - 0.08, 0.012, terminal[2] - 0.16],
          [0.42, 0.012, -0.3],
          [LAMP[0] + 0.16, 0.04, LAMP[2]],
        ],
        0.011,
        40,
      ),
    ],
    black,
  );

  // Il cartello delle lettere, in piedi a sinistra.
  const chart = new THREE.Group();
  chart.position.set(-1.13, 0, -0.08);
  chart.rotation.set(-0.1, 0.22, 0);
  scene.add(chart);
  solid([paint(box(1.05, 0.87, 0.045, 0, 0.45, 0, 0.015), '#6e4124', 'wood')], wood, chart);
  const letters = sheet(848, 672);
  const card = (width: number, height: number, map: THREE.Texture, parent: THREE.Object3D) => {
    const material = keep(new THREE.MeshBasicMaterial({ map: keep(map), toneMapped: false }));
    // Un velo di penombra: la carta bianca piena, di sera, sembra uno schermo.
    material.color.setScalar(0.9);
    const node = mesh(new THREE.PlaneGeometry(width, height), material, [0, 0, 0], parent);
    node.castShadow = false;
    return node;
  };
  card(0.99, 0.785, letters.texture, chart).position.set(0, 0.45, 0.025);

  // La striscia sul leggio, col suo rotolo.
  const stand = new THREE.Group();
  stand.position.set(-0.04, 0.215, 0.46);
  stand.rotation.x = -0.6;
  scene.add(stand);
  solid(
    [
      paint(box(1.16, 0.43, 0.03, 0, 0, 0, 0.01), '#6e4124', 'wood'),
      paint(rod(0.085, 0.07, 0, 0, 0, 28).rotateX(Math.PI / 2), '#e9dfc2', 'paint').translate(
        -0.65,
        -0.07,
        0.04,
      ),
    ],
    wood,
    stand,
  );
  solid([box(1.12, 0.03, 0.05, 0.01, -0.2, 0.035), pin(0.025, 0.09, -0.65, -0.07, 0.045)], brass, stand);
  const strip = sheet(1180, 360);
  card(1.09, 0.333, strip.texture, stand).position.set(0, 0.012, 0.018);

  // Lontano, su un colle con la sua casa, l'altra lampada.
  const night = keep(new THREE.MeshBasicMaterial({ color: '#2e2334' }));
  const far = new THREE.Group();
  far.position.set(1.45, 0.02, -3.4);
  scene.add(far);
  solid(
    [
      new THREE.SphereGeometry(1, 64, 16).scale(4.5, 0.7, 0.4).translate(-0.4, -0.95, 0),
      new THREE.BoxGeometry(0.24, 0.18, 0.1).translate(-0.24, -0.21, 0),
      new THREE.ConeGeometry(0.19, 0.12, 4).rotateY(Math.PI / 4).translate(-0.24, -0.06, 0),
      new THREE.CylinderGeometry(0.01, 0.022, 0.4, 8).translate(0, -0.09, 0),
    ],
    night,
    far,
  ).castShadow = false;
  const pane = keep(new THREE.MeshBasicMaterial({ color: '#c98f4e', toneMapped: false }));
  mesh(new THREE.PlaneGeometry(0.05, 0.05), pane, [-0.26, -0.21, 0.06], far);
  const answer = keep(new THREE.MeshBasicMaterial({ color: '#4a4456', toneMapped: false }));
  mesh(new THREE.SphereGeometry(0.045, 14, 10), answer, [0, 0.12, 0], far);
  const farGlow = halo(0.55, far, 0, 0.12, 0.08);

  const off = new THREE.Color('#6b5a4a');
  const on = new THREE.Color('#fff4c8');
  const farOff = new THREE.Color('#4a4456');
  let lit = 0;
  let wanted = 0;
  let farLit = false;

  /** Movimento ridotto: la lampada cambia luce piano e senza bagliore forte. */
  function shineAt(level: number): void {
    const soft = reducedMotion ? 0.35 : 1;
    glass.emissiveIntensity = level * 1.5 * (reducedMotion ? 0.45 : 1);
    glass.opacity = 0.3 + level * 0.45;
    wire.color.lerpColors(off, on, level);
    glow.opacity = level * 0.9 * soft;
    shine.intensity = level * 2.6 * soft;
  }

  function setFar(show: boolean): void {
    farLit = show;
    answer.color.copy(show ? on : farOff);
    farGlow.opacity = show ? (reducedMotion ? 0.35 : 0.95) : 0;
  }

  let chartLit: string | null = null;
  const point = new THREE.Vector3();
  /** Ciò che non deve uscire dallo schermo. */
  const subject = [
    [-1.66, 0.9, 0],
    [-1.66, 0.03, 0.04],
    [LAMP[0], 0.75, LAMP[2]],
    [1.5, 0.14, -3.4],
    [1.62, 0.05, 0.57],
    [1.57, 0.34, 0.34],
    [-0.78, 0.03, 0.6],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  /** A partita finita basta la striscia, sopra l'esito; chi ha vinto vede anche chi risponde. */
  const strips = [
    [-0.62, 0.39, 0.36],
    [0.54, 0.04, 0.6],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const answered = [...strips, new THREE.Vector3(1.5, 0.14, -3.4)];

  shineAt(0);
  setFar(false);

  return {
    scene,
    camera,
    subject,
    strips,
    answered,
    /** Il tasto va giù sotto il dito. */
    setKey(down: boolean): void {
      lever.rotation.z = down ? -DOWN : 0;
      spring.scale.y = down ? 0.74 : 1;
    },
    setLamp(show: boolean): void {
      wanted = show ? 1 : 0;
    },
    setFar,
    get farLit(): boolean {
      return farLit;
    },
    paper(content: Paper): void {
      strip.redraw((c) => drawStrip(c, t, content));
    },
    /** La lettera accesa sul cartello. */
    chart(letter: string): void {
      if (letter === chartLit) return;
      chartLit = letter;
      letters.redraw((c) => drawChart(c, t, letter));
    },
    draw(delta: number): void {
      const step = delta * (reducedMotion ? 9 : 40);
      lit += Math.max(-step, Math.min(step, wanted - lit));
      shineAt(lit);
    },
    /** Il punto dello schermo è sul tasto? Tutta la base vale, con un margine per il dito. */
    onKey(x: number, y: number): boolean {
      const screen = canvas.getBoundingClientRect();
      camera.updateMatrixWorld();
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      for (let i = 0; i < 8; i++) {
        point.set(i & 1 ? 0.45 : -0.45, i & 2 ? 0.3 : 0, i & 4 ? 0.23 : -0.23);
        telegraph.localToWorld(point).project(camera);
        const px = screen.left + ((point.x + 1) / 2) * screen.width;
        const py = screen.top + ((1 - point.y) / 2) * screen.height;
        left = Math.min(left, px);
        right = Math.max(right, px);
        top = Math.min(top, py);
        bottom = Math.max(bottom, py);
      }
      const pad = 16;
      return x >= left - pad && x <= right + pad && y >= top - pad && y <= bottom + pad;
    },
    keySpot(): THREE.Vector3 {
      return lever.localToWorld(point.set(0.37, 0.15, 0));
    },
    lampSpot(): THREE.Vector3 {
      return point.set(LAMP[0], LAMP[1] + 0.47, LAMP[2]);
    },
    dispose(): void {
      scene.onBeforeRender = () => {};
      shine.dispose();
      stage.dispose();
    },
  };
}
