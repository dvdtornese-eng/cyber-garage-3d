// La scena di «Server»: la macchina al centro, attorno chi chiede, i fili e le palline che vanno e tornano.

import * as THREE from 'three';
import { createKit, softDisc, type Detail } from '../../explorer/kit';
import type { ServerDeskState, ServerService } from '../../simulation/server-desk';
import { createWall } from '../workshop';
import { isRunning, isServed, type Answer, type ServerPick } from './commands';
import { AMBER, buildClient, buildServer, LIME, ORANGE, SERVER, type ClientKind } from './devices';

export interface ServerWords {
  server: string;
  pages: string;
  time: string;
  page: string;
  clock: string;
  device(client: string): string;
}

export interface ServerScene {
  group: THREE.Group;
  set(state: ServerDeskState, highlight: string): void;
  /** Fa partire la pallina di una richiesta. */
  send(requestId: string, answer: Answer): void;
  update(delta: number): void;
  pick(ray: THREE.Raycaster): ServerPick | null;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

const SERVER_AT = new THREE.Vector3(-0.15, 0, -0.75);
/** Per ogni apparecchio: dove sta, com'è girato e per dove passa il suo filo. */
const PLACES: Record<ClientKind, { at: [number, number]; turn: number; wire: [number, number][] }> = {
  computer: {
    at: [-2.25, 0.35],
    turn: 0.32,
    wire: [
      [-2.0, 0.95],
      [-1.35, 0.75],
      [-1.65, -0.35],
    ],
  },
  phone: {
    at: [1.05, 1.3],
    turn: -0.14,
    wire: [
      [1.55, 1.05],
      [1.45, 0.2],
      [1.25, -0.45],
    ],
  },
  watch: {
    at: [2.4, 0.2],
    turn: -0.3,
    wire: [
      [2.3, -0.55],
      [1.55, -0.85],
    ],
  },
};

const KINDS: Record<string, ClientKind> = { Computer: 'computer', Telefono: 'phone', Orologio: 'watch' };

/** Secondi di andata (e di ritorno). */
const TRIP = 0.9;

interface Flight {
  ball: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  glow: THREE.Sprite;
  /** La scia: tre punti più piccoli che seguono la pallina sul filo. */
  trail: THREE.Mesh[];
  sheet: THREE.Group;
  path: THREE.CatmullRomCurve3;
  /** Secondi dalla partenza; negativo: ferma. */
  time: number;
  answer: Answer;
}

export function createServerScene(
  detail: Detail,
  state: ServerDeskState,
  words: ServerWords,
  still: boolean,
): ServerScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3.3);
  const mat = createKit(1, detail);
  mat.box([7.4, 0.1, 4.6], 0x5e5242, [0, -0.06, 0.2], 'rubber', 0.04);
  group.add(wall, mat.build('tappetino'));

  const server = buildServer(detail, { title: words.server, pages: words.pages, time: words.time });
  server.group.position.copy(SERVER_AT);
  server.power.userData.pick = { kind: 'power' } satisfies ServerPick;
  const targets: THREE.Object3D[] = [server.group];
  const anchors = new Map<string, { at: THREE.Vector3; radius: number; flat: boolean }>();
  const front = SERVER_AT.z + SERVER.depth / 2;
  const onFront = (node: THREE.Object3D, radius: number) => ({
    at: new THREE.Vector3(SERVER_AT.x + node.position.x, node.position.y, front + 0.1),
    radius,
    flat: false,
  });
  anchors.set('power', onFront(server.power, 0.27));
  for (const service of ['pages', 'time'] as ServerService[]) {
    server.switches[service].userData.pick = { kind: 'service', service } satisfies ServerPick;
    anchors.set(`service-${service}`, onFront(server.switches[service], 0.22));
  }
  group.add(server.group);

  const wires = createKit(1, detail);
  const clients = state.requests.map((request) => {
    const kind = KINDS[request.client] ?? 'computer';
    const place = PLACES[kind];
    const client = buildClient(kind, detail, words.device(kind), { page: words.page, time: words.clock });
    client.group.position.set(place.at[0], 0, place.at[1]);
    client.group.rotation.y = place.turn;
    client.group.userData.pick = { kind: 'client', request: request.id } satisfies ServerPick;
    targets.push(client.group);
    group.add(client.group);
    anchors.set(`ask-${request.id}`, {
      at: new THREE.Vector3(place.at[0], 0.03, place.at[1]),
      radius: kind === 'computer' ? 0.88 : 0.54,
      flat: true,
    });
    const side = kind === 'computer' ? -1 : 1;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(place.at[0], 0.04, place.at[1]),
      ...place.wire.map(([x, z]) => new THREE.Vector3(x, 0.04, z)),
      new THREE.Vector3(SERVER_AT.x + side * (SERVER.width / 2 + 0.25), 0.1, SERVER_AT.z + 0.14),
      new THREE.Vector3(SERVER_AT.x + side * (SERVER.width / 2 + 0.02), 0.26, SERVER_AT.z + 0.12),
    ]);
    wires.add(
      new THREE.TubeGeometry(path, detail === 'high' ? 90 : 48, 0.03, 8),
      0x26221d,
      [0, 0, 0],
      'rubber',
    );

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 20, 14),
      new THREE.MeshBasicMaterial({ color: ORANGE, toneMapped: false, transparent: true }),
    );
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softDisc(0xffffff, 1),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    glow.scale.setScalar(0.95);
    // La scia: punti sempre più piccoli e più trasparenti dietro la pallina.
    const trail = Array.from({ length: 3 }, (_, i) => {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.07 - i * 0.015, 12, 8),
        new THREE.MeshBasicMaterial({
          color: ORANGE,
          toneMapped: false,
          transparent: true,
          opacity: 0.55 - i * 0.16,
        }),
      );
      dot.raycast = () => {};
      dot.visible = false;
      group.add(dot);
      return dot;
    });
    // La risposta porta un foglio.
    const paper = createKit(1, detail);
    paper.box([0.22, 0.27, 0.012], 0xf3e7c9, [0, 0, 0], 'matte', 0);
    for (let i = 0; i < 4; i++)
      paper.box([0.15, 0.018, 0.004], 0x6b5f4c, [0, 0.08 - i * 0.05, 0.009], 'matte', 0);
    const sheet = paper.build('foglio');
    sheet.position.y = 0.25;
    sheet.rotation.x = -0.6;
    ball.add(glow, sheet);
    ball.visible = false;
    ball.raycast = glow.raycast = () => {};
    sheet.traverse((node) => (node.raycast = () => {}));
    group.add(ball);
    const flight: Flight = { ball, glow, trail, sheet, path, time: -1, answer: 'answer' };
    return { request, client, flight };
  });
  group.add(wires.build('fili'));

  const hint = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.035, 8, 56),
    new THREE.MeshBasicMaterial({ color: ORANGE, toneMapped: false }),
  );
  hint.raycast = () => {};
  hint.visible = false;
  group.add(hint);

  let now = state;
  /** Secondi che restano alla «scossa di testa». */
  let shake = 0;

  /** Schermi e lucine: la risposta si vede quando la pallina è tornata. */
  function light(): void {
    server.lamp.set(shake > 0 ? AMBER : now.power ? LIME : null);
    for (const { request, client, flight } of clients) {
      const flying = flight.time >= 0;
      const served = !flying && isServed(now, request.id);
      client.screen.show(served ? (request.service === 'time' ? 'time' : 'page') : flying ? 'wait' : 'off');
      client.lamp.set(served ? LIME : null);
    }
  }

  function land(flight: Flight): void {
    flight.time = -1;
    flight.ball.visible = false;
    for (const dot of flight.trail) dot.visible = false;
    light();
  }

  /** Porta la pallina al punto giusto del filo; `u` va da 0 (apparecchio) a 1 (server). */
  function move(flight: Flight, u: number): void {
    flight.path.getPointAt(u, flight.ball.position);
    flight.ball.position.y += 0.1;
    flight.trail.forEach((dot, i) => {
      flight.path.getPointAt(Math.max(0, Math.min(1, u - (i + 1) * 0.035)), dot.position);
      dot.position.y += 0.1;
      dot.visible = flight.ball.visible;
    });
  }

  function paint(flight: Flight, color: number, opacity: number): void {
    flight.ball.material.color.setHex(color);
    flight.ball.material.opacity = opacity;
    flight.glow.material.color.setHex(color);
    flight.glow.material.opacity = opacity;
  }

  function step(flight: Flight, delta: number): void {
    const before = flight.time;
    flight.time += delta;
    const t = flight.time / TRIP;
    if (flight.answer === 'silent') {
      // Si ferma prima di arrivare e svanisce.
      if (t >= 2) return land(flight);
      if (!still) move(flight, Math.min(t, 0.72));
      paint(flight, ORANGE, Math.min(1, 2 - t));
      return;
    }
    if (flight.answer === 'refused' && before < TRIP && flight.time >= TRIP) {
      shake = 0.9;
      light();
    }
    if (t >= 2) return land(flight);
    const back = t > 1;
    if (!still) move(flight, back ? 2 - t : t);
    paint(flight, !back ? ORANGE : flight.answer === 'answer' ? LIME : AMBER, 1);
    flight.sheet.visible = back && flight.answer === 'answer';
  }

  return {
    group,
    set(next, highlight) {
      now = next;
      for (const service of ['pages', 'time'] as ServerService[]) {
        server.levers[service].rotation.x = next.services[service] ? -0.55 : 0.55;
        server.leds[service].set(isRunning(next, service) ? LIME : null);
      }
      server.power.position.z = front - SERVER_AT.z + (next.power ? -0.005 : 0.02);
      const anchor = anchors.get(highlight);
      hint.visible = anchor !== undefined;
      if (anchor) {
        hint.position.copy(anchor.at);
        hint.scale.set(anchor.radius, anchor.radius, Math.min(anchor.radius, 0.5));
        hint.rotation.x = anchor.flat ? -Math.PI / 2 : 0;
      }
      light();
    },
    send(requestId, answer) {
      const found = clients.find(({ request }) => request.id === requestId);
      if (!found) return;
      const { flight } = found;
      flight.time = 0;
      flight.answer = answer;
      flight.ball.visible = true;
      flight.sheet.visible = false;
      // Con il movimento ridotto la pallina non corre: compare a metà filo e poi sparisce.
      move(flight, still ? 0.55 : 0);
      paint(flight, ORANGE, 1);
      light();
    },
    update(delta) {
      for (const { flight } of clients) if (flight.time >= 0) step(flight, delta);
      if (shake > 0) {
        shake = Math.max(0, shake - delta);
        server.group.rotation.y = still ? 0 : Math.sin(shake * 22) * 0.06 * shake;
        if (shake === 0) light();
      }
      if (now.power && !still) for (const fan of server.fans) fan.rotation.y += delta * 9;
    },
    pick(ray) {
      const hit = ray.intersectObjects(targets, true)[0];
      let node: THREE.Object3D | null = hit?.object ?? null;
      while (node && !node.userData.pick) node = node.parent;
      return (node?.userData.pick as ServerPick | undefined) ?? null;
    },
    focus: () => ({
      center: new THREE.Vector3(0.05, 0.4, 0.2),
      radius: 2.4,
      direction: new THREE.Vector3(0, 0.82, 1),
    }),
  };
}
