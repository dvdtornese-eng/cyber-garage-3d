// Il tavolo tondo dello Studio: l'oggetto sul sostegno che gira, la lampada accesa di lato e il telo sul muro.

import * as THREE from 'three';
import lightUrl from '../../assets/rooms/ideas-light.webp?url';
import light from '../../assets/rooms/ideas-light.json';
import { isTouch } from '../../explorer/touch';
import { LAMP, TABLE, WALL_MAP } from '../../content/rooms/garage-ideas';
import { mapTexture } from '../../world/garage/rooms/ideas/screens';
import { addRoom } from '../shell/room';
import { keepInView, onScreen } from '../strato-su-strato/inview';
import { createStage, keepWidth } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import type { Pose, Solid } from './logic';
import type { Look, Part } from './objects';
import { createShadow } from './shadow';

/** Il piano del tavolo nella stanza, e quello del disco che ha al centro. */
const TABLE_TOP = 0.836;
const TOP = 0.875;
const AT = new THREE.Vector3(0, TOP + 0.43, 0.36);
/** Il centro della sagoma sul telo. */
const SILHOUETTE = new THREE.Vector3(-4.44, 1.444, -1.45);

const LOOKS: Record<Look, [color: string, roughness: number, metalness: number]> = {
  steel: ['#a4abb1', 0.45, 0.8],
  dark: ['#2e3238', 0.5, 0.35],
  white: ['#c9c1b2', 0.45, 0.05],
  orange: ['#f09a14', 0.45, 0.05],
  teal: ['#2f7c84', 0.4, 0.2],
  wood: ['#b8875a', 0.6, 0],
};

/** La camera di chi gira l'oggetto. `low`: telefono di traverso, la sagoma finirebbe sotto la testata. */
export function pose(camera: THREE.PerspectiveCamera, low: boolean): void {
  camera.position.set(2.7, 1.78, -0.08);
  camera.lookAt(-4.5, 1.1, -0.42);
  if (low) {
    camera.zoom = 0.95;
    camera.setViewOffset(camera.aspect, 1, 0, -0.11, camera.aspect, 1);
    camera.updateProjectionMatrix();
  }
}

/** Fin dove arrivano l'ombra sul telo e l'oggetto girando: `reach` è quanto l'oggetto sporge dal centro. */
export function extremes(reach: number): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  // Il quadrato dell'ombra sul telo è largo 1,56 m (vedi shadow.ts).
  const wide = 0.779 / 1.03;
  const radius = reach / 1.03;
  for (let i = 0; i < 16; i++) {
    const cos = Math.cos((i * Math.PI) / 8);
    const sin = Math.sin((i * Math.PI) / 8);
    points.push(
      new THREE.Vector3(SILHOUETTE.x, SILHOUETTE.y + sin * wide, SILHOUETTE.z + cos * wide),
      new THREE.Vector3(AT.x, AT.y + sin * radius, AT.z + cos * radius),
    );
  }
  return points;
}

export function createShadowScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality' | 't' | 'canvas' | 'host'>,
  parts: readonly Part[],
  shape: Solid,
  target: Pose,
) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  pose(camera, isTouch() && window.innerHeight <= 560);
  keepWidth(scene, camera);
  const points = extremes(shape.reach);
  const unkeep = keepInView(scene, camera, context.canvas, context.host, (base) => onScreen(base, points));
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-ideas',
    light: lightUrl,
    scale: light.scala,
    at: [-TABLE.x, 0, -TABLE.z],
    glow: 0.9,
  });

  // La lavagna della stanza, abbassata: è quella vera e non ruba lo sguardo al telo.
  const map = mapTexture(
    context.t('ideas.map.idea'),
    ['notes', 'links', 'project', 'code', 'try', 'friends'].map((id) => context.t(`ideas.map.${id}`)),
  );
  const board = mesh(
    new THREE.PlaneGeometry(WALL_MAP.w, WALL_MAP.h),
    new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(0.18) }),
    [-4.974 - TABLE.x, WALL_MAP.y, WALL_MAP.z - TABLE.z],
  );
  board.rotation.y = Math.PI / 2;
  board.castShadow = board.receiveShadow = false;

  const metal = standard('#3a3f47', 0.42, 0.7);
  const brass = standard('#c9a56a', 0.35, 0.8);

  // Il sostegno: piede, asta e la ghiera con le tacche, che gira con l'oggetto.
  mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.03, 40), metal, [AT.x, TOP + 0.015, AT.z]);
  mesh(new THREE.CylinderGeometry(0.012, 0.012, AT.y - TOP - 0.06, 16), brass, [
    AT.x,
    (AT.y + TOP - 0.06) / 2,
    AT.z,
  ]);
  const dial = new THREE.Group();
  dial.position.set(AT.x, TOP + 0.034, AT.z);
  scene.add(dial);
  mesh(new THREE.TorusGeometry(0.13, 0.008, 8, 48).rotateX(Math.PI / 2), brass, [0, 0, 0], dial);
  const tick = keep(new THREE.BoxGeometry(0.006, 0.006, 0.024));
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const node = mesh(
      tick,
      i ? metal : standard('#fa9f0b', 0.4),
      [Math.sin(angle) * 0.148, 0, Math.cos(angle) * 0.148],
      dial,
    );
    node.rotation.y = angle;
    if (!i) node.scale.set(2, 2, 1.6);
  }

  // L'oggetto. Chi guarda sta verso +x della stanza: il suo «davanti» va girato da quella parte.
  const holder = new THREE.Group();
  holder.position.copy(AT);
  holder.rotation.y = Math.PI / 2;
  const spin = new THREE.Group();
  holder.add(spin);
  scene.add(holder);
  const materials = new Map<Look, THREE.Material>();
  for (const { geometry, look } of parts) {
    let material = materials.get(look);
    if (!material) materials.set(look, (material = standard(...LOOKS[look])));
    mesh(geometry, material, [0, 0, 0], spin);
  }

  // La lampada: piede, due bracci e il cappuccio di metallo con la lampadina dentro.
  const lampAt = new THREE.Vector3(LAMP.x - TABLE.x, TABLE_TOP, LAMP.z - TABLE.z);
  const head = new THREE.Vector3(lampAt.x + 0.04, TOP + 0.33, lampAt.z - 0.01);
  mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.025, 32), metal, [lampAt.x, TABLE_TOP + 0.012, lampAt.z]);
  const elbow = new THREE.Vector3(lampAt.x - 0.04, TOP + 0.26, lampAt.z + 0.08);
  const UP = new THREE.Vector3(0, 1, 0);
  for (const [from, to] of [
    [lampAt, elbow],
    [elbow, head],
  ] as const) {
    const along = to.clone().sub(from);
    const arm = mesh(new THREE.CylinderGeometry(0.01, 0.01, along.length(), 10), brass, [0, 0, 0]);
    arm.position.copy(from).addScaledVector(along, 0.5);
    arm.quaternion.setFromUnitVectors(UP, along.normalize());
  }
  const aim = AT.clone().sub(head).normalize();
  const hood = new THREE.Group();
  hood.position.copy(head);
  hood.quaternion.setFromUnitVectors(UP, aim);
  scene.add(hood);
  const shell = standard('#2e3238', 0.4, 0.6);
  shell.side = THREE.DoubleSide;
  mesh(new THREE.CylinderGeometry(0.075, 0.03, 0.11, 32, 1, true), shell, [0, 0.02, 0], hood);
  mesh(new THREE.SphereGeometry(0.032, 16, 12), shell, [0, -0.035, 0], hood);
  const bulb = keep(new THREE.MeshBasicMaterial({ color: '#ffe2ad' }));
  mesh(new THREE.SphereGeometry(0.028, 16, 12), bulb, [0, 0.035, 0], hood).castShadow = false;
  // Il bordo del cappuccio prende la luce della lampadina: anche da dietro si vede che è accesa.
  const lip = mesh(
    new THREE.TorusGeometry(0.073, 0.005, 8, 40).rotateX(Math.PI / 2),
    bulb,
    [0, 0.075, 0],
    hood,
  );
  lip.castShadow = false;
  const beam = new THREE.PointLight('#ffd9a0', 0.3, 2.4);
  beam.position.copy(head).addScaledVector(aim, 0.16);
  scene.add(beam);
  const air = keep(new THREE.CylinderGeometry(0.2, 0.07, 0.36, 40, 1, true).translate(0, 0.255, 0));
  const fade = new Float32Array(air.getAttribute('position').count * 3);
  for (let i = 0; i < fade.length / 3; i++)
    fade.fill(0.435 - air.getAttribute('position').getY(i), i * 3, i * 3 + 3);
  air.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  const glow = mesh(
    air,
    new THREE.MeshBasicMaterial({
      color: '#ffd9a0',
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
    [0, 0, 0],
    hood,
  );
  glow.castShadow = glow.receiveShadow = false;

  // Il telo davanti alla lavagna, con la sua asta di legno sopra e sotto.
  const shadow = createShadow(shape, target);
  const screen = mesh(
    new THREE.PlaneGeometry(2.6, 1.95),
    new THREE.MeshBasicMaterial({ map: shadow.texture }),
    [-4.44, 1.6, -1.45],
  );
  screen.rotation.y = Math.PI / 2;
  screen.castShadow = screen.receiveShadow = false;
  const wood = standard('#8a5f3c', 0.55);
  for (const y of [1.6 - 0.99, 1.6 + 0.99])
    mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.72, 16).rotateX(Math.PI / 2), wood, [-4.43, y, -1.45]);

  // Il segno di chi è fermo da un po': un arco con la punta, sul tavolo per girare, di fianco per inclinare.
  const arrow = standard('#fa9f0b', 0.4);
  const mark = (turn: boolean) => {
    const group = new THREE.Group();
    const radius = turn ? 0.25 : 0.31;
    mesh(new THREE.TorusGeometry(radius, 0.012, 8, 48, Math.PI * 0.6), arrow, [0, 0, 0], group);
    for (const end of [0, Math.PI * 0.6]) {
      const tip = mesh(
        new THREE.ConeGeometry(0.032, 0.07, 16),
        arrow,
        [Math.cos(end) * radius, Math.sin(end) * radius, 0],
        group,
      );
      tip.rotation.z = end ? end : Math.PI;
    }
    // Il giro sta steso sul disco, l'inclinazione in piedi, di lato all'oggetto.
    if (turn) {
      group.rotation.set(-Math.PI / 2, 0, -Math.PI * 0.8, 'YXZ');
      group.position.set(AT.x, TOP + 0.06, AT.z);
    } else {
      group.rotation.set(0, Math.PI / 2, -Math.PI * 0.3, 'YXZ');
      group.position.copy(AT);
    }
    group.visible = false;
    scene.add(group);
    return group;
  };
  const marks = { yaw: mark(true), tilt: mark(false) };

  return {
    scene,
    camera,
    object: AT,
    silhouette: SILHOUETTE,
    pose({ yaw, tilt }: Pose, fits: boolean): void {
      spin.rotation.set((tilt * Math.PI) / 180, (yaw * Math.PI) / 180, 0);
      dial.rotation.y = Math.PI / 2 + (yaw * Math.PI) / 180;
      shadow.draw({ yaw, tilt }, fits);
    },
    suggest(axis: 'yaw' | 'tilt' | null): void {
      marks.yaw.visible = axis === 'yaw';
      marks.tilt.visible = axis === 'tilt';
    },
    dispose(): void {
      unkeep();
      removeRoom();
      shadow.dispose();
      map.dispose();
      stage.dispose();
    },
  };
}
