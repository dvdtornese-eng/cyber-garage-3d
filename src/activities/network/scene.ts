// Il tavolo delle reti in 3D: computer, router, armadio di strada, server, cavi veri e il messaggio che
// viaggia come luce. Due disposizioni: il viaggio fino al server e la rete dell'area pausa.

import * as THREE from 'three';
import { contactShadow, createKit, softDisc, type Detail, type Kit } from '../../explorer/kit';
import { LINKS, NODES, readable, strangers, type NetState } from '../../simulation/network-safety';
import { createWall } from '../workshop';

const DARK = 0x17181b;
const BLACK = 0x0c0c0d;
const ALU = 0x8d939b;
const STEEL = 0xc2c7cd;
const LIME = 0x9fe31c;
const AMBER = 0xf2b41e;
const DANGER = 0xff5a2a;
const YELLOW = 0xd9a21c;

type Node = (typeof NODES)[number];
type Link = (typeof LINKS)[number];

const AT: Record<Node, number> = { computer: -2.55, router: -0.85, internet: 0.9, server: 2.45 };

function box(kit: Kit, size: [number, number, number], color: number, at: [number, number, number]): void {
  kit.box(size, color, at, 'matte', 0);
}

/** Il portatile; `lid` è il coperchio con lo schermo, che sulla scrivania si toglie. */
function laptop(detail: Detail, lid = true): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([1.25, 0.09, 0.86], ALU, [0, 0.055, 0], 'brushed', 0.035);
  box(kit, [1.12, 0.012, 0.46], DARK, [0, 0.101, -0.1]);
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 12; col++)
      kit.box(
        [0.074, 0.028, 0.068],
        0x2b2c31,
        [-0.495 + col * 0.09, 0.11, -0.28 + row * 0.088],
        'matte',
        0.01,
      );
  kit.box([0.42, 0.012, 0.22], 0x70767e, [0, 0.103, 0.28], 'brushed', 0.004);
  for (const side of [-1, 1])
    kit.add(
      new THREE.CylinderGeometry(0.035, 0.035, 0.18, 14).rotateZ(Math.PI / 2),
      DARK,
      [side * 0.4, 0.1, -0.42],
      'gloss',
    );
  if (!lid) return kit.build('tastiera');
  kit.place(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.1, -0.42),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.24, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  kit.box([1.25, 0.84, 0.05], ALU, [0, 0.42, 0], 'brushed', 0.02);
  box(kit, [1.18, 0.77, 0.012], BLACK, [0, 0.42, 0.028]);
  kit.box([1.08, 0.66, 0.006], 0x0d1a08, [0, 0.42, 0.036], 'glow', 0);
  // La finestra della chat sullo schermo.
  kit.box([1.0, 0.07, 0.002], 0x2a2d26, [0, 0.7, 0.04], 'glow', 0);
  [0.52, 0.38, 0.6, 0.3].forEach((width, i) =>
    kit.box(
      [width, 0.05, 0.002],
      i % 2 ? LIME : 0x4d6b1c,
      [i % 2 ? 0.18 : -0.16, 0.57 - i * 0.11, 0.04],
      'glow',
      0,
    ),
  );
  kit.cylinder(0.01, 0.01, 0x333333, [0, 0.81, 0.03], 'gloss', 8);
  kit.place(null);
  return kit.build('computer');
}

interface Router {
  group: THREE.Group;
  lamps: THREE.MeshBasicMaterial[];
}

function router(detail: Detail): Router {
  const kit = createKit(1, detail);
  kit.box([1.15, 0.24, 0.62], DARK, [0, 0.17, 0], 'gloss', 0.09);
  for (const x of [-0.45, 0.45])
    for (const z of [-0.2, 0.2]) kit.cylinder(0.055, 0.05, BLACK, [x, 0.025, z], 'rubber', 12);
  for (let x = -0.4; x <= 0.4; x += 0.1) box(kit, [0.03, 0.012, 0.34], BLACK, [x, 0.292, -0.04]);
  box(kit, [0.86, 0.09, 0.012], 0x25272b, [0, 0.17, 0.312]);
  for (const [x, lean] of [
    [-0.48, 0.3],
    [0, 0],
    [0.48, -0.3],
  ] as const) {
    kit.cylinder(0.05, 0.14, BLACK, [x, 0.25, -0.34], 'rubber', 16);
    kit.place(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0.3, -0.34),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, lean)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    kit.cylinder(0.032, 0.66, DARK, [0, 0.33, 0], 'matte', 14);
    kit.cylinder(0.038, 0.05, BLACK, [0, 0.66, 0], 'rubber', 14);
    kit.place(null);
  }
  const group = kit.build('router');
  const lamps = [-0.3, -0.15, 0, 0.15, 0.3].map((x) => {
    const material = new THREE.MeshBasicMaterial({ color: LIME, toneMapped: false });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), material);
    lamp.position.set(x, 0.17, 0.322);
    group.add(lamp);
    return material;
  });
  return { group, lamps };
}

/** L'armadio di strada: il nodo di internet. */
function cabinet(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([1.06, 0.12, 0.72], 0x55524c, [0, 0.06, 0], 'matte', 0.02);
  kit.box([0.96, 1.2, 0.62], 0x6d757d, [0, 0.72, 0], 'brushed', 0.04);
  kit.box([1.06, 0.1, 0.7], 0x4b5259, [0, 1.36, 0], 'brushed', 0.03);
  box(kit, [0.012, 1.08, 0.012], BLACK, [0, 0.72, 0.312]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) box(kit, [0.3, 0.022, 0.012], BLACK, [side * 0.24, 0.3 + i * 0.055, 0.312]);
    kit.box([0.035, 0.2, 0.035], STEEL, [side * 0.07, 0.8, 0.325], 'metal', 0.01);
  }
  box(kit, [0.5, 0.16, 0.012], AMBER, [-0.21, 1.08, 0.314]);
  for (let i = 0; i < 4; i++)
    kit.add(
      new THREE.SphereGeometry(0.022, 8, 6),
      i === 2 ? AMBER : LIME,
      [0.12 + i * 0.08, 1.1, 0.315],
      'glow',
    );
  return kit.build('armadio');
}

function server(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  for (const x of [-0.34, 0.34])
    for (const z of [-0.26, 0.26]) kit.cylinder(0.06, 0.07, BLACK, [x, 0.035, z], 'rubber', 12);
  kit.box([0.9, 1.66, 0.74], DARK, [0, 0.9, 0], 'gloss', 0.05);
  for (let i = 0; i < 7; i++) {
    const y = 0.28 + i * 0.2;
    kit.box([0.74, 0.165, 0.03], 0x3a3e45, [0, y, 0.375], 'brushed', 0.012);
    for (let x = -0.27; x < 0.1; x += 0.052) box(kit, [0.022, 0.1, 0.006], BLACK, [x, y, 0.392]);
    kit.box([0.14, 0.035, 0.035], STEEL, [0.19, y, 0.4], 'metal', 0.01);
    kit.add(new THREE.SphereGeometry(0.018, 8, 6), i % 3 === 1 ? AMBER : LIME, [0.32, y, 0.393], 'glow');
  }
  for (const side of [-1, 1]) kit.box([0.04, 1.6, 0.04], STEEL, [side * 0.42, 0.9, 0.37], 'brushed', 0.008);
  return kit.build('server');
}

function phone(detail: Detail, screen: number): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([0.36, 0.055, 0.66], 0x2b2d31, [0, 0.035, 0], 'gloss', 0.026);
  kit.box([0.32, 0.006, 0.57], screen, [0, 0.065, 0], 'glow', 0);
  box(kit, [0.09, 0.004, 0.02], BLACK, [0, 0.069, -0.265]);
  const built = kit.build('telefono');
  built.scale.setScalar(1.2);
  return built;
}

function printer(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([0.9, 0.36, 0.62], 0x55585e, [0, 0.19, 0], 'matte', 0.07);
  kit.box([0.82, 0.08, 0.5], 0x33353a, [0, 0.41, -0.02], 'gloss', 0.03);
  box(kit, [0.62, 0.05, 0.012], BLACK, [0, 0.17, 0.314]);
  kit.box([0.54, 0.012, 0.28], 0xe8e2d0, [0, 0.15, 0.38], 'matte', 0);
  kit.box([0.5, 0.012, 0.4], 0xe8e2d0, [0, 0.62, -0.36], 'matte', 0);
  box(kit, [0.18, 0.012, 0.09], 0x0d1a08, [0.26, 0.455, 0.14]);
  kit.add(new THREE.SphereGeometry(0.02, 8, 6), LIME, [0.36, 0.3, 0.315], 'glow');
  return kit.build('stampante');
}

/** Spina del cavo di rete, con la linguetta. */
function plug(kit: Kit, at: THREE.Vector3, color: number): void {
  kit.box([0.16, 0.1, 0.12], color, [at.x, at.y, at.z], 'gloss', 0.02);
  box(kit, [0.08, 0.025, 0.07], STEEL, [at.x, at.y + 0.062, at.z]);
}

const curve = (points: readonly (readonly [number, number, number])[]) =>
  new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));

/** Il percorso di ogni tratto: la prima è un'onda radio per aria, gli altri due sono cavi sul banco. */
const PATHS: Record<Link, THREE.CatmullRomCurve3> = {
  wifi: curve([
    [AT.computer + 0.3, 0.75, -0.3],
    [(AT.computer + AT.router) / 2, 1.2, -0.3],
    [AT.router - 0.45, 0.95, -0.34],
  ]),
  cavo: curve([
    [AT.router + 0.5, 0.16, -0.3],
    [AT.router + 0.82, 0.05, 0.1],
    [AT.router + 0.95, 0.05, 0.48],
    [AT.internet - 0.55, 0.05, 0.36],
    [AT.internet - 0.46, 0.2, 0.05],
  ]),
  sito: curve([
    [AT.internet + 0.46, 0.2, 0.05],
    [AT.internet + 0.6, 0.05, 0.42],
    [AT.internet + 0.9, 0.05, 0.55],
    [AT.server - 0.66, 0.05, 0.3],
    [AT.server - 0.44, 0.22, 0.05],
  ]),
};

function cables(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  for (const [path, color] of [
    [PATHS.cavo, YELLOW],
    [PATHS.sito, BLACK],
  ] as const) {
    kit.add(new THREE.TubeGeometry(path, 80, 0.048, 12), color, [0, 0, 0], 'gloss');
    for (const t of [0, 1]) plug(kit, path.getPoint(t), t === 0 ? 0xd8dde2 : 0x9aa0a6);
  }
  return kit.build('cavi');
}

interface Pulse {
  group: THREE.Group;
  set(path: THREE.Curve<THREE.Vector3>, at: number, color: number, envelope: boolean): void;
}

const white = () => softDisc(0xffffff);

/** La luce che corre: un nocciolo, un alone e una scia. */
function pulse(glow: THREE.Texture): Pulse {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 14, 10),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
  );
  const trail = [0.62, 0.3, 0.22, 0.16, 0.11].map((size, i) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        transparent: true,
        opacity: i === 0 ? 0.9 : 0.75 - i * 0.13,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    sprite.scale.setScalar(size);
    group.add(sprite);
    return sprite;
  });
  const kit = createKit(1, 'low');
  kit.box([0.3, 0.19, 0.035], 0xf1ead6, [0, 0, 0], 'glow', 0);
  for (const side of [-1, 1])
    kit.add(
      new THREE.BoxGeometry(0.175, 0.014, 0.008).rotateZ(side * 0.54),
      0x6a5f45,
      [side * 0.074, 0.043, 0.022],
      'glow',
    );
  const letter = kit.build('busta');
  group.add(core, letter);
  return {
    group,
    set(path, at, color, envelope) {
      const point = path.getPointAt(at);
      core.position.copy(point);
      core.material.color.set(color);
      letter.position.set(point.x, point.y + 0.26, point.z);
      letter.visible = envelope;
      trail.forEach((sprite, i) => {
        sprite.material.color.set(color);
        sprite.position.copy(path.getPointAt(Math.max(0, at - Math.max(0, i - 0.0) * 0.05)));
      });
    },
  };
}

/** Lucchetto chiuso o lente: che cosa vede chi guarda quel tratto. */
function sign(detail: Detail, kind: 'lock' | 'lens'): THREE.Group {
  const kit = createKit(1, detail);
  if (kind === 'lock') {
    kit.box([0.26, 0.21, 0.1], LIME, [0, 0, 0], 'gloss', 0.035);
    kit.add(new THREE.TorusGeometry(0.085, 0.026, 10, 24, Math.PI), STEEL, [0, 0.14, 0], 'metal');
    for (const side of [-1, 1]) kit.cylinder(0.026, 0.07, STEEL, [side * 0.085, 0.12, 0], 'metal', 10);
    kit.cylinder(0.03, 0.02, BLACK, [0, 0, 0.055], 'matte', 10);
  } else {
    kit.add(new THREE.TorusGeometry(0.16, 0.028, 10, 32), STEEL, [0, 0.04, 0], 'metal');
    kit.add(
      new THREE.CylinderGeometry(0.035, 0.042, 0.24, 12).rotateZ(0.75),
      BLACK,
      [0.19, -0.14, 0],
      'gloss',
    );
    kit.add(new THREE.CircleGeometry(0.14, 32), DANGER, [0, 0.04, -0.02], 'glow');
  }
  const built = kit.build(kind);
  if (kind === 'lens')
    built.traverse((node) => {
      if (node instanceof THREE.Mesh && node.userData.finish === 'glow') {
        const glass = node.material as THREE.MeshBasicMaterial;
        glass.transparent = true;
        glass.opacity = 0.28;
      }
    });
  return built;
}

/** Puntini di onde radio fra un apparecchio e il router. */
function waves(from: THREE.Vector3, to: THREE.Vector3, color: number): THREE.Group {
  const group = new THREE.Group();
  const middle = from.clone().add(to).multiplyScalar(0.5);
  middle.y += 0.55;
  const path = new THREE.QuadraticBezierCurve3(from, middle, to);
  const geometry = new THREE.SphereGeometry(0.028, 8, 6);
  const material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  for (let i = 1; i < 12; i++) {
    const dot = new THREE.Mesh(geometry, material);
    dot.position.copy(path.getPoint(i / 12));
    group.add(dot);
  }
  group.userData.path = path;
  return group;
}

function at(object: THREE.Object3D, x: number, z = 0, turn = 0): THREE.Object3D {
  object.position.set(x, 0, z);
  object.rotation.y = turn;
  return object;
}

function shadow(width: number, depth: number, x: number, z = 0): THREE.Mesh {
  const mesh = contactShadow(width, depth, 0.004);
  mesh.position.set(x, 0.004, z);
  return mesh;
}

export type Layout = 'line' | 'home' | 'desk';

/** Punti in cui stanno le etichette, nelle misure della scena. */
export interface Spot {
  id: string;
  point: THREE.Vector3;
}

export interface NetScene {
  group: THREE.Group;
  /** Cose che si toccano con il mouse, con la chiave del comando in `userData.key`. */
  targets: THREE.Object3D[];
  show(layout: Layout, state: NetState, looking: boolean): void;
  spots(): readonly Spot[];
  update(delta: number): void;
}

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

export function createNetScene(detail: Detail, reducedMotion: boolean): NetScene {
  const group = new THREE.Group();
  const glow = white();
  const wall = createWall(detail);
  wall.position.set(0, -0.15, -2.7);
  group.add(wall);

  // ---- il viaggio ----
  const line = new THREE.Group();
  line.add(
    at(laptop(detail), AT.computer),
    at(router(detail).group, AT.router),
    at(cabinet(detail), AT.internet),
    at(server(detail), AT.server),
    cables(detail),
    shadow(1.7, 1.2, AT.computer),
    shadow(1.5, 0.9, AT.router),
    shadow(1.4, 1.1, AT.internet),
    shadow(1.3, 1.1, AT.server),
  );
  // Archi del Wi-Fi attorno alle antenne del router, rivolti al computer.
  const radio = [0.28, 0.46, 0.64].map((radius) => {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.014, 6, 32, Math.PI * 0.62),
      new THREE.MeshBasicMaterial({ color: STEEL, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    arc.position.set(AT.router - 0.46, 0.88, -0.34);
    arc.rotation.z = Math.PI * 0.69;
    line.add(arc);
    return arc;
  });
  const message = pulse(glow);
  const flows = LINKS.map((link) => {
    const flow = pulse(glow);
    const lock = sign(detail, 'lock');
    const lens = sign(detail, 'lens');
    const middle = PATHS[link].getPointAt(0.5);
    for (const mark of [lock, lens]) {
      mark.position.set(middle.x, middle.y + 0.55, middle.z);
      mark.scale.setScalar(1.35);
    }
    line.add(flow.group, lock, lens);
    return { link, flow, lock, lens, active: false, color: LIME, open: false };
  });
  line.add(message.group);

  // ---- la rete dell'area pausa ----
  const home = new THREE.Group();
  const main = router(detail);
  const HUB = v(0, 0.62, -0.55);
  home.add(at(main.group, 0, -0.55), shadow(1.5, 0.9, 0, -0.55));
  interface Device {
    id: string;
    object: THREE.Object3D;
    waves: THREE.Group;
    point: THREE.Vector3;
  }
  function device(
    id: string,
    object: THREE.Object3D,
    x: number,
    z: number,
    color: number,
    turn = 0,
    hub = HUB,
  ): Device {
    at(object, x, z, turn);
    const link = waves(v(x, 0.35, z), hub, color);
    const under = shadow(1, 0.9, x, z);
    object.userData.shadow = under;
    home.add(object, link, under);
    return { id, object, waves: link, point: v(x, id === 'printer' || id === 'yours' ? 1.05 : 0.45, z) };
  }
  const yours = device('yours', laptop(detail), -1.9, 0.3, LIME, 0.35);
  const print = device('printer', printer(detail), 1.75, -0.35, LIME, -0.3);
  const visitor = device('visitor', phone(detail, 0x2f4a12), -0.45, 0.95, LIME, 0.25);
  // La rete ospiti: una piastra a parte con il suo segnale.
  const guestAt = v(2.05, 0, 1);
  const pad = createKit(1, detail);
  pad.box([1.15, 0.03, 1.05], AMBER, [0, 0.016, 0], 'matte', 0.012);
  pad.box([1.05, 0.034, 0.95], 0x2a261f, [0, 0.019, 0], 'matte', 0.012);
  const guestPad = pad.build('piastra-ospiti');
  guestPad.position.copy(guestAt);
  const guest = device('guest', phone(detail, 0x6b4a08), guestAt.x, guestAt.z, AMBER, -0.2);
  home.add(guestPad);
  const intruders = [
    [0.95, 0.95],
    [-1.05, -1.3],
    [0.95, -1.35],
  ].map(([x, z], i) => {
    const thing = device(`stranger-${i}`, phone(detail, 0x8a1408), x!, z!, DANGER, i * 0.7 - 0.5);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: DANGER,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    halo.scale.setScalar(1.2);
    halo.position.set(0, 0.15, 0);
    thing.object.add(halo);
    return thing;
  });

  // ---- la scrivania per password e posta ----
  const desk = new THREE.Group();
  desk.add(
    at(laptop(detail, false), 0),
    shadow(1.7, 1.2, 0),
    at(phone(detail, 0x2f4a12), 0.86, 0.2, -0.3),
    shadow(0.6, 0.85, 0.86, 0.2),
  );

  group.add(line, home, desk);
  group.traverse((node) => (node.raycast = () => {}));

  // Zone invisibili da toccare.
  const hitMaterial = new THREE.MeshBasicMaterial();
  const targets: THREE.Object3D[] = [];
  const hit = (geometry: THREE.BufferGeometry, key: string) => {
    const mesh = new THREE.Mesh(geometry, hitMaterial);
    mesh.visible = false;
    mesh.userData.key = key;
    line.add(mesh);
    targets.push(mesh);
  };
  const SIZE: Record<Node, [number, number, number]> = {
    computer: [1.3, 1, 0.9],
    router: [1.2, 1.1, 0.7],
    internet: [1.05, 1.45, 0.75],
    server: [0.95, 1.75, 0.8],
  };
  for (const node of NODES) {
    const [w, h, d] = SIZE[node];
    hit(new THREE.BoxGeometry(w, h, d).translate(AT[node], h / 2, 0), `node-${node}`);
  }
  for (const link of LINKS) hit(new THREE.TubeGeometry(PATHS[link], 32, 0.22, 6), `link-${link}`);

  const lineSpots: Spot[] = [
    ...NODES.map((node) => ({ id: `node-${node}`, point: v(AT[node], 0, 0.72) })),
    ...LINKS.map((link) => ({ id: `link-${link}`, point: v(PATHS[link].getPointAt(0.5).x, 0, 1.4) })),
  ];
  let spots: readonly Spot[] = lineSpots;

  let reached = 1;
  let travel = 1;
  let clock = 0;
  let looking = false;

  /** La tappa del messaggio: fermo sull'ultima, o in corsa sul tratto appena percorso. */
  function placeMessage(): void {
    const index = Math.max(0, reached - 2);
    const path = PATHS[LINKS[index]!];
    message.set(path, reached === 1 ? 0 : travel, LIME, true);
  }

  function placeFlows(): void {
    flows.forEach((flow, i) => {
      if (!flow.active) return;
      const t = reducedMotion ? 0.5 : (clock * 0.45 + i * 0.3) % 1;
      flow.flow.set(PATHS[flow.link], t, flow.color, flow.open);
    });
  }

  return {
    group,
    targets,
    spots: () => spots,
    show(layout, state, look) {
      looking = look;
      line.visible = layout === 'line';
      home.visible = layout === 'home';
      desk.visible = layout === 'desk';

      if (state.reached !== reached) {
        travel = state.reached > reached && !reducedMotion ? 0 : 1;
        reached = state.reached;
      }
      message.group.visible = !looking;
      placeMessage();

      for (const flow of flows) {
        flow.active = looking && (state.sealed || state.inspected.includes(flow.link));
        flow.open = flow.active && readable(state, flow.link);
        flow.color = flow.open ? DANGER : LIME;
        flow.flow.group.visible = flow.active;
        flow.lock.visible = flow.active && !flow.open;
        flow.lens.visible = flow.open;
      }
      placeFlows();
      const wifi = flows[0]!;
      for (const arc of radio)
        (arc.material as THREE.MeshBasicMaterial).color.set(wifi.active ? wifi.color : STEEL);

      // La rete di casa: chi è collegato e con quale protezione.
      const guests = state.router.guest === 'on';
      const lamp = { none: DANGER, old: AMBER, new: LIME }[state.router.protection as 'none' | 'old' | 'new'];
      main.lamps.forEach((material, i) => {
        material.color.set(
          i === 0
            ? LIME
            : i === 1
              ? state.router.password === 'strong'
                ? LIME
                : AMBER
              : i === 2
                ? lamp
                : LIME,
        );
        if (i === 3) material.color.set(state.router.updates === 'on' ? LIME : 0x333333);
        if (i === 4) material.color.set(guests ? AMBER : 0x333333);
      });
      const shown = (thing: Device, on: boolean) => {
        thing.object.visible =
          thing.waves.visible =
          (thing.object.userData.shadow as THREE.Mesh).visible =
            on;
      };
      shown(visitor, !guests);
      shown(guest, guests);
      guestPad.visible = guests;
      const count = strangers(state);
      intruders.forEach((thing, i) => shown(thing, i < count));

      if (layout === 'line') spots = lineSpots;
      else if (layout === 'home')
        spots = [yours, print, visitor, guest, ...intruders]
          .filter((thing) => thing.object.visible)
          .map((thing) => ({ id: thing.id, point: thing.point }));
      else spots = [{ id: 'hinge', point: v(0, 0.1, -0.42) }];
    },
    update(delta) {
      if (reducedMotion) return;
      clock += delta;
      if (travel < 1) travel = Math.min(1, travel + delta * 1.1);
      if (!looking) placeMessage();
      else placeFlows();
      radio.forEach((arc, i) => {
        (arc.material as THREE.MeshBasicMaterial).opacity =
          0.25 + 0.45 * Math.max(0, Math.sin(clock * 3 - i * 0.9));
      });
    },
  };
}
