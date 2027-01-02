// La pulsantiera sul carrello, vista da vicino: tasti di plastica con la luce dentro. Dietro, l'Officina.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import lightUrl from '../../assets/rooms/hangar-light.webp?url';
import light from '../../assets/rooms/hangar-light.json';
import { CARTS } from '../../content/rooms/garage-hangar';
import { addRoom } from '../shell/room';
import { createStage, keepWidth, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import type { Board } from './logic';

/** Lo spazio dei tasti sul frontale, in metri. */
const WIDE = 0.66;
const HIGH = 0.46;

/** Il frontale di metallo spazzolato, con i graffi di anni. */
const face = () =>
  painted(512, 384, (c) => {
    c.fillStyle = '#767c80';
    c.fillRect(0, 0, 512, 384);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      c.fillRect(scatter(i) * 512 - 30, scatter(i + 900) * 384, 20 + scatter(i + 7) * 90, 1);
    }
    c.strokeStyle = 'rgba(230,233,235,0.35)';
    for (let i = 0; i < 26; i++) {
      const x = scatter(i + 40) * 512;
      const y = scatter(i + 80) * 384;
      c.lineWidth = 0.6 + scatter(i) * 0.8;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + scatter(i + 3) * 60 - 30, y + scatter(i + 5) * 22 - 11);
      c.stroke();
    }
  });

/** La lampadina sotto la plastica: più chiara al centro, calda verso i bordi. */
const bulb = () =>
  painted(64, 64, (c) => {
    const glow = c.createRadialGradient(32, 32, 4, 32, 32, 40);
    glow.addColorStop(0, '#ffd57a');
    glow.addColorStop(0.45, '#ff9d1f');
    glow.addColorStop(1, '#8a3f00');
    c.fillStyle = glow;
    c.fillRect(0, 0, 64, 64);
  });

export function createLightsScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality'>,
  { rows, cols }: Board,
) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  camera.position.set(0, 1.78, 1.55);
  camera.lookAt(0, 1.19, 0);
  keepWidth(scene, camera);
  // La stanza è spostata: il carrello sta al centro della scena.
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-hangar',
    light: lightUrl,
    scale: light.scala,
    at: [-CARTS[0].x, 0, -CARTS[0].z],
    glow: 0.9,
  });

  // La cassetta, inclinata verso chi guarda, sul suo piede.
  const console3d = new THREE.Group();
  console3d.position.set(0, 1.2, 0.16);
  console3d.rotation.x = -0.5;
  scene.add(console3d);
  const shell = standard('#2f353b', 0.45, 0.6);
  mesh(new RoundedBoxGeometry(0.82, 0.6, 0.09, 3, 0.022), shell, [0, 0, -0.045], console3d);
  mesh(
    new THREE.PlaneGeometry(0.76, 0.54),
    new THREE.MeshStandardMaterial({ map: keep(face()), roughness: 0.42, metalness: 0.55 }),
    [0, 0, 0.001],
    console3d,
  ).castShadow = false;
  mesh(new RoundedBoxGeometry(0.26, 0.27, 0.16, 2, 0.02), shell, [0, 1.065, 0.05]);
  const screws: THREE.BufferGeometry[] = [];
  for (const x of [-0.355, 0.355])
    for (const y of [-0.245, 0.245])
      screws.push(
        new THREE.CylinderGeometry(0.014, 0.014, 0.008, 14).rotateX(Math.PI / 2).translate(x, y, 0.005),
      );
  mesh(mergeGeometries(screws), standard('#d5d8da', 0.3, 0.9), [0, 0, 0], console3d);
  for (const screw of screws) screw.dispose();

  // I tasti: ghiera nera e cappuccio; la luce è nel cappuccio.
  const pitch = Math.min(WIDE / cols, HIGH / rows);
  const size = pitch * 0.74;
  const cap = keep(new RoundedBoxGeometry(size, size, 0.05, 3, size * 0.14));
  const off = standard('#5a4c37', 0.3, 0.1);
  const on = keep(
    new THREE.MeshStandardMaterial({
      color: '#6b3f10',
      emissive: '#ffffff',
      emissiveMap: keep(bulb()),
      emissiveIntensity: 1.1,
      roughness: 0.3,
    }),
  );
  const collars: THREE.BufferGeometry[] = [];
  const keys = Array.from({ length: rows * cols }, (_, at) => {
    const x = ((at % cols) - (cols - 1) / 2) * pitch;
    const y = ((rows - 1) / 2 - Math.floor(at / cols)) * pitch;
    collars.push(
      new RoundedBoxGeometry(size * 1.16, size * 1.16, 0.02, 2, size * 0.18).translate(x, y, 0.008),
    );
    const button = mesh(cap, off, [x, y, 0.03], console3d);
    return button;
  });
  mesh(mergeGeometries(collars), standard('#101214', 0.5, 0.4), [0, 0, 0], console3d);
  for (const collar of collars) collar.dispose();

  /** Una cornice quadrata attorno a un tasto: il cursore e il consiglio. */
  const frame = (color: string, grow: number) => {
    const ring = mesh(
      new THREE.RingGeometry(size * grow, size * (grow + 0.07), 4, 1, Math.PI / 4),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      [0, 0, 0.021],
      console3d,
    );
    ring.castShadow = false;
    ring.visible = false;
    return ring;
  };
  /** Su ogni tasto un bordo: si accende su quelli che cambierebbero. */
  const changes = keys.map((key) => {
    const ring = frame('#6fd8f2', 0.86);
    ring.position.set(key.position.x, key.position.y, 0.019);
    return ring;
  });
  const here = frame('#f6efe0', 0.86);
  const help = frame('#8fdc14', 0.96);
  const move = (ring: THREE.Mesh, at: number) => {
    const key = keys[at];
    ring.visible = !!key;
    if (key) ring.position.set(key.position.x, key.position.y, 0.021);
  };

  /** Il tasto che sta affondando, e quanto gli manca. */
  let dipped: THREE.Mesh | null = null;
  let left = 0;
  const DIP = 0.14;

  return {
    scene,
    camera,
    light(lit: number): void {
      keys.forEach((key, at) => (key.material = lit & (1 << at) ? on : off));
    },
    cursor(at: number): void {
      move(here, at);
    },
    suggest(at: number): void {
      move(help, at);
    },
    /** I bordi sui tasti che cambierebbero, un bit ciascuno; 0 li spegne. */
    preview(bits: number): void {
      changes.forEach((ring, at) => (ring.visible = !!(bits & (1 << at))));
    },
    /** Il centro del tasto, scritto in `into`. */
    keyAt(at: number, into: THREE.Vector3): THREE.Vector3 {
      return keys[at]!.getWorldPosition(into);
    },
    pick(ray: THREE.Raycaster): number {
      const hit = ray.intersectObjects(keys, false)[0];
      return hit ? keys.indexOf(hit.object as THREE.Mesh) : -1;
    },
    dip(at: number): void {
      if (dipped) dipped.position.z = 0.03;
      dipped = keys[at] ?? null;
      left = DIP;
    },
    update(delta: number): void {
      if (!dipped) return;
      left = Math.max(0, left - delta);
      dipped.position.z = 0.03 - 0.014 * Math.sin((left / DIP) * Math.PI);
      if (left === 0) dipped = null;
    },
    dispose(): void {
      removeRoom();
      stage.dispose();
    },
  };
}
