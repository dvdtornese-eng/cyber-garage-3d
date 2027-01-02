// La scena del «Contatore»: in fondo il contatore con i quattro apparecchi, davanti la presa multipla
// e a destra le due colonne di consumo.

import * as THREE from 'three';
import { contactShadow, createKit, type Detail } from '../../explorer/kit';
import type { MeterState } from '../../simulation/meter';
import { createLabel } from '../label';
import { createWall } from '../workshop';
import { KETTLE_WH, lampWh, needleAngle, power, requested, type Touch } from './logic';
import {
  APPLIANCES,
  buildColumn,
  buildMeter,
  buildPlug,
  buildStrip,
  createCable,
  PLUG_COLORS,
  type Lit,
} from './objects';

const SOCKETS = [-1.08, -0.36, 0.36, 1.08];
const STRIP_Z = 0.62;
const REST_Z = 0.06;
const PLACES: Record<string, readonly [number, number]> = {
  led: [-2.75, -0.75],
  portatile: [-1.9, -0.6],
  bollitore: [1.75, -0.75],
  forno: [2.85, -0.8],
};
const METER_Z = -1.3;
/** Il contatore si vede da vicino: il doppio di prima sul banco. */
const METER_SCALE = 2;
const COLUMN_HEIGHT = 0.82;
/** Basse e in avanti: dietro si deve vedere il forno. */
const COLUMNS = { z: 1.12, lamp: 2.15, kettle: 2.98 };
/** Per quanto l'ago resta oltre la tacca prima che la levetta scatti, in secondi. */
const TRIP_SECONDS = 0.9;

export interface MeterTexts {
  unit: string;
  watts(n: number): string;
  lamp(state: MeterState): string;
  kettle: string;
}

export interface MeterScene {
  group: THREE.Group;
  set(state: MeterState, highlights: readonly string[]): void;
  update(delta: number): void;
  pick(ray: THREE.Raycaster): Touch | null;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

interface Plug {
  id: string;
  x: number;
  group: THREE.Group;
  shadow: THREE.Mesh;
  cable: ReturnType<typeof createCable>;
  appliance: Lit | null;
  /** 0 posata, 1 nella presa. */
  at: number;
  goal: number;
}

/** `lights`: la scena che contiene le luci, da abbassare quando il contatore stacca. */
export function createMeterScene(
  detail: Detail,
  state: MeterState,
  texts: MeterTexts,
  reducedMotion: boolean,
  lights: THREE.Scene,
): MeterScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3.2);
  const halos = wall.children.filter((node) => (node as THREE.Sprite).isSprite);
  const bench = createKit(1, detail);
  // Il piano di legno e il tappetino di gomma con la sua griglia.
  bench.box([7.8, 0.2, 4.2], 0x6b4a32, [0, -0.17, 0], 'matte', 0.05);
  bench.box([7.2, 0.05, 3.5], 0x3b362e, [0, -0.045, 0.05], 'rubber', 0.02);
  for (let x = -3.3; x <= 3.31; x += 0.55)
    bench.box([0.008, 0.002, 3.3], 0x554e43, [x, -0.018, 0.05], 'matte', 0);
  for (let z = -1.55; z <= 1.7; z += 0.55) bench.box([7, 0.002, 0.008], 0x554e43, [0, -0.018, z], 'matte', 0);
  group.add(wall, bench.build('piano'));

  const targets: THREE.Object3D[] = [];
  const touchable = (node: THREE.Object3D, pick: Touch) => {
    node.userData.pick = pick;
    targets.push(node);
  };

  const meter = buildMeter(state.limit, texts.unit, detail);
  meter.group.position.z = METER_Z;
  meter.group.scale.setScalar(METER_SCALE);
  group.add(meter.group);
  targets.push(meter.lever);
  const readout = createLabel(0.98, 0.25, '#ffcf7a', '#1b1610');
  readout.mesh.position.set(meter.dial.x * METER_SCALE, 0.43 * METER_SCALE, METER_Z + 0.2 * METER_SCALE);
  readout.mesh.scale.setScalar(METER_SCALE);
  group.add(readout.mesh);

  const strip = buildStrip(SOCKETS, 2.95, detail);
  strip.position.z = STRIP_Z;
  group.add(strip);
  // Il cavo della presa multipla esce dal banco.
  const main = createCable(0.055, 0x2a2722);
  main.curve.v0.set(-1.55, 0.1, STRIP_Z);
  main.curve.v1.set(-2.5, -0.01, STRIP_Z);
  main.curve.v2.set(-2.4, 0.05, 1.75);
  main.curve.v3.set(-3.95, 0.02, 1.55);
  main.redraw();
  group.add(main.mesh);

  const plugs: Plug[] = state.appliances.slice(0, SOCKETS.length).map((item, i) => {
    const x = SOCKETS[i]!;
    const color = PLUG_COLORS[item.id] ?? 0x8d9095;
    const appliance = APPLIANCES[item.id]?.(detail) ?? null;
    const place = PLACES[item.id] ?? [x * 2, -0.8];
    if (appliance) {
      appliance.group.position.set(place[0], -0.02, place[1]);
      touchable(appliance.group, { plug: item.id });
      group.add(appliance.group);
    }
    const plug = buildPlug(color, detail);
    // Un bersaglio più largo della spina, per il dito.
    const reach = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.5, 0.62),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    reach.position.y = 0.1;
    plug.add(reach);
    touchable(plug, { plug: item.id });
    const cable = createCable(0.032, color);
    if (appliance) cable.curve.v0.copy(appliance.outlet).add(appliance.group.position);
    else cable.curve.v0.set(place[0], 0.05, place[1]);
    // Il bordino del colore della spina.
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.05, 0.05),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4 }),
    );
    tag.position.set(x, 0.02, STRIP_Z + 0.75);
    const shadow = contactShadow(0.6, 0.65);
    shadow.position.set(x, -0.015, REST_Z - 0.1);
    group.add(plug, shadow, cable.mesh, tag);
    const at = state.plugged.includes(item.id) ? 1 : 0;
    return { id: item.id, x, group: plug, shadow, cable, appliance, at, goal: at };
  });
  // Il cavo di una spina già inserita va disegnato subito: prima si muove solo quando la spina si sposta.
  for (const plug of plugs) placePlug(plug);

  const columns = {
    lamp: buildColumn(0xffb52e, COLUMN_HEIGHT, detail),
    kettle: buildColumn(0xd8322a, COLUMN_HEIGHT, detail),
  };
  const columnLabels = { lamp: createLabel(0.78, 0.44), kettle: createLabel(0.78, 0.44) };
  for (const key of ['lamp', 'kettle'] as const) {
    columns[key].group.position.set(COLUMNS[key], -0.02, COLUMNS.z);
    columnLabels[key].mesh.position.set(COLUMNS[key], 0.14, COLUMNS.z + 0.5);
    columnLabels[key].mesh.rotation.x = -1;
    group.add(columns[key].group, columnLabels[key].mesh);
  }
  touchable(columns.lamp.group, { column: 'lamp' });
  columnLabels.kettle.write(texts.kettle);
  columns.kettle.liquid.scale.y = COLUMN_HEIGHT;

  // Gli anelli che indicano ciò di cui parla la dimostrazione.
  const rings = Array.from({ length: 2 }, () => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.33, 0.025, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xfa9f0b, toneMapped: false }),
    );
    ring.raycast = () => {};
    ring.visible = false;
    group.add(ring);
    return ring;
  });

  const dimmable: { light: THREE.Light; full: number }[] = [];
  lights.traverse((node) => {
    if ((node as THREE.Light).isLight)
      dimmable.push({ light: node as THREE.Light, full: (node as THREE.Light).intensity });
  });
  const environment = lights.environmentIntensity;

  let shown: MeterState = state;
  /** Secondi che mancano allo scatto della levetta. */
  let trip = 0;
  let needle = needleAngle(power(state));
  let leverAt = state.tripped ? 1 : 0;
  let column = (COLUMN_HEIGHT * lampWh(state)) / KETTLE_WH;

  function placePlug(plug: Plug): void {
    const t = plug.at * plug.at * (3 - 2 * plug.at);
    const node = plug.group;
    // Posata è coricata con gli spinotti in avanti; nella presa è in piedi.
    node.rotation.x = (-Math.PI / 2) * (1 - t);
    node.position.set(
      plug.x,
      0.2 * (1 - t) + 0.235 * t + Math.sin(Math.PI * t) * 0.45,
      REST_Z + (STRIP_Z - REST_Z) * t,
    );
    plug.shadow.visible = t < 0.15;
    const { v0, v1, v2, v3 } = plug.cable.curve;
    const sin = Math.sin(node.rotation.x);
    const cos = Math.cos(node.rotation.x);
    // Il cavo esce dalla ghiera, in cima alla spina.
    v3.set(plug.x, node.position.y + 0.27 * cos, node.position.z + 0.27 * sin);
    v2.set(plug.x, Math.max(0.03, v3.y + 0.55 * cos - 0.15), v3.z + 0.55 * sin - 0.15 * t);
    v1.set(v0.x * 0.7 + plug.x * 0.3, 0.0, v0.z + 0.55);
    plug.cable.redraw();
  }

  /** Luci, spie e apparecchi, secondo la corrente che c'è. */
  function light(): void {
    const live = !shown.tripped || trip > 0;
    for (const plug of plugs) plug.appliance?.set(live && plug.at === 1 && shown.plugged.includes(plug.id));
    meter.pilot.emissiveIntensity = live ? 2 : 0;
    readout.write(texts.watts(live ? requested(shown) : 0));
    for (const { light: lamp, full } of dimmable) lamp.intensity = full * (live ? 1 : 0.32);
    lights.environmentIntensity = environment * (live ? 1 : 0.4);
    for (const halo of halos) halo.visible = live;
  }

  /** Porta ogni cosa che si muove verso dove deve stare. */
  function move(delta: number): void {
    for (const plug of plugs) plug.appliance?.animate?.(delta);
    let changed = false;
    for (const plug of plugs) {
      if (plug.at === plug.goal) continue;
      plug.at = reducedMotion
        ? plug.goal
        : THREE.MathUtils.clamp(plug.at + Math.sign(plug.goal - plug.at) * delta * 2.6, 0, 1);
      placePlug(plug);
      if (plug.at === plug.goal) changed = true;
    }
    if (trip > 0) {
      trip = Math.max(0, trip - delta);
      if (trip === 0) changed = true;
    }
    const live = !shown.tripped || trip > 0;
    const k = reducedMotion ? 1 : 1 - Math.exp(-delta * 9);
    needle += (needleAngle(live ? requested(shown) : 0) - needle) * k;
    meter.needle.rotation.z = needle;
    leverAt += ((live ? 0 : 1) - leverAt) * (reducedMotion ? 1 : 1 - Math.exp(-delta * 22));
    // In su c'è corrente, in giù è scattata.
    meter.lever.rotation.x = -0.6 + 1.2 * leverAt;
    column += ((COLUMN_HEIGHT * lampWh(shown)) / KETTLE_WH - column) * k;
    columns.lamp.liquid.scale.y = column;
    if (changed) light();
  }

  plugs.forEach(placePlug);

  return {
    group,
    set(now, highlights) {
      const tripping = now.tripped && !shown.tripped;
      shown = now;
      trip = tripping && !reducedMotion ? TRIP_SECONDS : now.tripped ? trip : 0;
      for (const plug of plugs) {
        plug.goal = now.plugged.includes(plug.id) ? 1 : 0;
        if (reducedMotion && plug.at !== plug.goal) {
          plug.at = plug.goal;
          placePlug(plug);
        }
      }
      columnLabels.lamp.write(texts.lamp(now));
      const equal = lampWh(now) === KETTLE_WH;
      for (const key of ['lamp', 'kettle'] as const) {
        const wh = key === 'lamp' ? lampWh(now) : KETTLE_WH;
        columns[key].level.position.y = 0.18 + (COLUMN_HEIGHT * wh) / KETTLE_WH;
        columns[key].level.visible = equal;
      }
      light();
      move(0);
      if (reducedMotion) move(1);

      let used = 0;
      for (const id of highlights) {
        const ring = rings[used];
        if (!ring) break;
        const plug = plugs.find((p) => id === `plug-${p.id}` || id === `unplug-${p.id}`);
        if (plug) {
          ring.position.set(plug.x, 0.27, STRIP_Z);
          ring.rotation.set(Math.PI / 2, 0, 0);
        } else if (id === 'reset') {
          ring.position.set(0.72 * METER_SCALE, 1.12 * METER_SCALE, METER_Z + 0.5 * METER_SCALE);
          ring.rotation.set(0, 0, 0);
        } else if (id.startsWith('hours-')) {
          ring.position.set(COLUMNS.lamp, 0.16, COLUMNS.z);
          ring.rotation.set(Math.PI / 2, 0, 0);
        } else continue;
        ring.visible = true;
        used++;
      }
      for (; used < rings.length; used++) rings[used]!.visible = false;
    },
    update: move,
    pick(ray) {
      const hit = ray.intersectObjects(targets, true)[0];
      let node: THREE.Object3D | null = hit?.object ?? null;
      while (node && !node.userData.pick) node = node.parent;
      return (node?.userData.pick as Touch | undefined) ?? null;
    },
    focus: () => ({
      center: new THREE.Vector3(0.05, 1.2, -0.5),
      radius: 2.5,
      direction: new THREE.Vector3(0, 0.5, 1),
    }),
  };
}
