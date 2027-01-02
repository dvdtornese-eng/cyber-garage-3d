// La scena delle onde: mette insieme gli oggetti, li muove secondo lo stato e dice che cosa si tocca.

import * as THREE from 'three';
import type { Detail } from '../../explorer/kit';
import { lit, type WaveState } from '../../simulation/wave';
import { createWall } from '../workshop';
import { notchX, ORIGIN_X, SQUARE, wavelength, type Notch, type WavePick } from './logic';
import { ANTENNA, BOX, createMonitor, createRail, createReceiver, createTransmitter, DECK } from './props';
import { createScreen, SPEED } from './screen';

/** Le due scatole, più grandi di prima: si vedono dal banco. */
const BENCH_SCALE = 1.35;
/** I punti della l'onda che viaggia nell'aria dall'antenna al ricevitore. */
const WAVE_POINTS = 120;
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
  transmitter.group.scale.setScalar(BENCH_SCALE);
  const receiver = createReceiver(detail, {
    name: text('bench.wave.receiver'),
    tune: text('bench.wave.plate.tune'),
  });
  receiver.group.position.set(notchX(initial.distance as Notch), DECK, 0);
  receiver.group.scale.setScalar(BENCH_SCALE);

  // L'onda che viaggia dall'antenna al ricevitore: punti di luce su una sinusoide, senza creare niente a ogni quadro.
  const waveBuffer = new Float32Array(WAVE_POINTS * 3);
  const waveGeometry = new THREE.BufferGeometry();
  waveGeometry.setAttribute('position', new THREE.BufferAttribute(waveBuffer, 3));
  const waveMaterial = new THREE.PointsMaterial({
    color: 0xffc45a,
    size: 0.12,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const wave = new THREE.Points(waveGeometry, waveMaterial);
  wave.raycast = () => {};
  wave.frustumCulled = false;

  // Il segno di ciò che la dimostrazione indica.
  const mark = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.022, 8, 40).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false }),
  );
  mark.raycast = () => {};
  mark.visible = false;
  group.add(wall, monitor, rail.group, transmitter.group, receiver.group, mark, wave);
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

  /** L'onda: dalla punta dell'antenna alla punta del ricevitore, che scorre con il tempo. */
  function waves(): void {
    const spacing = wavelength(state.freq) * SQUARE;
    const k = (2 * Math.PI) / spacing;
    const x0 = ORIGIN_X;
    const x1 = receiver.group.position.x;
    const y0 = DECK + (BOX.height + ANTENNA) * BENCH_SCALE;
    const height = (0.1 + state.amp * 0.08) * BENCH_SCALE;
    const phase = still ? 0 : k * time * SPEED * SQUARE;
    for (let i = 0; i < WAVE_POINTS; i++) {
      const u = i / (WAVE_POINTS - 1);
      const x = x0 + (x1 - x0) * u;
      waveBuffer[i * 3] = x;
      waveBuffer[i * 3 + 1] = y0 + height * Math.sin(Math.PI * u) * Math.sin(k * (x - x0) - phase);
      waveBuffer[i * 3 + 2] = 0;
    }
    waveGeometry.attributes.position!.needsUpdate = true;
    waveMaterial.opacity = 0.75 + state.amp * 0.08;
    wave.visible = state.on;
  }

  function placeMark(): void {
    const { x } = receiver.group.position;
    const top = DECK + (BOX.height + 0.03) * BENCH_SCALE;
    if (marked === 'power') mark.position.set(ORIGIN_X + 0.16 * BENCH_SCALE, top, 0.33 * BENCH_SCALE);
    else if (marked === 'freq') mark.position.set(ORIGIN_X - 0.23 * BENCH_SCALE, top, 0);
    else if (marked === 'amp') mark.position.set(ORIGIN_X + 0.23 * BENCH_SCALE, top, 0);
    else if (marked === 'tune') mark.position.set(x, top, 0.17 * BENCH_SCALE);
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
