// Il plastico della rete del Garage: casette di metallo e vetro, canaline accese, una biglia d'ottone e i
// trenini col faretto. Dietro, la stanza Reti; sul piano, il permesso scritto di Ada.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../assets/rooms/network-light.webp?url';
import light from '../../assets/rooms/network-light.json';
import { addRoom } from '../shell/room';
import { createStage, painted } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { ahead, type Net, type State } from './logic';

const PITCH = 0.38;
/** Quanto sono grandi casette e pezzi rispetto alle misure scritte sotto. */
const SIZE = 1.2;
/** La casetta sta in alto a sinistra della sua piazzola: le canaline restano libere. */
const HOUSE = { x: -0.125, z: -0.12 };
/** La griglia sta a destra: a sinistra c'è il foglio. */
const SHIFT = 0.28;
const COLORS = ['#ff5a36', '#35a7ff'] as const;
/** Quanto dura un passo, in secondi. */
const STEP = 0.28;
/** Il punto del pavimento della stanza sopra cui sta il plastico. */
const SPOT = { x: -2.2, z: -0.1 };
/** Gli angoli che devono stare nell'inquadratura. */
const CORNERS = [-1.16, 1.16].flatMap((x) =>
  [
    [0, 0.59],
    [0, -0.59],
    [0.18, -0.57],
  ].map(([y, z]) => new THREE.Vector3(x, y, z)),
);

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

  const glow = (color: string) => keep(new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const join = (parts: THREE.BufferGeometry[]) => {
    const one = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return one;
  };
  const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const rod = (r: number, h: number, x = 0, y = 0, z = 0) =>
    new THREE.CylinderGeometry(r, r, h, 18).translate(x, y, z);

  // Il tavolo del plastico.
  mesh(new RoundedBoxGeometry(2.32, 0.07, 1.18, 2, 0.015), standard('#5b4535', 0.6), [0, -0.041, 0]);
  mesh(
    join([-1.08, 1.08].flatMap((x) => [-0.5, 0.5].map((z) => rod(0.035, 0.9, x, -0.52, z)))),
    standard('#2a2d30', 0.4, 0.7),
    [0, 0, 0],
  );

  // Il permesso, per iscritto.
  const sheet = keep(
    painted(360, 480, (c) => {
      c.fillStyle = '#f3ecda';
      c.fillRect(0, 0, 360, 480);
      c.fillStyle = '#2b241c';
      c.textAlign = 'center';
      paper.forEach((line, i) => {
        c.font = i === 0 ? '700 58px system-ui, sans-serif' : '600 34px system-ui, sans-serif';
        c.fillText(line, 180, i === 0 ? 90 : 120 + i * 52, 330);
      });
      c.strokeStyle = '#b3372a';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(270, 410, 40, 0, Math.PI * 2);
      c.stroke();
    }),
  );
  mesh(
    new THREE.PlaneGeometry(0.4, 0.533).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.85 }),
    [-0.93, 0.002, 0.02],
  ).rotation.y = 0.06;

  // Materiali delle casette, uno per tutte.
  const metal = standard('#8e979e', 0.35, 0.75);
  const dark = standard('#22272b', 0.5, 0.6);
  const brass = standard('#d0a24c', 0.25, 0.95);
  const wood = standard('#a8784a', 0.55);
  const glass = keep(
    new THREE.MeshStandardMaterial({
      color: '#79b7d2',
      roughness: 0.08,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const amber = glow('#ffb327');
  const done = glow('#8fdc14');
  const wire = glow('#2f7f93');

  const point = (net: Net, node: number, into: THREE.Vector3, y = 0.05) => {
    const [col, row] = net.cells[node]!;
    return into.set((col - 2) * PITCH + SHIFT, y, (row - 1) * PITCH + 0.065);
  };

  // La biglia d'ottone.
  const ball = mesh(new THREE.SphereGeometry(0.062, 24, 16), brass, [0, 0.075, 0]);

  // I trenini: caldaia, cabina, comignolo, ruote, fanale e fascio del faretto. Guardano verso +X.
  const engine = keep(
    join([
      new THREE.CylinderGeometry(0.032, 0.032, 0.09, 18).rotateZ(Math.PI / 2).translate(0.018, 0.052, 0),
      box(0.055, 0.085, 0.068, -0.048, 0.062, 0),
      box(0.07, 0.012, 0.082, -0.048, 0.11, 0),
      rod(0.012, 0.04, 0.04, 0.095, 0),
    ]),
  );
  const wheels = keep(
    join(
      [-0.045, 0.04].flatMap((x) =>
        [-0.032, 0.032].map((z) =>
          new THREE.CylinderGeometry(0.022, 0.022, 0.012, 16).rotateX(Math.PI / 2).translate(x, 0.022, z),
        ),
      ),
    ),
  );
  const cone = keep(
    new THREE.ConeGeometry(0.075, 0.2, 20, 1, true).rotateZ(Math.PI / 2).translate(0.17, 0.05, 0),
  );
  const trains = COLORS.map((color) => {
    const group = new THREE.Group();
    group.scale.setScalar(SIZE);
    mesh(engine, standard(color, 0.35, 0.4), [0, 0, 0], group);
    mesh(wheels, dark, [0, 0, 0], group);
    mesh(new THREE.SphereGeometry(0.014, 12, 8), glow('#fff3c4'), [0.068, 0.055, 0], group);
    const beam = new THREE.Mesh(
      cone,
      keep(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
    );
    group.add(beam);
    // Il prossimo passo, già acceso: una striscia con la punta, e un anello se aspetta.
    const next = new THREE.Group();
    const paint = glow(color);
    mesh(new THREE.BoxGeometry(1, 0.008, 0.032), paint, [0, 0, 0], next).castShadow = false;
    const tip = mesh(
      new THREE.ConeGeometry(0.038, 0.07, 3).rotateZ(-Math.PI / 2),
      paint,
      [0, 0.004, 0],
      next,
    );
    const wait = mesh(new THREE.TorusGeometry(0.115, 0.01, 8, 36).rotateX(Math.PI / 2), paint, [0, 0, 0]);
    wait.castShadow = tip.castShadow = false;
    scene.add(group, next);
    return {
      group,
      beam,
      next,
      shaft: next.children[0]!,
      tip,
      wait,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
    };
  });

  const ring = (color: string, radius: number) => {
    const node = mesh(
      new THREE.TorusGeometry(radius, 0.007, 8, 40).rotateX(Math.PI / 2),
      glow(color),
      [0, 0.02, 0],
    );
    node.castShadow = false;
    node.visible = false;
    return node;
  };
  const cursor = ring('#f6efe0', 0.115);
  const hint = ring('#b8ff3a', 0.13);
  const lures = [0, 1, 2, 3].map(() => ring('#ffa31a', 0.098));

  // La chiave e la campanella dell'esca.
  const keyShape = keep(
    join([
      new THREE.TorusGeometry(0.026, 0.008, 8, 24).rotateX(Math.PI / 2).translate(-0.035, 0, 0),
      box(0.07, 0.012, 0.012, 0.022, 0, 0),
      box(0.01, 0.012, 0.025, 0.035, 0, 0.015),
      box(0.01, 0.012, 0.02, 0.052, 0, 0.012),
    ]),
  );
  const keyPiece = mesh(keyShape, brass, [0, 0.08, 0]);
  const bell = mesh(
    join([
      new THREE.CylinderGeometry(0.014, 0.036, 0.05, 18),
      new THREE.SphereGeometry(0.012, 10, 8).translate(0, 0.035, 0),
    ]),
    brass,
    [0, 0.18, 0],
  );

  const ballFrom = new THREE.Vector3();
  const ballTo = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const other = new THREE.Vector3();

  let net: Net;
  let set: THREE.Group | undefined;
  let doors: THREE.Object3D[] = [];
  let lamps: THREE.Mesh[] = [];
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
    const channels: THREE.BufferGeometry[] = [];
    const strips: THREE.BufferGeometry[] = [];
    const pads: THREE.BufferGeometry[] = [];
    const walls: THREE.BufferGeometry[] = [];
    const roofs: THREE.BufferGeometry[] = [];
    const shut: THREE.BufferGeometry[] = [];
    net.links.forEach((list, a) => {
      for (const b of list) {
        if (b < a) continue;
        point(net, a, spot, 0);
        point(net, b, other, 0);
        const along = Math.abs(spot.x - other.x) > 0.01;
        const x = (spot.x + other.x) / 2;
        const z = (spot.z + other.z) / 2;
        channels.push(box(along ? PITCH : 0.065, 0.012, along ? 0.065 : PITCH, x, 0.002, z));
        strips.push(box(along ? PITCH : 0.014, 0.004, along ? 0.014 : PITCH, x, 0.01, z));
      }
    });
    doors = [];
    lamps = [];
    net.cells.forEach((_, node) => {
      point(net, node, spot, 0);
      pads.push(rod(0.084, 0.018, spot.x, 0.005, spot.z));
      // L'ingresso ha l'arco a sinistra, le altre la casetta di sbieco.
      const x = spot.x + (node ? HOUSE.x : -0.03);
      const z = spot.z + HOUSE.z;
      /** Un pezzo di casetta, con le misure prese dal suo centro a terra. */
      const put = (part: THREE.BufferGeometry) => part.scale(SIZE, SIZE, SIZE).translate(x, 0, z);
      if (node === 0) {
        // L'ingresso: un arco con la sua luce verde.
        walls.push(
          put(box(0.022, 0.14, 0.022, -0.07, 0.07)),
          put(box(0.022, 0.14, 0.022, 0.07, 0.07)),
          put(box(0.17, 0.025, 0.03, 0, 0.15)),
        );
        mesh(put(box(0.1, 0.014, 0.034, 0, 0.15, 0.002)), done, [0, 0, 0], set!);
        return;
      }
      walls.push(
        put(box(0.15, 0.095, 0.07, 0, 0.048, -0.012)),
        put(box(0.022, 0.095, 0.022, -0.064, 0.048, 0.03)),
        put(box(0.022, 0.095, 0.022, 0.064, 0.048, 0.03)),
        put(box(0.15, 0.016, 0.022, 0, 0.103, 0.03)),
      );
      // Il tetto a due falde, di vetro, col colmo di metallo.
      roofs.push(
        put(
          new THREE.CylinderGeometry(0.056, 0.056, 0.158, 3)
            .rotateZ(Math.PI / 2)
            .rotateX(-Math.PI / 2)
            .scale(1, 0.75, 1)
            .translate(0, 0.132, -0.004),
        ),
      );
      walls.push(put(box(0.17, 0.012, 0.012, 0, 0.175, -0.004)));
      const at = net.weak.indexOf(node);
      if (at < 0) {
        shut.push(put(box(0.1, 0.085, 0.008, 0, 0.046, 0.033)));
        return;
      }
      // Dentro e sul colmo, la lucina; davanti, lo sportello sul suo cardine.
      lamps[at] = mesh(
        join([
          put(box(0.094, 0.08, 0.006, 0, 0.046, 0.027)),
          put(new THREE.SphereGeometry(0.028, 14, 10).translate(0, 0.198, -0.004)),
        ]),
        amber,
        [0, 0, 0],
        set!,
      );
      lamps[at]!.castShadow = false;
      const hinge = new THREE.Group();
      hinge.position.set(x - 0.052 * SIZE, 0.046 * SIZE, z + 0.04 * SIZE);
      mesh(new THREE.BoxGeometry(0.104 * SIZE, 0.085 * SIZE, 0.01), wood, [0.052 * SIZE, 0, 0], hinge);
      set!.add(hinge);
      doors[at] = hinge;
    });
    mesh(join(channels), dark, [0, 0, 0], set);
    mesh(join(strips), wire, [0, 0, 0], set).castShadow = false;
    mesh(join(pads), metal, [0, 0, 0], set);
    mesh(join(walls), metal, [0, 0, 0], set);
    mesh(join(roofs), glass, [0, 0, 0], set).castShadow = false;
    if (shut.length) mesh(join(shut), wood, [0, 0, 0], set);
    padlock = undefined;
    if (net.locked >= 0) {
      point(net, net.locked, spot, 0);
      const lock = mesh(
        join([
          box(0.06, 0.048, 0.022),
          new THREE.TorusGeometry(0.021, 0.006, 8, 20, Math.PI).translate(0, 0.024, 0),
        ]),
        standard('#d23b2a', 0.35, 0.6),
        [spot.x + HOUSE.x, 0.07, spot.z + HOUSE.z + 0.075],
        set,
      );
      padlock = lock;
    }
  }

  /** La striscia accesa e il faretto di un trenino che andrà dal punto `from` al punto `to`. */
  function aim(n: number, state: State): void {
    const train = trains[n]!;
    const guard = state.guards[n]!;
    const next = ahead(net, guard, n);
    const waits = next === guard.at;
    point(net, guard.at, spot, 0.022 + n * 0.004);
    train.wait.position.copy(spot);
    train.wait.userData.on = waits;
    train.next.userData.on = !waits;
    if (waits) return;
    point(net, next, other, spot.y);
    const dx = other.x - spot.x;
    const dz = other.z - spot.z;
    const length = Math.hypot(dx, dz);
    train.group.rotation.y = Math.atan2(-dz, dx);
    train.next.position.copy(spot);
    train.next.rotation.y = train.group.rotation.y;
    train.shaft.scale.x = length * 0.4;
    train.shaft.position.x = length * 0.55;
    train.tip.position.x = length * 0.78;
  }

  /** Mette tutto com'è nello stato; `snap`: senza camminare. */
  function show(state: State, snap: boolean): void {
    travel = snap ? 1 : 0;
    ballFrom.copy(ball.position);
    point(net, state.at, ballTo, 0.078);
    // L'ingresso e le casette hanno la biglia davanti, sulla piazzola.
    ballTo.z += 0.012;
    trains.forEach((train, n) => {
      const guard = state.guards[n];
      train.group.visible = !!guard;
      if (!guard) {
        train.next.visible = train.wait.visible = false;
        return;
      }
      train.from.copy(train.group.position);
      point(net, guard.at, train.to, 0.012);
      // Due trenini nella stessa casetta si affiancano.
      if (state.guards.some((g, i) => i !== n && g.at === guard.at)) train.to.z += n ? 0.04 : -0.04;
      aim(n, state);
      if (snap) train.group.position.copy(train.to);
    });
    if (snap) ball.position.copy(ballTo);
    keyPiece.visible = net.key >= 0 && !state.key;
    if (keyPiece.visible) {
      point(net, net.key, keyPiece.position, 0.05);
      keyPiece.position.z -= 0.02;
    }
    if (padlock) padlock.visible = !state.key;
    doors.forEach((door, i) => {
      const locked = net.weak[i] === net.locked && !state.key;
      door.rotation.y = locked ? 0 : -1.15;
      lamps[i]!.material = state.taken & (1 << i) ? done : amber;
    });
    const lured = state.guards.find((g) => g.detour.length);
    bell.visible = false;
    if (lured) {
      // La campanella sta dove il guardiano sta andando: la casetta centrale della sua deviazione.
      const target = lured.detour[Math.floor((lured.detour.length - 1) / 2)]!;
      if (lured.detour.length > 1) {
        point(net, target, bell.position, 0.27);
        bell.position.x += HOUSE.x;
        bell.position.z += HOUSE.z;
        bell.visible = true;
      }
    }
    flashing = -1;
    trails();
  }

  function trails(): void {
    const still = travel >= 1;
    for (const train of trains) {
      if (!train.group.visible) continue;
      train.next.visible = still && train.next.userData.on;
      train.wait.visible = still && train.wait.userData.on;
      train.beam.scale.setScalar(1);
    }
  }

  // L'inquadratura: la camera guarda il tavolo dall'alto e si allontana quanto serve perché stia nel riquadro.
  const target = new THREE.Vector3(0, 0, 0);
  const direction = new THREE.Vector3(0, Math.sin(1.05), Math.cos(1.05));
  const projected = new THREE.Vector3();
  let distance = 3.6;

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
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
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
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  return {
    scene,
    camera,
    load,
    show,
    frame,
    /** Il centro di una casetta, scritto in `into`. */
    nodeAt: (node: number, into: THREE.Vector3) => point(net, node, into),
    cursor(node: number): void {
      cursor.visible = node >= 0;
      if (cursor.visible) point(net, node, cursor.position, 0.024);
    },
    suggest(node: number): void {
      hint.visible = node >= 0;
      if (hint.visible) point(net, node, hint.position, 0.028);
    },
    /** Le casette in cui si può far suonare l'esca. */
    offer(nodes: readonly number[]): void {
      lures.forEach((mark, i) => {
        mark.visible = i < nodes.length;
        if (mark.visible) point(net, nodes[i]!, mark.position, 0.032);
      });
    },
    /** Il guardiano che ha visto accende il faretto. */
    flash(n: number): void {
      flashing = n;
    },
    /** Gli sportelli che si richiudono uno a uno: `amount` da 0 al numero degli sportelli. */
    close(amount: number): void {
      doors.forEach((door, i) => (door.rotation.y = -1.15 * (1 - Math.max(0, Math.min(1, amount - i)))));
    },
    update(delta: number, still: boolean): void {
      clock += delta;
      if (travel < 1) {
        travel = still ? 1 : Math.min(1, travel + delta / STEP);
        const t = travel * travel * (3 - 2 * travel);
        ball.position.lerpVectors(ballFrom, ballTo, t);
        for (const train of trains) train.group.position.lerpVectors(train.from, train.to, t);
        if (travel >= 1) trails();
      }
      if (flashing >= 0) trains[flashing]!.beam.scale.setScalar(still ? 2 : 1.8 + Math.sin(clock * 14) * 0.4);
      if (still) return;
      keyPiece.rotation.y = clock * 1.4;
      if (bell.visible) bell.rotation.z = Math.sin(clock * 9) * 0.3;
      if (hint.visible) hint.scale.setScalar(1 + Math.sin(clock * 4) * 0.07);
    },
    dispose(): void {
      removeRoom();
      stage.dispose();
    },
  };
}
