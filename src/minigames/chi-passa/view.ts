// Il banco dell'ingresso: il tornello vero, l'orologio e il calendario al muro, l'elenco sul portablocco,
// il cartellino che si avvicina e la leva.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { allowForPoses } from '../../animation/pose-bounds';
import npcs, { STYLES } from '../../content/npcs/garage';
import { withSurfaces, type SurfaceKind } from '../../rendering/surfaces';
import { merge, paint } from '../../world/campus/kit';
import { createStage } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { seeded } from '../shell/random';
import type { Check, Turn } from './logic';
import {
  drawCalendar,
  drawCard,
  drawClock,
  drawList,
  drawSignal,
  LIST_WIDTH,
  listHeight,
  rowHeight,
  sheet,
} from './papers';

export interface Free {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Fin dove arriva la colonna di sinistra e da dove parte quella di destra. */
  inner: number;
  outer: number;
}

const DESK = 0.84;
const WALL = -1.36;
const CLOCK = [-0.5, 1.74, WALL + 0.04] as const;
const TICKS = 24;
const WALK_IN = 0.7;
const HANDED = 1;
const STAND = [0, -0.5] as const;
const DOOR = [-1.25, -1.1] as const;
const AXIS = new THREE.Vector3(-1, 1, 0).normalize();
const PALETTE = {
  skin: ['#f0c7a4', '#e3b391', '#c98f6b', '#a66f4d', '#7d4f35', '#5a3726'],
  hair: ['#1d1512', '#3a2418', '#6b4226', '#8a4b25', '#c9a15a', '#9a9a9e'],
  shirt: ['#2f7fd6', '#d9772f', '#4f7d52', '#8a4a8f', '#c94a4a', '#2b8c8c', '#d8b13a', '#e8e8ea'],
  trousers: ['#33405a', '#2b303c', '#5a5148', '#3f4a3a'],
  shoes: ['#e8e8ea', '#22262f', '#6b4a33'],
};
const HAIR = ['curly', 'long', 'medium', 'ponytail', 'short'];

interface Person {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction | undefined;
  walk: THREE.AnimationAction | undefined;
}

export function createGateView(
  context: Pick<ShellContext, 'environment' | 'quality' | 'models' | 't' | 'seed' | 'reducedMotion'>,
  turn: Turn,
) {
  const { t, reducedMotion } = context;
  const stage = createStage(context, true);
  // Una luce di fronte, per il viso di chi arriva: le altre vengono dall'alto e dai lati.
  const fill = new THREE.DirectionalLight('#ffe9d2', 1.3);
  fill.position.set(0.4, 1.8, 3);
  stage.scene.add(fill);
  const { scene, camera, mesh, keep, standard } = stage;
  camera.position.set(0, 1.62, 2.5);
  camera.lookAt(0, 1.24, 0);
  camera.updateMatrixWorld();

  /** Un pezzo con la sua superficie vera, già al suo posto: tanti pezzi, un disegno solo. */
  const piece = (g: THREE.BufferGeometry, color: string, kind: SurfaceKind, x = 0, y = 0, z = 0) =>
    paint(g, color, kind).translate(x, y, z);
  const box = (w: number, h: number, d: number, r = 0.008) => new RoundedBoxGeometry(w, h, d, 1, r);
  const rod = (r: number, h: number, sides = 12) => new THREE.CylinderGeometry(r, r, h, sides);
  const solid = (parts: THREE.BufferGeometry[], parent: THREE.Object3D = scene) =>
    mesh(
      merge(parts),
      withSurfaces(new THREE.MeshStandardMaterial({ vertexColors: true })),
      [0, 0, 0],
      parent,
    );

  // La stanza: pavimento, muro con zoccolo di legno, la porta da cui si arriva e la bacheca.
  const room = [
    piece(box(14, 0.1, 5), '#6c6a66', 'concrete', 0, -0.05, 0.6),
    piece(box(14, 4.4, 0.08), '#5d7786', 'plaster', 0, 2.2, WALL - 0.05),
    piece(box(14, 0.98, 0.03), '#8a6440', 'wood', 0, 0.49, WALL),
    piece(box(14, 0.06, 0.06), '#5c4029', 'wood', 0, 1, WALL + 0.01),
    piece(box(0.82, 2.1, 0.02), '#2f4254', 'metal', DOOR[0] - 0.05, 1.05, WALL + 0.03),
    piece(box(0.07, 2.18, 0.08), '#aab3bc', 'metal', DOOR[0] - 0.49, 1.09, WALL + 0.05),
    piece(box(0.07, 2.18, 0.08), '#aab3bc', 'metal', DOOR[0] + 0.39, 1.09, WALL + 0.05),
    piece(box(0.95, 0.08, 0.08), '#aab3bc', 'metal', DOOR[0] - 0.05, 2.17, WALL + 0.05),
    piece(rod(0.014, 0.35), '#d8dde2', 'metal', DOOR[0] + 0.22, 1.15, WALL + 0.1),
    piece(box(0.72, 0.52, 0.03), '#b98d5a', 'wood', 1.4, 1.55, WALL + 0.02),
    piece(box(0.2, 0.26, 0.01), '#e9e3d2', 'paint', 1.25, 1.58, WALL + 0.04),
    piece(box(0.22, 0.16, 0.01), '#9cc9d8', 'paint', 1.54, 1.63, WALL + 0.04),
    piece(box(0.17, 0.13, 0.01), '#f0cf6a', 'paint', 1.52, 1.42, WALL + 0.04),
    // Orologio e anelli del calendario.
    piece(new THREE.TorusGeometry(0.19, 0.022, 8, 32), '#c3cad1', 'metal', CLOCK[0], CLOCK[1], CLOCK[2]),
    ...[-0.1, 0.1].map((x) =>
      piece(new THREE.TorusGeometry(0.022, 0.006, 6, 12), '#c3cad1', 'metal', 0.6 + x, 1.93, WALL + 0.04),
    ),
  ];
  solid(room).castShadow = false;

  // Il banco, il mobile del tornello col suo semaforo e il paletto dall'altra parte del varco.
  solid([
    piece(box(8, 0.06, 1, 0.012), '#9a714a', 'wood', 0, DESK - 0.03, 0.86),
    piece(box(7.8, 0.8, 0.04), '#4a5663', 'paint', 0, 0.4, 0.4),
    piece(box(0.22, 0.93, 0.34, 0.04), '#b4bcc4', 'metal', 0.47, 0.465, -0.13),
    piece(box(0.25, 0.04, 0.37), '#232a33', 'paint', 0.47, 0.945, -0.13),
    piece(rod(0.016, 0.1), '#b4bcc4', 'metal', 0.47, 1.01, -0.13),
    piece(box(0.17, 0.17, 0.05, 0.02), '#232a33', 'paint', 0.47, 1.12, -0.13),
    piece(rod(0.032, 0.93), '#b4bcc4', 'metal', -0.47, 0.465, -0.13),
    piece(new THREE.SphereGeometry(0.042, 12, 8), '#232a33', 'paint', -0.47, 0.94, -0.13),
    piece(rod(0.022, 0.75), '#b4bcc4', 'metal', -0.47, 0.6, -0.5),
    piece(box(0.035, 0.035, 0.75), '#b4bcc4', 'metal', -0.47, 0.88, -0.5),
  ]);

  // Il tripode: tre bracci a 120 gradi attorno a un mozzo inclinato. Uno sta di traverso al varco.
  const arm = () =>
    rod(0.022, 0.62, 10)
      .rotateZ(Math.PI / 2)
      .translate(-0.31, 0, 0);
  const turned = new THREE.Quaternion();
  const arms = solid([
    ...[0, 1, 2].map((k) =>
      piece(arm().applyQuaternion(turned.setFromAxisAngle(AXIS, (k * Math.PI * 2) / 3)), '#dde3e8', 'metal'),
    ),
    piece(
      rod(0.06, 0.09, 16).applyQuaternion(turned.setFromUnitVectors(new THREE.Vector3(0, 1, 0), AXIS)),
      '#232a33',
      'paint',
    ),
  ]);
  arms.position.set(0.36, 0.87, -0.13);

  const flat = (w: number, h: number, map: THREE.Texture, parent: THREE.Object3D = scene) => {
    const material = new THREE.MeshBasicMaterial({ map: keep(map), toneMapped: false, alphaTest: 0.5 });
    // Sulla carta un velo di penombra: bianca piena abbaglia e al buio sembra uno schermo.
    material.color.setScalar(0.92);
    const node = mesh(new THREE.PlaneGeometry(w, h), material, [0, 0, 0], parent);
    node.castShadow = false;
    return node;
  };

  const signal = sheet(128, 128);
  const show = (state: 'idle' | 'open' | 'stop') => signal.redraw((c) => drawSignal(c, state));
  show('idle');
  flat(0.14, 0.14, signal.texture).position.set(0.47, 1.12, -0.103);

  const calendar = sheet(256, 288);
  calendar.redraw((c) => drawCalendar(c, turn.day, t));
  flat(0.36, 0.405, calendar.texture).position.set(0.6, 1.72, WALL + 0.03);
  const clock = sheet(256, 340);
  clock.redraw((c) => drawClock(c, turn.hour));
  flat(0.38, 0.505, clock.texture).position.set(CLOCK[0], CLOCK[1] - 0.063, CLOCK[2] - 0.01);

  // La tacca dell'orologio: quanto aspetta ancora chi è al tornello.
  const ticks = new THREE.InstancedMesh(
    keep(new THREE.BoxGeometry(0.022, 0.05, 0.012)),
    keep(new THREE.MeshBasicMaterial({ color: '#ffb02e', toneMapped: false })),
    TICKS,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < TICKS; i++) {
    const a = (i / TICKS) * Math.PI * 2;
    dummy.position.set(CLOCK[0] + Math.sin(a) * 0.245, CLOCK[1] + Math.cos(a) * 0.245, CLOCK[2]);
    dummy.rotation.z = -a;
    dummy.updateMatrix();
    ticks.setMatrixAt(i, dummy.matrix);
  }
  ticks.count = 0;
  scene.add(ticks);

  // La leva: base con la fessura e la targa, stelo e manopola.
  const lever = new THREE.Group();
  scene.add(lever);
  solid(
    [
      piece(box(0.36, 0.04, 0.13, 0.012), '#3a434e', 'metal', 0, 0.02, 0),
      piece(box(0.27, 0.006, 0.03, 0.002), '#0b0e12', 'paint', 0, 0.042, 0),
    ],
    lever,
  );
  const stick = new THREE.Group();
  stick.position.y = 0.03;
  lever.add(stick);
  solid(
    [
      piece(rod(0.016, 0.19), '#d8dde2', 'metal', 0, 0.095, 0),
      piece(rod(0.03, 0.02), '#c9a15a', 'metal', 0, 0.18, 0),
    ],
    stick,
  );
  const black = standard('#15181d', 0.22, 0.1);
  const ball = mesh(new THREE.SphereGeometry(0.07, 20, 14), black, [0, 0.23, 0], stick);
  const plate = sheet(384, 64);
  plate.redraw((c) => {
    drawSignal(c, 'stop', 40, 32, 30);
    drawSignal(c, 'open', 344, 32, 30);
  });
  const label = flat(0.48, 0.08, plate.texture, lever);
  label.rotation.x = -Math.PI / 2;
  label.position.set(0, 0.003, 0.11);

  // Il portablocco con l'elenco e il cartellino nel suo portacarte: guardano sempre chi sta al banco.
  const board = new THREE.Group();
  scene.add(board);
  solid(
    [
      piece(box(1.07, 1.05, 0.02, 0.008), '#8a6440', 'wood'),
      piece(box(0.36, 0.07, 0.035, 0.012), '#c3cad1', 'metal', 0, 0.5, 0.02),
    ],
    board,
  ).castShadow = false;
  const list = sheet(LIST_WIDTH, listHeight(turn));
  list.redraw((c) => drawList(c, turn, t));
  flat(1, 0.96, list.texture, board).position.set(0, -0.025, 0.018);

  const card = new THREE.Group();
  scene.add(card);
  const holder = solid(
    [
      piece(box(1.07, 1.1, 0.012, 0.005), '#27313d', 'paint', 0, 0, -0.01),
      piece(box(0.16, 0.14, 0.02, 0.008), '#c3cad1', 'metal', 0, 0.57, 0),
    ],
    card,
  );
  holder.castShadow = false;
  const face = sheet(512, 310);
  flat(1, 1, face.texture, card);

  // Chi arriva: gli otto del Garage e i loro ospiti, ciascuno col suo aspetto, estratto senza guardare
  // che cosa c'è scritto sul cartellino.
  let gone = false;
  const people = new Map<number, Person | null>();
  const paints: THREE.Material[] = [];
  function dress(root: THREE.Object3D, who: number): void {
    const random = seeded(context.seed + who * 7919);
    const any = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;
    const cast = npcs.find((npc) => npc.id === (who === 4 ? 'lina' : who === 5 ? 'teo' : ''));
    const colors: Record<string, string> | undefined =
      who < 8
        ? cast && 'colors' in cast
          ? cast.colors
          : undefined
        : Object.fromEntries(Object.entries(PALETTE).map(([part, all]) => [part, any(all)]));
    const style = who < 8 ? STYLES[cast?.id ?? ''] : any(HAIR);
    root.traverse((node) => {
      if (node.name.startsWith('hair-')) node.visible = node.name === `hair-${style}`;
      if (node.name === 'backpack') node.visible = false;
      if (!(node instanceof THREE.Mesh)) return;
      // Le ombre dei corpi raddoppierebbero i triangoli.
      node.castShadow = node.receiveShadow = false;
      const tint = (material: THREE.Material) => {
        const color = colors?.[material.name];
        if (!color) return material;
        const copy = (material as THREE.MeshStandardMaterial).clone();
        copy.color.set(color);
        paints.push(copy);
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
    });
  }
  function fetch(who: number): void {
    if (people.has(who)) return;
    people.set(who, null);
    const castId = ['ada', 'rocco', 'amal', 'miro', 'lina', 'teo', 'nives', 'tullio'][who];
    const model = castId ? `npc-${castId}` : who < 15 ? 'avatar-female' : 'avatar-male';
    void context.models.load(model).then(({ root, animations }) => {
      if (gone) return;
      dress(root, who);
      allowForPoses(root);
      const mixer = new THREE.AnimationMixer(root);
      const action = (name: string) => {
        const clip = animations.find((one) => one.name === name);
        return clip && mixer.clipAction(clip).play();
      };
      const person = { root, mixer, idle: action('idle'), walk: action('walk') };
      person.walk?.setEffectiveWeight(0).setEffectiveTimeScale(1.3);
      mixer.update(0);
      root.visible = false;
      scene.add(root);
      people.set(who, person);
    });
  }
  /** Chi è al tornello e, se c'è, chi si è infilato dietro. */
  const here: number[] = [];

  let at = 0;
  let time = 0;
  /** Da quando si è tirata la leva; negativo: si sta ancora decidendo. */
  let out = -1;
  let opened = false;

  const smooth = (x: number) => {
    const k = Math.min(1, Math.max(0, x));
    return k * k * (3 - 2 * k);
  };

  /** Dove sta adesso chi arriva, aspetta o se ne va: prima un tratto, poi l'altro. */
  function move(who: number, second: boolean, delta: number): void {
    const person = people.get(who);
    if (!person) return;
    const { root, mixer, idle, walk } = person;
    const sx = STAND[0] + (second ? 0.34 : 0);
    const sz = STAND[1] - (second ? 0.34 : 0);
    let x = sx;
    let z = sz;
    let heading = 0;
    let walking = false;
    if (out < 0) {
      const k = reducedMotion ? 1 : Math.min(1, time / WALK_IN);
      walking = k < 1;
      x = DOOR[0] + (sx - DOOR[0]) * k;
      z = DOOR[1] + (sz - DOOR[1]) * k;
      if (walking) heading = Math.atan2(sx - DOOR[0], sz - DOOR[1]);
    } else {
      const k = reducedMotion ? 1 : Math.min(1, out / (second ? 1.1 : 0.9));
      walking = k < 1;
      if (opened) {
        // Avanti nel varco, poi a destra, fuori.
        const ahead = Math.min(1, k * 2.4);
        x = sx * (1 - ahead) + Math.max(0, k - 0.42) * 3.2;
        z = sz + (0.18 - sz) * ahead;
        heading = k < 0.42 ? 0 : Math.PI / 2;
      } else {
        // Di lato, dove si aspetta la verifica.
        x = sx - 1.6 * k;
        z = sz - 0.35 * k;
        heading = -Math.PI / 2 - 0.2;
      }
    }
    root.visible = out < 0 || walking;
    root.position.set(x, 0, z);
    root.rotation.y = heading;
    walk?.setEffectiveWeight(walking ? 1 : 0);
    idle?.setEffectiveWeight(walking ? 0 : 1);
    mixer.update(delta);
  }

  // Dove finiscono elenco e cartellino: si calcola sullo schermo, così stanno interi a ogni proporzione.
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  let half = 0;
  /** Il punto a distanza `d` che a schermo cade in (x, y), da -1 a 1. */
  const onScreen = (x: number, y: number, d: number, into: THREE.Vector3) =>
    into
      .copy(camera.position)
      .addScaledVector(forward, d)
      .addScaledVector(right, x * d * half * camera.aspect)
      .addScaledVector(up, y * d * half);

  /** Ciò che sta nel posto e non deve uscire dallo schermo: orologio, calendario, chi arriva, leva. */
  const subject = Array.from({ length: 5 }, () => new THREE.Vector3());
  subject[0]!.set(CLOCK[0], CLOCK[1] + 0.21, CLOCK[2]);
  subject[1]!.set(0.6, 1.93, WALL);
  subject[2]!.set(STAND[0], 1.78, STAND[1]);
  const rest = new THREE.Vector3();
  const chest = new THREE.Vector3(STAND[0], 1.15, STAND[1] + 0.25);
  const size = new THREE.Vector2();
  const ray = new THREE.Vector3();
  let laid = '';

  /** `free`: lo spazio fra le barre, dove elenco e cartellino stanno grandi. `small`: schermo basso. */
  function layout(free: Free, small: boolean): void {
    const { left, right, top, bottom, inner, outer } = free;
    const key = [camera.aspect, small, left, right, top, bottom, inner, outer]
      .map((n) => Number(n).toFixed(2))
      .join();
    if (key === laid) return;
    laid = key;
    half = Math.tan(THREE.MathUtils.degToRad(17)) * Math.max(1, 1.6 / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half));
    camera.updateProjectionMatrix();
    const { aspect } = camera;

    const ratio = LIST_WIDTH / listHeight(turn);
    // Ai lati, mai più di tre decimi dello schermo: in mezzo c'è chi arriva.
    const side = (right - left) * 0.3;
    const tall = Math.min(top - bottom, (Math.min(side, inner - left) * aspect) / ratio);
    const wide = (tall * ratio) / aspect;
    onScreen(left + wide / 2, top - tall / 2, 1.6, board.position);
    board.quaternion.copy(camera.quaternion);
    const unit = (tall * 1.6 * half) / 1.05;
    board.scale.set(unit * ratio, unit, unit * ratio);

    const high = Math.min((top - bottom) * 0.5, (Math.min(side, right - outer) * aspect * 310) / 512);
    const across = (high * 512) / 310 / aspect;
    onScreen(right - across / 2, top - high * 0.62, 1.4, rest);
    size.set(high * 1.4 * half * (512 / 310), high * 1.4 * half);

    // La leva sta sul banco, sotto il cartellino: sugli schermi bassi è più grossa, per il dito.
    onScreen(0.6, -0.7, 1, ray).sub(camera.position);
    lever.position.copy(camera.position).addScaledVector(ray, (DESK - camera.position.y) / ray.y);
    lever.scale.setScalar(small ? 1.35 : 1);
    ball.scale.setScalar(small ? 1.35 : 1);
    const { x, z } = lever.position;
    subject[3]!.set(x - 0.25, DESK, z + 0.16);
    subject[4]!.set(x + 0.25, DESK + (small ? 0.46 : 0.34), z);
  }

  function place(): void {
    const k = reducedMotion ? 1 : smooth((time - WALK_IN) / (HANDED - WALK_IN));
    card.visible = (k > 0 && !!people.get(here[0]!)) || out >= 0;
    card.position.lerpVectors(chest, rest, k);
    card.quaternion.copy(camera.quaternion);
    const grown = 0.25 + 0.75 * k;
    card.scale.set(size.x * grown, size.y * grown, size.y * grown);
  }

  const knob = new THREE.Vector3();
  const spot = new THREE.Vector3();

  function present(index: number): void {
    at = index;
    time = 0;
    out = -1;
    const arrival = turn.arrivals[at]!;
    for (const who of here) {
      const person = people.get(who);
      if (person) person.root.visible = false;
    }
    here.length = 0;
    here.push(arrival.who);
    if (arrival.companion !== null) here.push(arrival.companion);
    for (const who of here) fetch(who);
    // Il prossimo si scarica intanto, così non si aspetta.
    const next = turn.arrivals[at + 1];
    if (next) {
      fetch(next.who);
      if (next.companion !== null) fetch(next.companion);
    }
    face.redraw((c) => drawCard(c, turn, at, t));
    list.redraw((c) => drawList(c, turn, t));
    show('idle');
    ticks.count = 0;
  }
  present(0);
  /** Lo spazio libero, finché il gioco non lo misura. */
  let free: Free = { left: -0.96, right: 0.96, top: 0.72, bottom: -0.68, inner: -0.4, outer: 0.4 };
  let small = false;
  layout(free, small);
  scene.onBeforeRender = () => {
    layout(free, small);
    place();
  };

  return {
    scene,
    camera,
    subject,
    /** Chi arriva è al suo posto e ha porto il cartellino. */
    get ready(): boolean {
      return time >= HANDED;
    },
    present,
    answer(open: boolean): void {
      out = 0;
      opened = open;
      show(open ? 'open' : 'stop');
      ticks.count = 0;
    },
    /** Segna che cosa non andava, sul cartellino e sull'elenco, e accende il segnale giusto. */
    mark(check: Check): void {
      face.redraw((c) => drawCard(c, turn, at, t, check));
      list.redraw((c) => drawList(c, turn, t, { who: turn.arrivals[at]!.who, check }));
    },
    /** Quanto resta da aspettare, 0..1 della pazienza intera. */
    patience(left: number): void {
      ticks.count = Math.max(0, Math.min(TICKS, Math.ceil(left * TICKS)));
    },
    /** Da -1 (ferma) a 1 (apri). */
    tilt(value: number): void {
      stick.rotation.z = -value * 0.62;
    },
    /**
     * La base della leva e, con `side`, i due capi della sua targa: lì si affiancano i comandi, sul banco e
     * quindi sotto chi aspetta.
     */
    foot(side = 0): THREE.Vector3 {
      return lever.localToWorld(spot.set(side * 0.25, 0, 0.06));
    },
    /** La manopola, nella scena. */
    knob(): THREE.Vector3 {
      return stick.localToWorld(knob.set(0, 0.23, 0));
    },
    cardSpot(): THREE.Vector3 {
      return spot.copy(card.position);
    },
    rowSpot(): THREE.Vector3 {
      const y = rowHeight(turn, t, turn.arrivals[at]!.who);
      return board.localToWorld(spot.set(-0.28, -0.025 + (0.5 - y) * 0.96, 0.02));
    },
    /** Dove sta il fumetto: sul petto, così non copre orologio e calendario. */
    chestSpot(): THREE.Vector3 {
      return spot.set(STAND[0], 1.22, STAND[1]);
    },
    draw(delta: number, room: Free, short: boolean): void {
      free = room;
      small = short;
      layout(free, small);
      // Finché chi arriva non si è caricato, il tempo aspetta.
      if (here.every((who) => people.get(who))) time += delta;
      if (out >= 0) out += delta;
      here.forEach((who, i) => move(who, i > 0, delta));
      const turning = reducedMotion ? 1 : smooth(out / 0.5);
      arms.quaternion.setFromAxisAngle(AXIS, out >= 0 && opened ? (-turning * Math.PI * 2) / 3 : 0);
      place();
    },
    dispose(): void {
      gone = true;
      scene.onBeforeRender = () => {};
      for (const person of people.values()) {
        person?.mixer.stopAllAction();
        person?.root.removeFromParent();
      }
      for (const material of paints) material.dispose();
      ticks.dispose();
      stage.dispose();
    },
  };
}
