// La piccola sorgente: un modulo su circuito stampato con la presa USB, due piedini maschio,
// un interruttore a levetta e la spia. `lever` e `pins` si possono toccare.

import * as THREE from 'three';
import { createKit, type Kit } from '../../explorer/kit';
import { PIN_X, SWITCH, terminalPoint } from './layout';
import { decal, groundShadow, hitBox, roundedPath, type Print } from './surfaces';

const WIDTH = 1.7;
const LENGTH = 5;
const CENTER_Z = 0.55;
/** Faccia superiore del circuito stampato. */
const DECK = 0.3;
const THICK = 0.11;
const MASK = 0x1b4f9c;
const TIN = 0xd4d9df;
const GOLD = 0xe2b35a;
const BLACK = 0x171a20;

function pcb(kit: Kit): void {
  const shape = roundedPath(new THREE.Shape(), WIDTH - 0.02, LENGTH - 0.02, 0.16);
  const corners = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => [sx * (WIDTH / 2 - 0.17), sz * (LENGTH / 2 - 0.17)] as const),
  );
  for (const [x, y] of corners) {
    const hole = new THREE.Path();
    hole.absarc(x, y, 0.075, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const board = new THREE.ExtrudeGeometry(shape, {
    depth: THICK - 0.02,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
    curveSegments: 8,
  }).rotateX(-Math.PI / 2);
  board.translate(PIN_X, DECK - THICK + 0.01, CENTER_Z);
  kit.add(board, MASK, [0, 0, 0], 'gloss');

  // Distanziali di nylon, viti e anelli dorati.
  for (const [x, z] of corners) {
    const at = (y: number): [number, number, number] => [PIN_X + x, y, CENTER_Z + z];
    kit.cylinder(0.11, DECK - THICK, 0xd8d5c8, at((DECK - THICK) / 2), 'matte', 16);
    kit.lathe(
      [
        [0.078, 0],
        [0.135, 0],
        [0.135, 0.006],
        [0.078, 0.006],
      ],
      GOLD,
      at(DECK),
      'metal',
    );
    kit.cylinder(0.085, 0.05, TIN, at(DECK + 0.02), 'metal', 16);
    kit.box([0.1, 0.008, 0.022], 0x50555d, at(DECK + 0.046));
    kit.box([0.022, 0.008, 0.1], 0x50555d, at(DECK + 0.046));
  }
}

/** Presa USB, condensatori, regolatore e componenti piccoli. */
function components(kit: Kit): void {
  const [x, z] = [PIN_X, -1.77];
  kit.box([0.66, 0.22, 0.56], TIN, [x, DECK + 0.11, z], 'metal', 0.09);
  kit.box([0.5, 0.11, 0.012], 0x07080a, [x, DECK + 0.115, z - 0.28], 'matte', 0.004);
  kit.box([0.36, 0.035, 0.02], GOLD, [x, DECK + 0.11, z - 0.284], 'metal');
  for (const side of [-1, 1]) {
    kit.box([0.09, 0.06, 0.14], TIN, [x + side * 0.36, DECK + 0.02, z + 0.08], 'metal');
  }

  // Due condensatori elettrolitici: guaina, fondello di alluminio e striscia del negativo.
  for (const [cx, cz] of [
    [-0.4, -0.4],
    [-0.4, 0.14],
  ] as const) {
    const at = (y: number, dx = 0): [number, number, number] => [PIN_X + cx + dx, y, cz];
    kit.box([0.4, 0.05, 0.4], BLACK, at(DECK + 0.025));
    kit.cylinder(0.19, 0.36, 0x22262e, at(DECK + 0.23), 'gloss', 24);
    kit.cylinder(0.165, 0.022, TIN, at(DECK + 0.415), 'metal', 24);
    kit.box([0.012, 0.3, 0.13], 0xc9ced6, at(DECK + 0.23, -0.187));
  }
  // Regolatore di tensione con la linguetta e i piedini.
  kit.box([0.34, 0.11, 0.46], BLACK, [PIN_X + 0.12, DECK + 0.07, -0.18], 'matte', 0.02);
  kit.box([0.13, 0.025, 0.3], TIN, [PIN_X + 0.35, DECK + 0.013, -0.18], 'metal');
  for (const dz of [-0.15, 0, 0.15]) {
    kit.box([0.16, 0.025, 0.06], TIN, [PIN_X - 0.1, DECK + 0.03, -0.18 + dz], 'metal');
  }
  // Resistenze e condensatori a montaggio superficiale.
  for (const [sx, sz, body] of [
    [-0.45, 0.62, 0x17191e],
    [-0.2, 0.62, 0x8a6a45],
    [0.08, 0.42, 0x17191e],
    [0.4, 0.55, 0x17191e],
    [-0.55, 1.72, 0x8a6a45],
    [-0.45, -1.1, 0x8a6a45],
    [0.45, -1.35, 0x17191e],
  ] as const) {
    kit.box([0.12, 0.06, 0.09], body, [PIN_X + sx, DECK + 0.03, sz], 'matte', 0.006);
    for (const end of [-1, 1]) {
      kit.box([0.045, 0.064, 0.095], TIN, [PIN_X + sx + end * 0.075, DECK + 0.031, sz], 'metal', 0.006);
    }
  }
}

/** Base dell'interruttore: corpo, piastrina, dado esagonale e boccola filettata. */
function switchBase(kit: Kit): void {
  const at = (y: number): [number, number, number] => [SWITCH.x, y, SWITCH.z];
  kit.box([0.82, 0.2, 0.62], 0x22458c, at(DECK + 0.1), 'gloss', 0.03);
  kit.box([0.84, 0.03, 0.64], TIN, at(DECK + 0.215), 'metal', 0.008);
  for (const side of [-1, 1]) {
    for (const dz of [-0.2, 0, 0.2]) {
      kit.box([0.14, 0.04, 0.08], TIN, [SWITCH.x + side * 0.47, DECK + 0.02, SWITCH.z + dz], 'metal');
    }
  }
  kit.add(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 6), 0xc4cad2, at(DECK + 0.265), 'metal');
  const thread: [number, number][] = [[0, 0]];
  for (let i = 0; i < 4; i++) thread.push([0.165, i * 0.028], [0.145, i * 0.028 + 0.014]);
  thread.push([0.165, 0.112], [0.1, 0.13], [0, 0.13]);
  kit.lathe(thread, 0xd8dde3, at(DECK + 0.29), 'metal', 24);
}

function lettering({ paint, scale, px, pz }: Print): void {
  const z = (value: number) => pz(value - CENTER_Z);
  const x = (value: number) => px(value);
  // Piste che si intravedono sotto la vernice.
  paint.strokeStyle = 'rgba(150, 200, 255, 0.2)';
  paint.lineWidth = scale * 0.06;
  paint.lineCap = 'round';
  paint.lineJoin = 'round';
  for (const points of [
    [
      [0.12, -1.6],
      [0.12, -1.25],
      [0, -1.1],
      [0, -1],
    ],
    [
      [-0.15, -1.6],
      [-0.62, -1.2],
      [-0.62, 0.8],
      [-0.2, 1],
      [0, 1],
    ],
    [
      [0, 1],
      [0.55, 1.4],
      [0.55, 1.9],
      [0.25, 2.2],
    ],
    [
      [0.4, -0.2],
      [0.55, -0.45],
      [0.3, -0.85],
      [0, -1],
    ],
  ] as const) {
    paint.beginPath();
    points.forEach(([dx, dz], i) => (i ? paint.lineTo(x(dx), z(dz)) : paint.moveTo(x(dx), z(dz))));
    paint.stroke();
  }
  paint.fillStyle = paint.strokeStyle = '#eef3fa';
  paint.lineWidth = scale * 0.018;
  for (const pinZ of [-1, 1]) paint.strokeRect(x(-0.29), z(pinZ - 0.29), scale * 0.58, scale * 0.58);
  paint.font = `bold ${scale * 0.34}px system-ui, sans-serif`;
  paint.fillText('+', x(0.55), z(-1.02));
  paint.fillText('−', x(0.55), z(0.98));
  paint.font = `bold ${scale * 0.15}px system-ui, sans-serif`;
  paint.fillText('USCITA', x(0.45), z(-1.5));
  paint.fillText('MASSA', x(0), z(1.4));
  paint.fillText('SPIA', x(-0.02), z(1.68));
  paint.font = `bold ${scale * 0.2}px system-ui, sans-serif`;
  paint.fillText('0', x(-0.62), z(SWITCH.z));
  paint.fillText('I', x(0.62), z(SWITCH.z));
  paint.font = `${scale * 0.13}px system-ui, sans-serif`;
  paint.fillText('INTERRUTTORE', x(0), z(2.83));
}

export interface SourcePiece {
  group: THREE.Group;
  /** La levetta: si inclina con rotation.z. */
  lever: THREE.Mesh;
  pins: THREE.Group[];
  /** Accende o spegne la spia del modulo. */
  setPower(on: boolean): void;
}

export function createSource(): SourcePiece {
  const group = new THREE.Group();
  group.name = 'sorgente';
  const kit = createKit();
  pcb(kit);
  components(kit);
  switchBase(kit);
  // I piedini si disegnano con il resto; a parte resta solo la zona da toccare.
  const pins = (['pin-uscita', 'pin-massa'] as const).map((terminal) => {
    const [x, y, z] = terminalPoint(terminal);
    const tone = terminal === 'pin-uscita' ? 0xd63a45 : 0x14171d;
    kit.box([0.48, 0.06, 0.48], tone, [x, DECK + 0.03, z], 'gloss', 0.02);
    kit.box([0.32, 0.17, 0.32], BLACK, [x, DECK + 0.145, z], 'matte', 0.035);
    const length = y + 0.06 - DECK - 0.22;
    kit.box([0.095, length, 0.095], GOLD, [x, DECK + 0.22 + length / 2, z], 'metal', 0.012);
    kit.add(new THREE.ConeGeometry(0.067, 0.07, 4).rotateY(Math.PI / 4), GOLD, [x, y + 0.095, z], 'metal');
    const pin = new THREE.Group();
    pin.name = terminal;
    pin.add(hitBox(0.5, 0.72, 0.5, -0.24));
    pin.position.set(x, y, z);
    pin.userData.terminal = terminal;
    group.add(pin);
    return pin;
  });
  const board = kit.build('scheda-sorgente');
  // I metalli sono piccoli e bassi: non serve che facciano ombra.
  for (const mesh of board.children) if (mesh.userData.finish === 'metal') mesh.castShadow = false;
  group.add(board);

  const print = decal(WIDTH, LENGTH, 170, lettering);
  if (print) {
    print.position.set(PIN_X, DECK + 0.002, CENTER_Z);
    group.add(print);
  }

  // Spia: un piccolo LED verde a montaggio superficiale.
  const lamp = new THREE.MeshStandardMaterial({ color: 0x8fb89a, roughness: 0.2, emissive: 0x000000 });
  const spy = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.11), lamp);
  spy.position.set(PIN_X + 0.42, DECK + 0.04, 1.66);
  group.add(spy);

  // Levetta cromata con la punta tonda; gira attorno alla boccola.
  const shaft = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.085, 0],
      [0.062, 0.1],
      [0.072, 0.42],
      [0.11, 0.5],
      [0.118, 0.56],
      [0.095, 0.62],
      [0.05, 0.655],
      [0, 0.665],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    24,
  );
  const lever = new THREE.Mesh(
    shaft,
    new THREE.MeshStandardMaterial({ color: 0xe6eaf0, metalness: 1, roughness: 0.2, envMapIntensity: 1.3 }),
  );
  lever.castShadow = true;
  lever.name = 'levetta';
  lever.add(hitBox(0.5, 0.75, 0.55, 0.36));
  lever.position.set(SWITCH.x, DECK + 0.36, SWITCH.z);
  lever.rotation.z = 0.45;
  group.add(lever);
  group.add(groundShadow(WIDTH + 0.55, LENGTH + 0.45, PIN_X + 0.1, 0.003, CENTER_Z + 0.06, 0.55));

  const setPower = (on: boolean) => {
    lamp.emissive.setHex(on ? 0x35ff7a : 0x000000);
    lamp.emissiveIntensity = on ? 1.6 : 0;
  };
  setPower(false);
  return { group, lever, pins, setPower };
}
