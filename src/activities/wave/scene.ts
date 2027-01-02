// La scena delle onde: mette insieme gli oggetti, li muove secondo lo stato e dice che cosa si tocca.

import * as THREE from 'three';
import type { Detail } from '../../explorer/kit';
import { lit, type WaveState } from '../../simulation/wave';
import { createWall } from '../workshop';
import { notchX, ORIGIN_X, SQUARE, wavelength, type Notch, type WavePick } from './logic';
import { ANTENNA, BOX, createMonitor, createRail, createReceiver, createTransmitter, DECK } from './props';
import { createScreen, SPEED } from './screen';

/** Fin dove arrivano i cerchi attorno all'antenna. */
const REACH = 3.4;
const RINGS = 5;
/** Ogni quanti secondi si ridisegna lo schermo. */
const REDRAW = 1 / 30;

export interface WaveScene {
  group: THREE.Group;
  set(state: WaveState, hints: readonly string[]): void;
  pick(ray: THREE.Raycaster): WavePick | null;
  /** Il punto del binario sotto il puntatore; `null` se il raggio non lo incontra. */
  railAt(ray: THREE.Raycaster): number | null;
  /** Il ricevitore segue il puntatore; `null` lo riporta sulla sua tacca. */
  drag(x: number | null): void;
  update(delta: number): void;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

export function createWaveScene(
  detail: Detail,
  initial: WaveState,
  text: (key: string) => string,
  still: boolean,
): WaveScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3.2);

  const screen = createScreen({
    off: text('bench.wave.screen.off'),
    threshold: text('bench.wave.screen.threshold'),
  });
  const monitor = createMonitor(detail, screen.mesh, text('bench.wave.screen.name'));
  const rail = createRail(detail);
  const transmitter = createTransmitter(detail, {
    name: text('bench.wave.transmitter'),
    freq: text('bench.wave.row.freq'),
    amp: text('bench.wave.row.amp'),
    power: text('bench.wave.plate.power'),
  });
  transmitter.group.position.set(ORIGIN_X, DECK, 0);
  const receiver = createReceiver(detail, {
    name: text('bench.wave.receiver'),
    tune: text('bench.wave.plate.tune'),
  });
  receiver.group.position.set(notchX(initial.distance as Notch), DECK, 0);

  // I cerchi che partono dall'antenna.
  const circle = new THREE.TorusGeometry(1, 0.007, 6, detail === 'high' ? 96 : 48).rotateX(Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => {
    const ring = new THREE.Mesh(
      circle,
      new THREE.MeshBasicMaterial({
        color: 0xffc45a,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    ring.position.set(ORIGIN_X, DECK + BOX.height + ANTENNA, -0.34);
    ring.raycast = () => {};
    group.add(ring);
    return ring;
  });

  // Il segno di ciò che la dimostrazione indica.
  const mark = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.022, 8, 40).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false }),
  );
  mark.raycast = () => {};
  mark.visible = false;
  group.add(wall, monitor, rail.group, transmitter.group, receiver.group, mark);
  const targets = [transmitter.group, receiver.group, ...rail.notches];

  let state = initial;
  let time = 0;
  let waited = 0;
  let goal = receiver.group.position.x;
  let dragged: number | null = null;
  /** La parte indicata: sul ricevitore il segno si muove con lui. */
  let marked = '';
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(DECK + BOX.height / 2));
  const point = new THREE.Vector3();

  function waves(): void {
    const spacing = wavelength(state.freq) * SQUARE;
    const count = Math.min(RINGS, Math.ceil(REACH / spacing));
    const travelled = still ? spacing * 0.6 : time * SPEED * SQUARE;
    rings.forEach((ring, i) => {
      const radius = (travelled + i * spacing) % (count * spacing);
      ring.visible = state.on && i < count && radius > 0.05 && radius < REACH;
      ring.scale.set(radius, 1 + radius, radius);
      ring.material.opacity = (0.35 + state.amp * 0.2) * Math.max(0, 1 - radius / REACH);
    });
  }

  function placeMark(): void {
    const { x } = receiver.group.position;
    const top = DECK + BOX.height + 0.03;
    if (marked === 'power') mark.position.set(ORIGIN_X + 0.16, top, 0.33);
    else if (marked === 'freq') mark.position.set(ORIGIN_X - 0.23, top, 0);
    else if (marked === 'amp') mark.position.set(ORIGIN_X + 0.23, top, 0);
    else if (marked === 'tune') mark.position.set(x, top, 0.17);
  }

  return {
    group,
    set(now, hints) {
      state = now;
      goal = notchX(state.distance as Notch);
      if (still) receiver.group.position.x = goal;
      transmitter.freq.set(state.freq);
      transmitter.amp.set(state.amp);
      transmitter.lever.rotation.x = state.on ? -0.5 : 0.5;
      transmitter.pilot(state.on);
      receiver.tune.set(state.receiver);
      receiver.lamp(lit(state));

      const hint = hints[0]?.split('-') ?? [];
      marked = hint[1] ?? '';
      mark.visible = marked !== '';
      if (marked === 'distance') mark.position.set(notchX(Number(hint[2]) as Notch), 0.09, 0.6);
      placeMark();
      screen.draw(state, time);
      waves();
    },
    pick(ray) {
      const hit = ray.intersectObjects(targets, true)[0];
      let node: THREE.Object3D | null = hit?.object ?? null;
      while (node && !node.userData.pick) node = node.parent;
      return (node?.userData.pick as WavePick | undefined) ?? null;
    },
    railAt: (ray) => (ray.ray.intersectPlane(plane, point) ? point.x : null),
    drag(x) {
      dragged = x === null ? null : THREE.MathUtils.clamp(x, notchX(1), notchX(3));
    },
    update(delta) {
      const { position } = receiver.group;
      if (dragged !== null) position.x = dragged;
      else if (Math.abs(goal - position.x) > 0.001)
        position.x = still ? goal : THREE.MathUtils.damp(position.x, goal, 9, delta);
      placeMark();
      if (still || !state.on) return;
      time += delta;
      waves();
      waited += delta;
      if (waited < REDRAW) return;
      waited = 0;
      screen.draw(state, time);
    },
    focus: () => ({
      center: new THREE.Vector3(-0.2, 0.9, -0.3),
      radius: 2.2,
      direction: new THREE.Vector3(0, 0.95, 1),
    }),
  };
}
