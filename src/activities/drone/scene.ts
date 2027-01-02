// La scena del drone: il banco da lavoro (pezzi, eliche, controlli) e il campo di volo al chiuso.

import * as THREE from 'three';
import type { ModelInstance } from '../../contracts';
import { contactShadow, createKit, softDisc, type Detail } from '../../explorer/kit';
import {
  CORNERS,
  GATE,
  HOME,
  NEEDS,
  PAD,
  PYLON,
  SIZE,
  execute,
  fly,
  type Corner,
  type DroneState,
  type Flight,
  type Spin,
} from '../../simulation/drone-build';
import { createWall, weather } from '../workshop';

const LIME = 0x9fe31c;
const ORANGE = 0xe8820c;
const DARK = 0x26221d;
const STEEL = 0xb9bec4;
const BLACK = 0x14120f;
const YELLOW = 0xf2b41e;
const RED = 0xd3261c;

/** Ingrandimento del drone sul banco e nel campo (dove un riquadro è lungo 1). */
const BENCH = 8;
const FIELD = 2.6;
const HEIGHT = 0.9;
/** Quanto si allontanano i pezzi quando si separano. */
const SPREAD = 1.5;

export const NAMES: Record<Corner, string> = {
  fl: 'front-left',
  fr: 'front-right',
  rl: 'rear-left',
  rr: 'rear-right',
};

export type Mode = 'bench' | 'field';

export interface DroneView {
  state: DroneState;
  mode: Mode;
  /** Pezzi separati, per riconoscerli. */
  open: boolean;
  /** Le frecce del verso sui motori. */
  arrows: boolean;
  /** La rotta in programma: il drone aspetta sulla piazzola di partenza. */
  programming: boolean;
  highlights: readonly string[];
  /** L'elica sbagliata va trovata: niente cerchio rosso. */
  blind?: boolean;
}

export interface DroneScene {
  group: THREE.Group;
  set(view: DroneView): void;
  animate(delta: number): void;
  /** Porta subito il drone dove stava andando. Vero se era ancora in viaggio. */
  finish(): boolean;
  pick(ray: THREE.Raycaster): { part?: string; corner?: Corner };
  /** Sfera da inquadrare. */
  focus(mode: Mode, open: boolean): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

/** Centro del riquadro: l'est è a sinistra di chi guarda da dietro il drone rivolto a nord. */
const cell = (x: number, z: number) => new THREE.Vector3(2 - x, 0, 2 - z);

function label(text: string, color: string, size: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = color;
  pen.font = '900 96px system-ui, sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, 64, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  // Si legge guardando verso nord.
  mesh.rotation.set(-Math.PI / 2, 0, Math.PI);
  return mesh;
}

function benchFixtures(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  // Chiaro, così i pezzi neri si vedono.
  kit.box([7.4, 0.12, 4.2], 0xa9b5ac, [0.35, -0.06, 0], 'rubber', 0.05);
  for (let x = -3; x <= 3.7; x += 0.5) kit.box([0.012, 0.004, 3.8], 0x718078, [x, 0.001, 0], 'matte', 0);
  for (let z = -1.75; z <= 1.8; z += 0.5)
    kit.box([6.9, 0.004, 0.012], 0x718078, [0.35, 0.001, z], 'matte', 0);
  const built = kit.build('banco-drone');
  weather(built);
  const wall = createWall(detail);
  wall.rotation.y = Math.PI;
  wall.position.set(0, -0.3, 2.9);
  // La lampada da banco, sopra il drone.
  const lamp = new THREE.PointLight(0xfff1dd, 5, 7, 1.6);
  lamp.position.set(0.3, 2.2, -0.9);
  built.add(wall, lamp);
  return built;
}

function fieldFixtures(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([6.4, 0.1, 6.4], 0x1f262b, [0, -0.08, 0], 'rubber', 0.02);
  for (let x = 0; x < SIZE; x++)
    for (let z = 0; z < SIZE; z++)
      kit.box([0.96, 0.04, 0.96], (x + z) % 2 ? 0x38464d : 0x425259, [2 - x, -0.02, 2 - z], 'rubber', 0.015);
  // Rete di protezione: pali e fili.
  for (const x of [-2.8, 2.8])
    for (const z of [-2.8, 0, 2.8]) kit.cylinder(0.05, 1.9, DARK, [x, 0.93, z], 'brushed', 12);
  for (const y of [0.3, 0.75, 1.2, 1.65]) {
    kit.box([5.6, 0.012, 0.012], STEEL, [0, y, 2.8], 'metal', 0);
    for (const x of [-2.8, 2.8]) kit.box([0.012, 0.012, 5.6], STEEL, [x, y, 0], 'metal', 0);
  }
  for (let x = -2.8; x <= 2.81; x += 0.4) kit.box([0.012, 1.7, 0.012], STEEL, [x, 0.85, 2.8], 'metal', 0);
  // Le due piazzole.
  const home = cell(HOME.x, HOME.z);
  kit.cylinder(0.42, 0.02, ORANGE, [home.x, 0.01, home.z], 'matte', 40);
  const pad = cell(PAD.x, PAD.z);
  kit.cylinder(0.42, 0.02, LIME, [pad.x, 0.01, pad.z], 'matte', 40);
  // Anello da attraversare, sui suoi due pali.
  const gate = cell(GATE.x, GATE.z);
  kit.add(new THREE.TorusGeometry(0.44, 0.055, 12, 48), ORANGE, [gate.x, HEIGHT + 0.05, gate.z], 'gloss');
  for (const side of [-0.44, 0.44]) {
    kit.cylinder(0.035, HEIGHT, DARK, [gate.x + side, HEIGHT / 2, gate.z], 'brushed', 10);
    kit.box([0.14, 0.04, 0.34], DARK, [gate.x + side, 0.02, gate.z], 'brushed', 0.01);
  }
  // Pilone imbottito a fasce.
  const pylon = cell(PYLON.x, PYLON.z);
  for (let i = 0; i < 6; i++)
    kit.cylinder(0.2, 0.25, i % 2 ? BLACK : YELLOW, [pylon.x, 0.125 + i * 0.25, pylon.z], 'matte', 24);
  kit.cylinder(0.3, 0.06, DARK, [pylon.x, 0.03, pylon.z], 'brushed', 24);
  const built = kit.build('campo');
  const h = label('H', '#1b1712', 0.6);
  h.position.set(home.x, 0.025, home.z);
  const b = label('B', '#1b1712', 0.6);
  b.position.set(pad.x, 0.025, pad.z);
  const north = label('N', '#e9f6d0', 0.55);
  north.position.set(0, 0.0, 2.75);
  north.position.y = 0.005;
  built.add(h, b, north);
  return built;
}

/** Freccia ad arco sul motore: antioraria vista dall'alto, specchiata per il verso orario. */
function arrow(spin: Spin, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 8, 40, Math.PI * 1.4), material);
  arc.rotation.x = -Math.PI / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.2, 14), material);
  const end = Math.PI * 1.4;
  tip.position.set(0.34 * Math.cos(end), 0, -0.34 * Math.sin(end));
  tip.rotation.set(-Math.PI / 2, 0, 0);
  tip.rotation.order = 'YXZ';
  tip.rotation.y = end;
  group.add(arc, tip);
  if (spin === 'cw') group.scale.x = -1;
  return group;
}

export function createDroneScene(
  detail: Detail,
  drone: ModelInstance,
  person: ModelInstance,
  reducedMotion: boolean,
): DroneScene {
  const group = new THREE.Group();
  const bench = benchFixtures(detail);
  const field = fieldFixtures(detail);
  group.add(bench, field);

  // Il modello: fermo nel suo contenitore, che si ingrandisce, gira e vola.
  const body = drone.root;
  const craft = new THREE.Group();
  craft.add(body);
  group.add(craft);
  const node = (name: string) => body.getObjectByName(name)!;
  body.traverse((child) => {
    if (child instanceof THREE.Mesh) child.castShadow = child.receiveShadow = true;
  });
  const floor = new THREE.Box3().setFromObject(node('frame')).min.y;
  body.position.y = -floor;
  const homes = new Map<THREE.Object3D, THREE.Vector3>();
  for (const child of body.children) if (child.userData.explode) homes.set(child, child.position.clone());
  const radio = node('radio');

  // Le eliche: per ogni motore una di ogni verso, si mostra quella montata.
  const model: Record<Spin, THREE.Object3D> = {
    cw: node('propeller-front-left'),
    ccw: node('propeller-front-right'),
  };
  const originals = CORNERS.map((corner) => node(`propeller-${NAMES[corner]}`));
  const blades = Object.fromEntries(
    CORNERS.map((corner, i) => {
      const at = originals[i]!.position;
      const pair = Object.fromEntries(
        (['cw', 'ccw'] as const).map((spin) => {
          const blade = model[spin].clone();
          blade.position.copy(at);
          blade.visible = false;
          body.add(blade);
          return [spin, blade];
        }),
      ) as Record<Spin, THREE.Object3D>;
      return [corner, pair];
    }),
  ) as Record<Corner, Record<Spin, THREE.Object3D>>;
  originals.forEach((original) => (original.visible = false));

  const glow = (color: number) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const white = glow(0xf1ffd6);
  const red = glow(RED);
  const arrows = CORNERS.map((corner) => {
    const mark = arrow(NEEDS[corner], white);
    group.add(mark);
    const wrong = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 48).rotateX(Math.PI / 2), red);
    group.add(wrong);
    return { corner, mark, wrong };
  });

  // Il segno di ciò che si indica: anelli che si vedono anche attraverso i pezzi.
  const lime = new THREE.MeshBasicMaterial({
    color: LIME,
    toneMapped: false,
    depthTest: false,
    transparent: true,
  });
  const rings = Array.from({ length: 4 }, () => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 40).rotateX(Math.PI / 2), lime);
    ring.renderOrder = 6;
    ring.visible = false;
    group.add(ring);
    return ring;
  });
  /** A che punto è il battito degli anelli. */
  let beat = 0;
  const chains = new THREE.Group();
  group.add(chains);
  const lines = { signal: glow(LIME), power: glow(ORANGE) };

  const power = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softDisc(LIME), depthTest: false, transparent: true, toneMapped: false }),
  );
  power.scale.setScalar(0.5);
  power.renderOrder = 5;
  group.add(power);
  const flash = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(0xff4a30),
      depthTest: false,
      transparent: true,
      toneMapped: false,
    }),
  );
  flash.scale.setScalar(1.3);
  flash.renderOrder = 7;
  flash.visible = false;
  group.add(flash);
  const under = contactShadow(0.8, 0.8, 0.004, 0.45);
  group.add(under);

  // La persona sul tappeto di volo: esce quando si controlla il campo.
  const guest = person.root;
  field.add(guest);
  const mixer = new THREE.AnimationMixer(guest);
  const clip = (name: string) => {
    const found = person.animations.find((animation) => animation.name === name);
    return found ? mixer.clipAction(found) : null;
  };
  const idle = clip('idle');
  const walk = clip('walk');
  const start = cell(3, 2);
  const away = new THREE.Vector3(-3.6, 0, start.z - 0.4);
  guest.position.copy(start);
  guest.rotation.y = 0.4;
  idle?.play();
  mixer.update(0);

  let view: DroneView | null = null;
  /** Dove sta il drone adesso e dove deve andare. */
  const pose: Flight = { x: HOME.x, z: HOME.z, alt: 0, heading: 0 };
  let queue: Flight[] = [];
  let bump: { at: Flight; to: THREE.Vector3; time: number } | null = null;
  let drawn = '';
  let ran = false;
  let open = 0;
  const heading = new THREE.Vector3();
  let chained: string | null = null;

  const worldOf = (part: string, out: THREE.Vector3) => node(part).getWorldPosition(out);
  const partNode = (part: string) => (part === 'motor' || part === 'esc' ? `${part}-front-left` : part);

  function drawChains(state: DroneState): void {
    const key = view!.open ? `${state.signal}/${state.power}` : '';
    if (key === chained) return;
    chained = key;
    for (const child of chains.children) (child as THREE.Mesh).geometry.dispose();
    chains.clear();
    if (!view!.open || open !== 1) return;
    body.updateWorldMatrix(true, true);
    for (const [names, count, material] of [
      [['radio', 'receiver', 'flight-controller', 'esc', 'motor'], state.signal, lines.signal],
      [['battery', 'esc', 'motor'], state.power, lines.power],
    ] as const)
      for (let i = 1; i < count; i++) {
        const a = worldOf(partNode(names[i - 1]!), new THREE.Vector3());
        const b = worldOf(partNode(names[i]!), new THREE.Vector3());
        const middle = a.clone().lerp(b, 0.5);
        middle.y += 0.4;
        const tube = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, middle, b), 24, 0.025, 8);
        chains.add(new THREE.Mesh(tube, material));
      }
  }

  function place(): void {
    if (!view) return;
    const flying = view.mode === 'field';
    for (const [part, home] of homes) {
      const [x, y, z] = part.userData.explode as [number, number, number];
      part.position.set(home.x + x * open * SPREAD, home.y + y * open * SPREAD, home.z + z * open * SPREAD);
    }
    CORNERS.forEach((corner, i) => {
      for (const spin of ['cw', 'ccw'] as const) blades[corner][spin].position.copy(originals[i]!.position);
    });
    if (flying) {
      craft.scale.setScalar(FIELD);
      craft.position.set(2 - pose.x, pose.alt * HEIGHT, 2 - pose.z);
      craft.rotation.y = (-pose.heading * Math.PI) / 2;
    } else {
      craft.scale.setScalar(BENCH);
      craft.position.set(0, open * 0.25, 0);
      craft.rotation.y = 0;
    }
    under.position.set(craft.position.x, 0.006, craft.position.z);
    under.scale.setScalar(flying ? 1 - pose.alt * 0.3 : 2.6);
    craft.updateWorldMatrix(true, true);
    for (const { corner, mark, wrong } of arrows) {
      const motor = worldOf(`motor-${NAMES[corner]}`, mark.position);
      motor.y += 0.22;
      wrong.position.copy(motor);
    }
    worldOf('flight-controller', power.position).y += 0.12;
    power.scale.setScalar(flying ? 0.28 : 0.55);
  }

  /** La coda del volo: un programma appena eseguito si vede riga per riga. */
  function move(state: DroneState, programming: boolean): void {
    const run = state.ran ? execute(state.program) : null;
    const target: Flight =
      programming && !state.ran
        ? { ...HOME, alt: 0, heading: 0 }
        : { x: state.x, z: state.z, alt: state.alt, heading: state.heading };
    const key = JSON.stringify([target, state.ran, state.program]);
    if (key === drawn) return;
    drawn = key;
    flash.visible = false;
    bump = null;
    queue = [target];
    if (run) {
      const crash = run.failedAt >= 0 ? crashPoint(run.path.at(-1)!, state.program[run.failedAt]!) : null;
      if (crash && !ran) bump = { at: run.path.at(-1)!, to: crash, time: 0 };
      if (!ran && !reducedMotion) {
        Object.assign(pose, run.path[0]);
        queue = [...run.path.slice(1)];
        if (queue.length === 0) queue = [target];
      }
      if (crash) {
        flash.position.copy(crash).setY(Math.max(0.3, run.path.at(-1)!.alt * HEIGHT));
        flash.visible = true;
      }
    }
    ran = state.ran;
    if (reducedMotion) {
      Object.assign(pose, target);
      queue = [];
      bump = null;
    }
  }

  /** Il punto, fra due riquadri, contro cui la riga del programma ha fatto fermare il drone. */
  function crashPoint(at: Flight, command: string): THREE.Vector3 | null {
    if (command !== 'forward' || !at.alt) return null;
    const problem = fly(at, command).problem;
    if (!problem) return null;
    const ahead = fly({ x: 2, z: 2, alt: 1, heading: at.heading }, 'forward').at;
    const step = new THREE.Vector3(2 - ahead.x, 0, 2 - ahead.z);
    return cell(at.x, at.z).addScaledVector(step, 0.7);
  }

  const toward = (from: number, to: number, step: number) =>
    from + Math.sign(to - from) * Math.min(step, Math.abs(to - from));

  return {
    group,
    set(next) {
      const moved = view?.mode !== next.mode;
      view = next;
      const { state } = next;
      const flying = next.mode === 'field';
      bench.visible = !flying;
      field.visible = flying;
      radio.visible = !flying;
      if (reducedMotion || moved) open = next.open ? 1 : 0;
      if (flying) move(state, next.programming);
      for (const corner of CORNERS)
        for (const spin of ['cw', 'ccw'] as const)
          blades[corner][spin].visible = state.props[corner] === spin;
      for (const { corner, mark, wrong } of arrows) {
        mark.visible = next.arrows && !flying;
        wrong.visible =
          !next.blind && !flying && state.props[corner] !== '' && state.props[corner] !== NEEDS[corner];
      }
      power.visible = state.battery;
      if (state.field) {
        if (reducedMotion || moved) guest.position.copy(away);
      } else guest.position.copy(start);
      place();
      // Ciò che si indica: pezzi e motori.
      const marked = next.highlights.flatMap((id) => {
        if (id.startsWith('corner-')) return [`motor-${NAMES[id.slice(7) as Corner]}`];
        if (id === 'part-motor') return CORNERS.map((c) => `motor-${NAMES[c]}`);
        if (id === 'part-esc') return CORNERS.map((c) => `esc-${NAMES[c]}`);
        return id.startsWith('part-') ? [id.slice(5)] : [];
      });
      rings.forEach((ring, i) => {
        const name = marked[i];
        ring.visible = !flying && name !== undefined;
        if (ring.visible) worldOf(name!, ring.position);
        ring.userData.size = name === 'radio' || name === 'frame' ? 2.4 : 1;
        ring.scale.setScalar(ring.userData.size as number);
      });
      chained = null;
      drawChains(state);
    },
    finish() {
      const last = queue.at(-1);
      if (!last && !(bump && bump.time < 1)) return false;
      if (last) Object.assign(pose, last);
      queue = [];
      if (bump) bump.time = 1;
      place();
      return true;
    },
    animate(delta) {
      if (!view) return;
      if (!reducedMotion) {
        beat = (beat + delta * 5) % (Math.PI * 2);
        const pulse = 1 + Math.sin(beat) * 0.16;
        for (const ring of rings)
          if (ring.visible) ring.scale.setScalar((ring.userData.size as number) * pulse);
      }
      const { state, mode } = view;
      const flying = mode === 'field';
      const goalOpen = view.open ? 1 : 0;
      let changed = false;
      if (open !== goalOpen) {
        open = toward(open, goalOpen, delta * 1.6);
        changed = true;
      }
      // Le eliche girano in volo; al banco, a eliche tolte, la prova dei motori fa girare le frecce.
      if (flying && pose.alt > 0 && !reducedMotion)
        for (const corner of CORNERS) {
          const spin = state.props[corner];
          if (spin) blades[corner][spin].rotation.y += (spin === 'cw' ? -1 : 1) * delta * 28;
        }
      if (!flying && state.motors && state.battery && !reducedMotion)
        for (const { corner, mark } of arrows)
          mark.rotation.y += (NEEDS[corner] === 'cw' ? -1 : 1) * delta * 7;
      if (flying) {
        mixer.update(delta);
        if (state.field && guest.position.distanceTo(away) > 0.05) {
          idle?.stop();
          walk?.play();
          const far = guest.position.distanceTo(away);
          heading.copy(away).sub(guest.position).normalize();
          guest.rotation.y = Math.atan2(heading.x, heading.z);
          guest.position.addScaledVector(heading, Math.min(delta * 1.4, far));
        } else if (walk?.isRunning()) {
          walk.stop();
          idle?.play();
        }
        const goal = queue[0];
        if (goal) {
          // Il verso più corto per girare.
          const turn = ((goal.heading - pose.heading + 6) % 4) - 2;
          pose.heading += Math.sign(turn) * Math.min(delta * 3, Math.abs(turn));
          pose.x = toward(pose.x, goal.x, delta * 1.6);
          pose.z = toward(pose.z, goal.z, delta * 1.6);
          pose.alt = toward(pose.alt, goal.alt, delta * 1.8);
          if (Math.abs(turn) < 0.001 && pose.x === goal.x && pose.z === goal.z && pose.alt === goal.alt) {
            pose.heading = goal.heading;
            queue.shift();
          }
          changed = true;
        } else if (bump && bump.time < 1) {
          // Si avvicina all'ostacolo e torna indietro.
          bump.time = Math.min(1, bump.time + delta * 1.5);
          const at = heading.set(2 - bump.at.x, 0, 2 - bump.at.z);
          at.lerp(bump.to, Math.sin(bump.time * Math.PI) * 0.7);
          place();
          craft.position.x = at.x;
          craft.position.z = at.z;
          return;
        }
      }
      if (changed) {
        place();
        // Le linee si tirano quando i pezzi sono arrivati.
        if (!flying && open === goalOpen) {
          chained = null;
          drawChains(state);
        }
      }
    },
    pick(ray) {
      const hit = ray.intersectObject(craft, true).find(({ object }) => {
        for (let at: THREE.Object3D | null = object; at && at !== craft; at = at.parent)
          if (!at.visible) return false;
        return true;
      });
      if (!hit || view?.mode === 'field') return {};
      let part: THREE.Object3D = hit.object;
      while (part.parent && part.parent !== body) part = part.parent;
      // Il motore più vicino al punto toccato.
      const corner = [...CORNERS]
        .map((c) => ({ c, far: worldOf(`motor-${NAMES[c]}`, new THREE.Vector3()).distanceTo(hit.point) }))
        .sort((a, b) => a.far - b.far)[0]!;
      const name = part.name.replace(/-(front|rear)-(left|right)$/, '').replace(/^radio-.*/, 'radio');
      return {
        part: name === 'propeller' ? 'motor' : name,
        ...(corner.far < 0.7 && { corner: corner.c }),
      };
    },
    focus(mode, wide) {
      return mode === 'field'
        ? {
            center: new THREE.Vector3(0, 0.35, 0),
            radius: 3.5,
            direction: new THREE.Vector3(0.12, 0.95, -1),
          }
        : {
            center: new THREE.Vector3(wide ? 0.85 : 0.35, wide ? 0.7 : 0.3, 0),
            radius: wide ? 2.2 : 1.5,
            direction: new THREE.Vector3(0.18, 0.8, -1),
          };
    },
  };
}
