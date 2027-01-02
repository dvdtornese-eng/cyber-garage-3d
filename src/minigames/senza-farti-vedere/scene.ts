// La rete di Vera in miniatura: piano di noce con cornice d'ottone e disegno inciso, casette di metallo e vetro
// con la luce dentro, canaline in cui la luce scorre, carrelli di guardia col faro. Sul piano, il permesso.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../assets/rooms/network-light.webp?url';
import light from '../../assets/rooms/network-light.json';
import { addRoom } from '../shell/room';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { ahead, COLS, ROWS, type Net, type State } from './logic';

const PITCH = 0.38;
/** La griglia sta a destra: a sinistra c'è il foglio. */
const SHIFT = 0.28;
/** La casetta sta in alto a sinistra della sua piazzola: le canaline restano libere. */
const HX = -0.125;
const HZ = -0.125;
/** Mezzo piano: larghezza e profondità. */
const W = 1.16;
const D = 0.59;
/** Vernice del carrello, luce del suo faro, colore del passo acceso. */
const GUARDS = [
  ['#c8432a', '#ffb18a', '#ff6a40'],
  ['#2a7fc4', '#a8dcff', '#45b4ff'],
] as const;
/** Quanto dura un passo, in secondi. */
const STEP = 0.28;
/** Il punto del pavimento della stanza sopra cui sta il plastico. */
const SPOT = { x: -2.2, z: -0.1 };
/** Gli angoli che devono stare nell'inquadratura. */
const CORNERS = [-W, W].flatMap((x) =>
  [
    [0, D],
    [0, -D],
    [0.2, -0.55],
  ].map(([y, z]) => new THREE.Vector3(x, y, z)),
);
const gridX = (col: number) => (col - 2) * PITCH + SHIFT;
const gridZ = (row: number) => (row - 1) * PITCH + 0.065;

type Geo = THREE.BufferGeometry;
const join = (parts: Geo[]) => mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
/** Un blocco con gli spigoli smussati, che prendono luce; i listelli sottili restano semplici. */
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0): Geo => {
  const thin = Math.min(w, h, d);
  const shape =
    thin < 0.02 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, thin * 0.25);
  return shape.translate(x, y, z);
};
const rod = (r: number, h: number, x = 0, y = 0, z = 0, top = r): Geo =>
  new THREE.CylinderGeometry(top, r, h, 20).translate(x, y, z);
const hoop = (r: number, tube: number, x = 0, y = 0, z = 0): Geo =>
  new THREE.TorusGeometry(r, tube, 8, 32).rotateX(Math.PI / 2).translate(x, y, z);
const ball3 = (r: number, x = 0, y = 0, z = 0): Geo => new THREE.SphereGeometry(r, 18, 12).translate(x, y, z);
const flat = (w: number, d: number): Geo => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

/** Noce con la sua venatura e un disegno inciso: filetti e i quindici posti della rete. */
const engraving = () =>
  painted(1024, 520, (c) => {
    const k = 1024 / (W * 2);
    c.fillStyle = '#5c3f2b';
    c.fillRect(0, 0, 1024, 520);
    for (let i = 0; i < 170; i++) {
      c.strokeStyle = i % 3 ? 'rgba(30,16,8,0.28)' : 'rgba(190,140,90,0.16)';
      c.lineWidth = 1 + scatter(i) * 4;
      const y = scatter(i + 9) * 520;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(300, y + scatter(i + 3) * 30 - 15, 700, y - scatter(i + 5) * 30 + 15, 1024, y);
      c.stroke();
    }
    /** Un solco scuro col labbro chiaro sotto: così si legge inciso. */
    const carve = (path: () => void, wide = 3) => {
      for (const [dy, ink] of [
        [2, 'rgba(232,190,130,0.55)'],
        [0, '#21140b'],
      ] as const) {
        c.save();
        c.translate(0, dy);
        c.lineWidth = wide;
        c.strokeStyle = ink;
        c.beginPath();
        path();
        c.stroke();
        c.restore();
      }
    };
    carve(() => c.rect(38, 38, 948, 444), 7);
    const px = (col: number) => (gridX(col) + W) * k;
    const py = (row: number) => (gridZ(row) + D) * k;
    for (let col = 0; col < COLS; col++)
      for (let row = 0; row < ROWS; row++) {
        carve(() => c.arc(px(col), py(row), 45, 0, Math.PI * 2), 2);
        if (col) carve(() => (c.moveTo(px(col) - 130, py(row)), c.lineTo(px(col) - 45, py(row))), 2);
      }
  });

/** Una striscia o un alone di luce: le tinte date a distanze uguali. */
const shade = (size: number, round: boolean, ...stops: string[]) =>
  painted(size, size, (c) => {
    const half = size / 2;
    const g = round
      ? c.createRadialGradient(half, half, 1, half, half, half - 1)
      : c.createLinearGradient(0, 0, size, 0);
    stops.forEach((ink, i) => g.addColorStop(i / (stops.length - 1), ink));
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  });

export function createNetScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality' | 'canvas'>,
  paper: readonly string[],
) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  camera.fov = 28;
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-network',
    light: lightUrl,
    scale: light.scala,
    at: [-SPOT.x, -0.95, -SPOT.z],
    hide: (p) => p.y > 0.15 && Math.abs(p.x - SPOT.x) < 1.3 && Math.abs(p.z - SPOT.z) < 0.85,
    glow: 1,
  });
  // La sera attorno: la luce buona sta sul plastico, dalla sua lampada e dalle casette.
  scene.environmentIntensity = 0.5;
  for (const node of scene.children) if (node instanceof THREE.Light) node.intensity *= 0.6;

  const glow = (color: string) => keep(new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const add = (parts: Geo[], material: THREE.Material, parent: THREE.Object3D = scene) =>
    mesh(join(parts), material, [0, 0, 0], parent);
  const spread = keep(shade(64, true, '#fff', '#000'));
  const additive = (color: string, opacity: number, map?: THREE.Texture) =>
    keep(
      new THREE.MeshBasicMaterial({
        color,
        opacity,
        map: map ?? null,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );

  const brass = standard('#c59a4a', 0.28, 0.95);
  const steel = standard('#9aa2a8', 0.32, 0.9);
  const dark = standard('#23282d', 0.42, 0.75);
  const walnut = standard('#3f2a1c', 0.55);
  const rubber = standard('#141312', 0.9);
  const glass = keep(
    new THREE.MeshStandardMaterial({
      color: '#8fc4dc',
      roughness: 0.06,
      metalness: 0.4,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  const amber = glow('#ffb327');
  const done = glow('#a6f21d');
  const warm = glow('#ffe3b0');
  const cool = glow('#5fa9bd');
  const amberPool = additive('#ff9d14', 1, spread);
  const donePool = additive('#8fdc14', 0.55, spread);
  const softPool = additive('#3f8fb0', 0.28, spread);
  const flow = keep(shade(64, false, '#0d3a48', '#0d3a48', '#1d6b82', '#d8fbff', '#0d3a48'));
  flow.wrapS = THREE.RepeatWrapping;
  const current = keep(new THREE.MeshBasicMaterial({ map: flow, toneMapped: false }));

  // Il tavolo: fascia e gambe di noce, il piano inciso, la cornice d'ottone con le sue viti.
  add(
    [
      box(W * 2, 0.08, D * 2, 0, -0.046),
      ...[-1.06, 1.06].flatMap((x) => [-0.49, 0.49].map((z) => rod(0.03, 0.87, x, -0.52, z, 0.045))),
    ],
    walnut,
  );
  const plate = keep(engraving());
  mesh(
    flat(W * 2, D * 2),
    new THREE.MeshStandardMaterial({ map: plate, bumpMap: plate, bumpScale: 2, roughness: 0.48 }),
    [0, 0, 0],
  );
  add(
    [
      ...[-D, D].map((z) => box(W * 2 + 0.05, 0.045, 0.05, 0, 0.012, z)),
      ...[-W, W].map((x) => box(0.05, 0.045, D * 2, x, 0.012)),
      ...[-W, W].flatMap((x) => [-D, D].map((z) => box(0.085, 0.056, 0.085, x, 0.012, z))),
    ],
    brass,
  );
  add(
    [-W, W].flatMap((x) => [-D, D].map((z) => rod(0.018, 0.012, x, 0.043, z))),
    steel,
  );

  // Il permesso, per iscritto e firmato.
  const sheet = keep(
    painted(360, 480, (c) => {
      c.fillStyle = '#e9dfc6';
      c.fillRect(0, 0, 360, 480);
      c.fillStyle = '#2b241c';
      c.textAlign = 'center';
      paper.forEach((line, i) => {
        const sign = i === paper.length - 1;
        c.font = !i
          ? '700 58px system-ui, sans-serif'
          : sign
            ? 'italic 700 62px cursive'
            : '600 34px system-ui, sans-serif';
        c.fillText(line, sign ? 130 : 180, !i ? 90 : sign ? 420 : 120 + i * 52, 330);
      });
      c.strokeStyle = '#b3372a';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(280, 400, 40, 0, Math.PI * 2);
      c.stroke();
    }),
  );
  mesh(
    flat(0.4, 0.533),
    new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.9 }),
    [-0.9, 0.003, -0.02],
  ).rotation.y = 0.07;
  // Lasciata lì, una matassa di cavo.
  add([hoop(0.07, 0.009, -0.98, 0.012, 0.42), hoop(0.062, 0.009, -0.965, 0.026, 0.43)], rubber);
  // La lampada da banco: il corpo della luce che cade sul piano.
  add(
    [
      rod(0.055, 0.025, -1.08, 0.045, -0.5),
      rod(0.011, 0.34, -1.08, 0.22, -0.5),
      new THREE.CylinderGeometry(0.03, 0.085, 0.1, 24).rotateZ(0.7).translate(-1.02, 0.42, -0.48),
    ],
    brass,
  );
  add([ball3(0.028, -1.01, 0.4, -0.48)], warm);
  const lamp = new THREE.SpotLight('#ffd29a', 2.6, 4, 0.95, 0.8);
  lamp.position.set(-1, 0.9, -0.45);
  lamp.target.position.set(0.25, 0, 0.1);
  scene.add(lamp, lamp.target);

  const point = (net: Net, node: number, into: THREE.Vector3, y = 0.05) => {
    const [col, row] = net.cells[node]!;
    return into.set(gridX(col), y, gridZ(row));
  };

  // La biglia d'ottone.
  const ball = mesh(new THREE.SphereGeometry(0.056, 32, 20), standard('#e2b552', 0.14, 1), [0, 0.07, 0]);

  // I carrelli: pianale e cofano verniciati, ruote di gomma col mozzo, faro davanti. Guardano verso +X.
  const wheels = [-0.046, 0.046].flatMap((x) => [-0.047, 0.047].map((z) => [x, z] as const));
  const tyre = keep(
    join(wheels.map(([x, z]) => new THREE.TorusGeometry(0.019, 0.009, 8, 20).translate(x, 0.028, z))),
  );
  const metal = keep(
    join([
      ...wheels.map(([x, z]) => rod(0.01, 0.022).rotateX(1.5708).translate(x, 0.028, z)),
      rod(0.026, 0.032).rotateZ(1.5708).translate(0.07, 0.074, 0),
      box(0.012, 0.012, 0.09, 0.074, 0.044, 0),
    ]),
  );
  const shell = keep(
    join([
      box(0.15, 0.028, 0.076, 0, 0.048),
      box(0.066, 0.052, 0.072, -0.036, 0.086),
      box(0.076, 0.01, 0.084, -0.036, 0.117),
      box(0.055, 0.022, 0.05, 0.03, 0.072),
    ]),
  );
  const windows = keep(box(0.05, 0.022, 0.076, -0.03, 0.092));
  const beamShape = keep(
    new THREE.ConeGeometry(0.08, 0.22, 24, 1, true).rotateZ(1.5708 - 0.18).translate(0.19, 0.052, 0),
  );
  const carts = GUARDS.map(([paint, shine, step]) => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(1.25);
    mesh(shell, standard(paint, 0.34, 0.55), [0, 0, 0], body);
    mesh(windows, dark, [0, 0, 0], body);
    mesh(tyre, rubber, [0, 0, 0], body);
    mesh(metal, brass, [0, 0, 0], body);
    mesh(new THREE.CircleGeometry(0.021, 20).rotateY(1.5708), glow('#fff6d8'), [0.087, 0.074, 0], body);
    const beam = new THREE.Mesh(beamShape, additive(shine, 0.2));
    body.add(beam);
    // Il faro vero: illumina il piano davanti.
    const spot = new THREE.SpotLight(shine, 0, 1, 0.5, 0.5);
    spot.position.set(0.085, 0.11, 0);
    spot.target.position.set(0.3, 0, 0);
    group.add(body, spot, spot.target);
    // Il prossimo passo, già acceso: una striscia con la punta, e un anello se aspetta.
    const next = new THREE.Group();
    const lit = glow(step);
    const shaft = mesh(new THREE.BoxGeometry(1, 0.006, 0.022), lit, [0, 0, 0], next);
    const tip = mesh(new THREE.ConeGeometry(0.032, 0.064, 3).rotateZ(-1.5708), lit, [0, 0.004, 0], next);
    const wait = mesh(hoop(0.108, 0.008), lit, [0, 0, 0]);
    shaft.castShadow = tip.castShadow = wait.castShadow = false;
    scene.add(group, next);
    return {
      group,
      body,
      beam,
      spot,
      next,
      shaft,
      tip,
      wait,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
    };
  });

  const ring = (color: string, radius: number) => {
    const node = mesh(hoop(radius, 0.007), glow(color), [0, 0.02, 0]);
    node.castShadow = node.visible = false;
    return node;
  };
  const hint = ring('#b8ff3a', 0.122);
  const lures = [0, 1, 2, 3].map(() => ring('#ffa31a', 0.092));

  // La chiave e la campanella dell'esca.
  const keyPiece = mesh(
    join([
      hoop(0.026, 0.008, -0.035),
      box(0.075, 0.012, 0.012, 0.022),
      box(0.011, 0.012, 0.028, 0.036, 0, 0.016),
      box(0.011, 0.012, 0.022, 0.054, 0, 0.013),
    ]),
    brass,
    [0, 0.08, 0],
  );
  const bell = mesh(join([rod(0.036, 0.05, 0, 0, 0, 0.014), ball3(0.012, 0, 0.035)]), brass, [0, 0.2, 0]);

  const ballFrom = new THREE.Vector3();
  const ballTo = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const other = new THREE.Vector3();

  let net: Net;
  let set: THREE.Group | undefined;
  let doors: THREE.Object3D[] = [];
  let lamps: [THREE.Mesh, THREE.Mesh][] = [];
  let padlock: THREE.Object3D | undefined;
  let travel = 1;
  let clock = 0;
  let flashing = -1;

  /** Le casette e le canaline di una rete. */
  function load(next: Net): void {
    net = next;
    if (set) scene.remove(set);
    set = new THREE.Group();
    scene.add(set);
    const trough: Geo[] = [];
    const rails: Geo[] = [];
    const strips: Geo[] = [];
    const base: Geo[] = [];
    const frame: Geo[] = [];
    const panes: Geo[] = [];
    const inner: Geo[] = [];
    const bulbs: Geo[] = [];
    const pools: Geo[] = [];
    net.links.forEach((list, a) => {
      for (const b of list) {
        if (b < a) continue;
        point(net, a, spot, 0);
        point(net, b, other, 0);
        const turn = Math.abs(spot.x - other.x) > 0.01 ? 0 : Math.PI / 2;
        const place = (g: Geo) =>
          g.rotateY(turn).translate((spot.x + other.x) / 2, 0, (spot.z + other.z) / 2);
        trough.push(place(box(PITCH, 0.014, 0.06, 0, 0.005)));
        for (const z of [-0.027, 0.027]) rails.push(place(box(PITCH, 0.014, 0.007, 0, 0.013, z)));
        const strip = flat(PITCH, 0.02);
        const uv = strip.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3);
        strips.push(place(strip.translate(0, 0.0135, 0)));
      }
    });
    doors = [];
    lamps = [];
    net.cells.forEach((_, node) => {
      point(net, node, spot, 0);
      // La piazzola: un piatto scuro nella sua ghiera d'ottone.
      base.push(rod(0.072, 0.016, spot.x, 0.01, spot.z));
      rails.push(hoop(0.076, 0.009, spot.x, 0.017, spot.z));
      const x = spot.x + (node ? HX : -0.03);
      const z = spot.z + HZ;
      const at = (g: Geo) => g.translate(x, 0, z);
      if (!node) {
        // L'ingresso: un arco d'ottone con la sua luce verde.
        for (const side of [-0.085, 0.085]) rails.push(at(rod(0.014, 0.17, side, 0.085)));
        rails.push(at(box(0.21, 0.03, 0.036, 0, 0.18)));
        mesh(at(box(0.12, 0.012, 0.04, 0, 0.162, 0)), done, [0, 0, 0], set!);
        mesh(flat(0.24, 0.18).translate(x, 0.004, z + 0.05), donePool, [0, 0, 0], set!);
        return;
      }
      base.push(at(box(0.2, 0.022, 0.13, 0, 0.013)));
      for (const px of [-0.085, 0.085])
        for (const pz of [-0.05, 0.05]) frame.push(at(box(0.012, 0.11, 0.012, px, 0.075, pz)));
      for (const pz of [-0.05, 0.05]) frame.push(at(box(0.182, 0.012, 0.012, 0, 0.128, pz)));
      // Il colmo e le falde del tetto.
      frame.push(at(box(0.198, 0.012, 0.012, 0, 0.188)));
      for (const px of [-0.085, 0.085])
        for (const s of [-1, 1])
          frame.push(
            at(
              box(0.01, 0.01, 0.084, 0, 0, 0)
                .rotateX(s * 0.87)
                .translate(px, 0.16, s * 0.027),
            ),
          );
      panes.push(at(box(0.166, 0.104, 0.096, 0, 0.074)));
      panes.push(
        at(
          new THREE.CylinderGeometry(0.062, 0.062, 0.176, 3)
            .rotateZ(1.5708)
            .rotateX(-1.5708)
            .scale(1, 0.66, 1)
            .translate(0, 0.149, 0),
        ),
      );
      // Dentro, un piccolo armadio di rete con le sue spie.
      inner.push(at(box(0.07, 0.08, 0.035, 0.028, 0.064, -0.022)), at(box(0.05, 0.014, 0.05, -0.04, 0.031)));
      const weak = net.weak.indexOf(node);
      if (weak < 0) {
        for (const y of [0.048, 0.066, 0.084]) bulbs.push(at(box(0.04, 0.005, 0.004, 0.028, y, -0.002)));
        bulbs.push(at(ball3(0.013, -0.04, 0.05)));
        pools.push(flat(0.3, 0.24).translate(x, 0.004, z + 0.04));
        inner.push(at(box(0.086, 0.088, 0.008, 0, 0.068, 0.052)));
        return;
      }
      lamps[weak] = [
        mesh(
          join([at(ball3(0.036, -0.03, 0.075)), at(box(0.15, 0.006, 0.09, 0, 0.027))]),
          amber,
          [0, 0, 0],
          set!,
        ),
        mesh(flat(0.48, 0.4).translate(x, 0.005, z + 0.05), amberPool, [0, 0, 0], set!),
      ];
      // Lo sportello sul suo cardine, col pomello.
      const hinge = new THREE.Group();
      hinge.position.set(x - 0.048, 0.068, z + 0.06);
      add([box(0.096, 0.092, 0.01, 0.048), ball3(0.008, 0.082, 0, 0.01)], brass, hinge);
      set!.add(hinge);
      doors[weak] = hinge;
    });
    add(trough, dark, set);
    add(rails, brass, set).castShadow = false;
    add(strips, current, set).castShadow = false;
    add(base, dark, set);
    add(frame, steel, set);
    add(panes, glass, set).castShadow = false;
    add(inner, dark, set);
    add(bulbs, cool, set).castShadow = false;
    add(pools, softPool, set).castShadow = false;
    padlock = undefined;
    if (net.locked >= 0) {
      point(net, net.locked, spot, 0);
      const lock = new THREE.Group();
      lock.position.set(spot.x + HX, 0.085, spot.z + HZ + 0.085);
      add([box(0.066, 0.052, 0.026)], standard('#c22f24', 0.3, 0.6), lock);
      add([new THREE.TorusGeometry(0.022, 0.007, 8, 20, Math.PI).translate(0, 0.026, 0)], steel, lock);
      set.add(lock);
      padlock = lock;
    }
  }

  /** La striscia accesa e il faro di un carrello che andrà dal punto `from` al punto `to`. */
  function aim(n: number, state: State): void {
    const cart = carts[n]!;
    const guard = state.guards[n]!;
    const next = ahead(net, guard, n);
    const waits = next === guard.at;
    point(net, guard.at, spot, 0.026 + n * 0.004);
    cart.wait.position.copy(spot);
    cart.wait.userData.on = waits;
    cart.next.userData.on = !waits;
    if (waits) return;
    point(net, next, other, spot.y);
    const dx = other.x - spot.x;
    const dz = other.z - spot.z;
    const length = Math.hypot(dx, dz);
    cart.group.rotation.y = Math.atan2(-dz, dx);
    cart.next.position.copy(spot);
    cart.next.rotation.y = cart.group.rotation.y;
    cart.shaft.scale.x = length * 0.4;
    cart.shaft.position.x = length * 0.55;
    cart.tip.position.x = length * 0.77;
  }

  /** Mette tutto com'è nello stato; `snap`: senza camminare. */
  function show(state: State, snap: boolean): void {
    travel = snap ? 1 : 0;
    ballFrom.copy(ball.position);
    point(net, state.at, ballTo, 0.076);
    carts.forEach((cart, n) => {
      const guard = state.guards[n];
      cart.body.visible = !!guard;
      cart.spot.intensity = guard ? 0.4 : 0;
      if (!guard) {
        cart.next.visible = cart.wait.visible = false;
        return;
      }
      cart.from.copy(cart.group.position);
      point(net, guard.at, cart.to, 0.012);
      // Due carrelli nella stessa casetta si affiancano.
      if (state.guards.some((g, i) => i !== n && g.at === guard.at)) cart.to.z += n ? 0.05 : -0.05;
      aim(n, state);
      if (snap) cart.group.position.copy(cart.to);
    });
    if (snap) ball.position.copy(ballTo);
    keyPiece.visible = net.key >= 0 && !state.key;
    if (keyPiece.visible) point(net, net.key, keyPiece.position, 0.05);
    if (padlock) padlock.visible = !state.key;
    doors.forEach((door, i) => {
      const locked = net.weak[i] === net.locked && !state.key;
      door.rotation.y = locked ? 0 : -1.25;
      const took = state.taken & (1 << i);
      lamps[i]![0].material = took ? done : amber;
      lamps[i]![1].material = took ? donePool : amberPool;
    });
    // La campanella sta dove il guardiano sta andando: a metà della sua deviazione.
    const detour = state.guards.find((g) => g.detour.length > 1)?.detour;
    bell.visible = !!detour;
    if (detour) {
      point(net, detour[(detour.length - 1) >> 1]!, bell.position, 0.28);
      bell.position.x += HX;
      bell.position.z += HZ;
    }
    flashing = -1;
    trails();
  }

  function trails(): void {
    const still = travel >= 1;
    for (const cart of carts) {
      if (!cart.body.visible) continue;
      cart.next.visible = still && cart.next.userData.on;
      cart.wait.visible = still && cart.wait.userData.on;
      cart.beam.scale.setScalar(1);
    }
  }

  // L'inquadratura: la camera guarda il tavolo dall'alto e si allontana quanto serve perché stia nel riquadro.
  const target = new THREE.Vector3(0, 0, 0);
  const direction = new THREE.Vector3(0, Math.sin(1.02), Math.cos(1.02));
  const projected = new THREE.Vector3();
  let distance = 3.6;

  function aimCamera(): void {
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  function frame(host: HTMLElement, side: number, edge: number): void {
    const all = context.canvas.getBoundingClientRect();
    const view = host.getBoundingClientRect();
    if (!all.width || !view.width || !view.height) return;
    // La scena si compone nel riquadro del gioco, e attorno si continua a vedere la stanza.
    camera.aspect = view.width / view.height;
    camera.setViewOffset(
      view.width,
      view.height,
      all.left - view.left,
      all.top - view.top,
      all.width,
      all.height,
    );
    for (let turn = 0; turn < 5; turn++) {
      aimCamera();
      // Il punto guardato cade al centro del riquadro.
      const cx = view.left + view.width / 2;
      const cy = view.top + view.height / 2;
      const wide = Math.max(40, view.width / 2 - side);
      const high = Math.max(40, view.height / 2 - edge);
      let worst = 0;
      for (const corner of CORNERS) {
        projected.copy(corner).project(camera);
        worst = Math.max(
          worst,
          Math.abs(all.left + ((projected.x + 1) / 2) * all.width - cx) / wide,
          Math.abs(all.top + ((1 - projected.y) / 2) * all.height - cy) / high,
        );
      }
      distance *= worst;
    }
    aimCamera();
  }

  return {
    scene,
    camera,
    load,
    show,
    frame,
    /** Il centro di una casetta, scritto in `into`. */
    nodeAt: (node: number, into: THREE.Vector3) => point(net, node, into),
    suggest(node: number): void {
      hint.visible = node >= 0;
      if (hint.visible) point(net, node, hint.position, 0.034);
    },
    /** Le casette in cui si può far suonare l'esca. */
    offer(nodes: readonly number[]): void {
      lures.forEach((mark, i) => {
        mark.visible = i < nodes.length;
        if (mark.visible) point(net, nodes[i]!, mark.position, 0.038);
      });
    },
    /** Il guardiano che ha visto accende il faro. */
    flash(n: number): void {
      flashing = n;
    },
    /** Gli sportelli che si richiudono uno a uno: `amount` da 0 al numero degli sportelli. */
    close(amount: number): void {
      doors.forEach((door, i) => (door.rotation.y = -1.25 * (1 - Math.max(0, Math.min(1, amount - i)))));
    },
    update(delta: number, still: boolean): void {
      clock += delta;
      if (travel < 1) {
        travel = still ? 1 : Math.min(1, travel + delta / STEP);
        const t = travel * travel * (3 - 2 * travel);
        ball.position.lerpVectors(ballFrom, ballTo, t);
        for (const cart of carts) cart.group.position.lerpVectors(cart.from, cart.to, t);
        if (travel >= 1) trails();
      }
      if (flashing >= 0) {
        const cart = carts[flashing]!;
        cart.spot.intensity = 1.2;
        cart.beam.scale.setScalar(1.7);
      }
      if (still) return;
      flow.offset.x = -(clock * 0.7) % 1;
      keyPiece.rotation.y = clock * 1.4;
      if (hint.visible) hint.scale.setScalar(1 + Math.sin(clock * 4) * 0.07);
    },
    dispose(): void {
      removeRoom();
      stage.dispose();
    },
  };
}
