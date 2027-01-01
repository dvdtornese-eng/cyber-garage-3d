// Area pausa: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/pausa.py).
// Qui si aggiungono le scritte, che vengono dai testi.

import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../../../assets/rooms/break-light.webp?url';
import light from '../../../../assets/rooms/break-light.json';
import {
  BAG,
  BALL,
  BASKET,
  COIN,
  FOOSBALL,
  GAMES_CABINET,
  MACHINES,
  PAPER,
} from '../../../../content/rooms/garage-break';
import { bakedRoom } from '../../baked-room';
import { Batch, canvasTexture, type RoomFactory, type Triple } from '../../kit';
import { neonTubes } from './neon';
import { sign } from './sign';
import { createRemovable } from './removable';

const PI = Math.PI;
const CYAN = '#4fd8f0';
const LIME = '#c6f56a';
/** Più cupi delle scritte: il materiale acceso li schiarisce e il colore del tubo si perderebbe. */
const NEON = { cyan: '#2cc8f5', lime: '#9be81c' };
/** Finestre come in pausa.py: dove stanno e dove guardano. */
const PANE = { height: 2.03, width: 2.2 };
const WINDOWS = [
  { ...PANE, at: [-2.5, 2.035, 6.42], turn: PI },
  { ...PANE, at: [2.5, 2.035, 6.42], turn: PI },
  { ...PANE, width: 1.9, at: [5.42, 2.035, 3.9], turn: -PI / 2 },
] as const;

/** L'ombra morbida sotto un mobile che non fa parte della luce cotta della stanza. */
function contactShadow(width: number, depth: number): Mesh {
  const texture = canvasTexture(64, 64, (c) => {
    c.shadowColor = 'rgba(0, 0, 0, 0.75)';
    c.shadowBlur = 12;
    c.shadowOffsetX = 64;
    c.fillRect(-52, 12, 40, 40);
  });
  const mesh = new Mesh(
    new PlaneGeometry(width * 1.5, depth * 1.5).rotateX(-PI / 2),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  mesh.position.y = 0.012;
  return mesh;
}

/** Una cornice arancione accesa sul pavimento: nel mondo l'arancione dice «si usa». */
function footlight(width: number, depth: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const strips = [-1, 1].flatMap((side) => [
    new BoxGeometry(width, 0.006, 0.035).translate(0, 0, (side * depth) / 2),
    new BoxGeometry(0.035, 0.006, depth).translate((side * width) / 2, 0, 0),
  ]);
  const geometry = mergeGeometries(strips);
  for (const strip of strips) strip.dispose();
  return new Mesh(
    geometry,
    new MeshBasicMaterial({ color: '#ff9a3c', transparent: true, toneMapped: false }),
  );
}

/** Il cestino di rete metallica con due fogli dentro, come quello del gioco. */
function basket(): Group {
  const radius = 0.17;
  const up = new Vector3(0, 1, 0);
  const at = (angle: number, y: number) => new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  const ring = (thick: number, y: number) =>
    new TorusGeometry(radius, thick, 4, 20).rotateX(PI / 2).translate(0, y, 0);
  const parts: BufferGeometry[] = Array.from({ length: 12 }, (_, i) => (i / 12) * PI * 2).flatMap((angle) =>
    [-0.7, 0.7].map((twist) => {
      const from = at(angle, 0.015);
      const way = at(angle + twist, 0.35).sub(from);
      const wire = new CylinderGeometry(0.004, 0.004, way.length(), 3, 1, true);
      wire.applyQuaternion(new Quaternion().setFromUnitVectors(up, way.clone().normalize()));
      const middle = from.addScaledVector(way, 0.5);
      return wire.translate(middle.x, middle.y, middle.z);
    }),
  );
  parts.push(ring(0.009, 0.015), new CircleGeometry(radius, 20).rotateX(-PI / 2).translate(0, 0.012, 0));
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();

  const metal = (color: string, emissive: string) =>
    new MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.6, emissive });
  const sheet = new IcosahedronGeometry(0.045, 0);
  const paper = new MeshStandardMaterial({ color: '#f2efe6', roughness: 0.9, flatShading: true });
  const group = new Group();
  group.add(
    new Mesh(geometry, metal('#5a6272', '#1c2028')),
    new Mesh(ring(0.012, 0.35), metal('#aab2bf', '#2a2e36')),
  );
  for (const [x, z] of [
    [0.05, 0.03],
    [-0.06, -0.02],
  ] as const) {
    const crumpled = new Mesh(sheet, paper);
    crumpled.position.set(x, 0.055, z);
    group.add(crumpled);
  }
  group.position.set(BASKET[0], 0, BASKET[1]);
  return group;
}

/** Una scritta accesa su un pannello trasparente: le testate dei distributori. */
function label(text: string, color: string, at: Triple): Mesh {
  const texture = canvasTexture(512, 108, (c) => {
    const { width, height } = c.canvas;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 20;
    c.font = '700 66px system-ui, sans-serif';
    c.fillText(text, width / 2, height / 2, width * 0.92);
  });
  const mesh = new Mesh(
    new PlaneGeometry(1.05, 0.22),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.set(...at);
  return mesh;
}

const createBreak: RoomFactory = async (tools) => {
  const { game, materials } = tools;
  const { objects, rim, trim, glass } = await bakedRoom(tools, {
    model: 'room-break',
    light: lightUrl,
    scale: light.scala,
    view: { brightness: 0.95, panes: WINDOWS },
    eye: [0, 1.5, 0.4],
    gloss: 0.14,
    contrast: 1.15,
    tint: '#fff4e4',
  });

  // Il mobile dei giochi è un modello a parte: la stanza cotta non cambia.
  const cabinet = (await tools.models.load('prop-games-cabinet')).root;
  cabinet.position.set(GAMES_CABINET.x, 0, GAMES_CABINET.z);
  cabinet.rotation.y = -PI / 2;
  const keys = ['tasti', 'tasto-grande', 'manopola'].map((name) => cabinet.getObjectByName(name));

  const shadow = contactShadow(GAMES_CABINET.w, GAMES_CABINET.d);
  shadow.position.x = GAMES_CABINET.x;
  shadow.position.z = GAMES_CABINET.z;

  // Le due insegne al neon sulla parete est: i supporti e il loro alone sono già nella stanza.
  const neon = new Batch();
  const tube = (key: string, height: number, radius: number, tint: string, at: Triple) => {
    for (const piece of neonTubes(game.text(key), height, radius)) neon.add(piece, tint, at, [0, -PI / 2, 0]);
  };
  tube('room.garage.break.sign', 0.34, 0.026, NEON.cyan, [4.99, 3.33, 1.1]);
  tube('room.garage.break.menu', 0.2, 0.016, NEON.lime, [4.99, 2.5, -2.2]);

  const [drinks, snacks] = MACHINES;
  const labels = [drinks, snacks].map((machine, i) =>
    label(game.text(i ? 'room.garage.break.snacks' : 'room.garage.break.drinks'), i ? LIME : CYAN, [
      machine.x,
      1.86,
      machine.z + machine.d / 2 + 0.012,
    ]),
  );

  // Il cartello dell'esercizio di vibe coding: sul lato dell'hangar, accanto al varco.
  const notice = sign(game);
  notice.position.set(-5.42, 1.85, 4.65);
  notice.rotation.y = -PI / 2;

  // La pallina del calcio balilla, rotolata sotto il tavolino: sparisce quando la si raccoglie.
  const ball = new Mesh(
    new SphereGeometry(0.024, 12, 8),
    new MeshStandardMaterial({ color: '#f2efe6', roughness: 0.35, emissive: '#3a372e' }),
  );
  // Sopra il tappeto, che è spesso.
  ball.position.set(BALL[0], 0.05, BALL[1]);
  const lost = () => !game.save.state.discoveries['la-pallina-sparita'];
  ball.visible = lost();

  // Trovata la pallina, il tavolo si fa notare finché non ci si gioca la prima volta.
  const halo = footlight(FOOSBALL.w + 0.3, FOOSBALL.d + 0.3);
  halo.position.set(FOOSBALL.x, 0.034, FOOSBALL.z);
  const waiting = () => !lost() && !('table-football' in game.save.state.minigames);
  halo.visible = waiting();

  // La palla di carta che ha mancato il cestino: sparisce quando la si raccoglie.
  const paper = new Mesh(
    new IcosahedronGeometry(0.045, 1),
    new MeshStandardMaterial({ color: '#f2efe6', roughness: 0.9, flatShading: true, emissive: '#3a372e' }),
  );
  paper.position.set(PAPER[0], 0.04, PAPER[1]);
  paper.rotation.set(0.4, 0.9, 0.2);
  const dropped = () => !game.save.state.discoveries['la-palla-di-carta'];
  paper.visible = dropped();

  // La moneta incastrata dietro il vetro: luccica finché non la si è vinta.
  const coin = new Mesh(
    new CylinderGeometry(0.055, 0.055, 0.012, 24).rotateX(PI / 2),
    new MeshStandardMaterial({ color: '#ffc247', roughness: 0.3, metalness: 0.5, emissive: '#8a5a00' }),
  );
  coin.position.set(COIN[0], COIN[1], COIN[2] + 0.004);
  coin.rotation.set(0.35, -0.3, 0);
  const stuck = () => !(game.save.state.minigames['la-moneta']?.reached ?? 0);
  coin.visible = stuck();

  const bin = basket();
  const binShadow = contactShadow(0.36, 0.36);
  binShadow.position.x = BASKET[0];
  binShadow.position.z = BASKET[1];

  // Lo zaino a terra è nella stanza di Blender: quando torna a casa si toglie dai suoi triangoli.
  const bag = createRemovable(objects, BAG);
  const taken = () => game.save.state.activities['forgotten-bag']?.completed === true;
  bag.set(taken());

  return {
    objects: [
      ...objects,
      neon.mesh(materials.glow),
      ...labels,
      notice,
      cabinet,
      shadow,
      ball,
      halo,
      paper,
      coin,
      bin,
      binShadow,
    ],
    animate: () => {
      bag.set(taken());
      coin.visible = stuck();
      paper.visible = dropped();
      ball.visible = lost();
      halo.visible = waiting();
      if (halo.visible && !game.reducedMotion)
        halo.material.opacity = 0.65 + 0.35 * Math.sin(performance.now() / 320);
    },
    rim,
    trim(view) {
      trim(view);
      bin.visible = binShadow.visible = view !== 'far';
      // Da lontano i tasti stanno in un punto.
      for (const key of keys)
        if (key) key.visible = view !== 'far' && view !== 'distant' && view !== 'remote';
    },
    glass,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#ffd9ac', intensity: 5, distance: 7, at: [0.2, 2.6, 0.7] },
      { color: '#ffd9ac', intensity: 5, distance: 7, at: [2.6, 2.6, 3.95] },
      { color: '#dff4ff', intensity: 3, distance: 7, at: [-0.3, 2.2, -4] },
    ],
  };
};

export default createBreak;
