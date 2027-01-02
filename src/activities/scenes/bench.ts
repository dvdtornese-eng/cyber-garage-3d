// Il banco di lavoro in 3D. Riceve lo stato, lo anima e traduce mouse e tastiera in richieste al pannello.

import * as THREE from 'three';
import { disposeTree } from '../../rendering/dispose';
import { compactScreen } from '../bench';
import {
  currentPath,
  distanceTo,
  FINGER_HOLE,
  FINGER_REACH,
  snapToMarked,
  halfRow,
  moveCursor,
  partnerOf,
  picksFor,
  SWITCH,
  TERMINALS,
  terminalPoint,
  TOP,
} from './layout';
import {
  createBreadboard,
  createLed,
  createResistor,
  createSource,
  createWire,
  replace,
  WIRE_COLORS,
  wireCurve,
  type LedPiece,
} from './pieces';
import { BOARD_SIZE } from './breadboard';
import { flowDots, frame, nodeStrip, ring } from './marks';
import { lower } from './surfaces';
import { CELL, createTray } from './tray';
import type { BenchIntents, BenchState, Brightness, Picking, Terminal, Tool } from './types';

const GLOW: Record<Brightness, number> = { off: 0, dim: 0.3, on: 1 };
const DROP = 0.55;
const DOTS = 30;

/** Pezzi sul vassoio, davanti alla breadboard. */
const TRAY: readonly { tool: Tool; ohms?: number; x: number; labelKey: string }[] = [
  { tool: 'led', x: -2.7, labelKey: 'led.tool.led' },
  { tool: 'resistor', ohms: 10, x: -1.35, labelKey: 'led.ohms.10' },
  { tool: 'resistor', ohms: 330, x: 0, labelKey: 'led.ohms.330' },
  { tool: 'resistor', ohms: 10000, x: 1.35, labelKey: 'led.ohms.10000' },
  { tool: 'red', x: 2.7, labelKey: 'led.tool.red' },
  { tool: 'black', x: 4.05, labelKey: 'led.tool.black' },
];
const TRAY_Z = 3.75;

type Hit = { type: 'terminal'; terminal: Terminal } | { type: 'switch' } | { type: 'tray'; index: number };

export interface BenchView {
  group: THREE.Group;
  /** Sfera da inquadrare. */
  bounds: THREE.Sphere;
  setState(state: BenchState, brightness: Brightness, highlights: readonly string[], picking: Picking): void;
  /** false quando il banco è nascosto: non risponde a mouse e tastiera. */
  setActive(on: boolean): void;
  update(delta: number): void;
  dispose(): void;
}

export interface BenchOptions {
  /** La zona 3D che riceve mouse e tastiera. */
  element: HTMLElement;
  /** Il canvas su cui si disegna: serve a convertire il puntatore. */
  viewport: HTMLElement;
  camera: THREE.Camera;
  intents: BenchIntents;
  reducedMotion: boolean;
  text(key: string): string;
  /** Sospende la rotazione della camera mentre si trascina un pezzo. */
  holdCamera(hold: boolean): void;
}

interface Slot {
  key: string;
  object: THREE.Object3D | null;
  age: number;
}

export function createBench(options: BenchOptions): BenchView {
  const { element, viewport, camera, intents, reducedMotion } = options;
  const group = new THREE.Group();
  const breadboard = createBreadboard();
  const source = createSource();
  const placed = new THREE.Group();
  const marks = new THREE.Group();
  group.add(breadboard, source.group, placed, marks);

  // ---- vassoio ----
  const organiser = createTray(
    TRAY.map((item) => ({ ...item, label: options.text(item.labelKey) })),
    TRAY_Z,
  );
  const tray = organiser.group;
  group.add(tray);

  // ---- anelli, mezza riga, cursore ----
  const hoverRing = ring(0xffffff, 0.18);
  const cursorRing = ring(0x22c8ff, 0.24);
  const firstRing = ring(0xffb020, 0.24);
  const strip = nodeStrip(0x22b8ff);
  group.add(hoverRing, cursorRing, firstRing, strip);
  // Una sola luce per il LED, sempre in scena: così accenderlo non fa ricompilare i materiali.
  const ledLight = new THREE.PointLight(0xff3018, 0, 4.2, 1.5);
  group.add(ledLight);

  const place = (mesh: THREE.Object3D, terminal: Terminal) => {
    const [x, y, z] = terminalPoint(terminal);
    mesh.position.set(x, y + 0.035, z);
    mesh.visible = true;
  };

  function showNode(terminal: Terminal | null): void {
    strip.visible = terminal !== null && !terminal.startsWith('pin-') && breadboard.visible;
    if (!strip.visible) return;
    const row = halfRow(terminal!);
    const [x] = terminalPoint(row[0]!);
    strip.position.set(x, TOP + 0.012, (terminalPoint(row[0]!)[2] + terminalPoint(row[4]!)[2]) / 2);
  }

  // ---- stato ----
  const slots: Record<'led' | 'resistor' | 'red' | 'black', Slot> = {
    led: { key: '', object: null, age: 0 },
    resistor: { key: '', object: null, age: 0 },
    red: { key: '', object: null, age: 0 },
    black: { key: '', object: null, age: 0 },
  };
  let led: LedPiece | null = null;
  let glowNow = 0;
  let glowTarget = 0;
  let state: BenchState | null = null;
  let tool: Tool = 'led';
  let ohms = 330;
  let first: Terminal | null = null;
  let boardAge = DROP;
  let time = 0;
  let marked: THREE.Object3D[] = [];
  // I punti indicati adesso: col dito il tocco ci si aggancia.
  let wanted: Terminal[] = [];
  let flow: THREE.CurvePath<THREE.Vector3> | null = null;
  const dots = flowDots(DOTS);
  group.add(dots);

  function set(
    name: keyof typeof slots,
    value: unknown,
    make: () => THREE.Object3D,
    animate: boolean,
  ): boolean {
    const slot = slots[name];
    const key = value ? JSON.stringify(value) : '';
    if (slot.key === key) return false;
    slot.key = key;
    slot.object = replace(placed, slot.object, value ? make() : null);
    slot.age = animate && !reducedMotion ? 0 : DROP;
    return true;
  }

  function buildFlow(next: BenchState): void {
    const path = currentPath(next);
    flow = null;
    if (!path) return;
    flow = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1]!;
      const to = path[i]!;
      const wired = [next.redWire, next.blackWire].some((w) => w && w.includes(from) && w.includes(to));
      const a = new THREE.Vector3(...terminalPoint(from));
      const b = new THREE.Vector3(...terminalPoint(to));
      flow.add(wired ? wireCurve(from, to) : new THREE.LineCurve3(a.setY(a.y + 0.08), b.setY(b.y + 0.08)));
    }
  }

  function mark(highlights: readonly string[]): void {
    for (const object of marked) {
      group.remove(object);
      disposeTree(object);
    }
    marked = highlights.flatMap((id) => {
      let object: THREE.Group | null = null;
      if (TERMINALS.includes(id)) {
        object = ring(0xffb020, 0.26);
        place(object, id);
        // I fori sono piccoli: il loro anello lampeggia più forte.
        object.userData.swing = 0.3;
      } else if (id === 'power-switch') {
        object = frame(0xffb020, 1.25, 1.05);
        object.position.set(SWITCH.x, 0.36, SWITCH.z);
      } else if (id === 'breadboard') {
        object = frame(0xffb020, BOARD_SIZE.width + 0.3, BOARD_SIZE.depth + 0.14);
        object.position.set(0, 0.04, 0);
      } else {
        const item = TRAY.find((entry) => entry.tool === id && (id !== 'resistor' || entry.ohms === ohms));
        if (item) {
          object = frame(0xffb020, CELL - 0.05, 1.3);
          object.position.set(item.x, 0.36, TRAY_Z - 0.1);
        }
      }
      if (!object) return [];
      object.visible = true;
      group.add(object);
      return [object];
    });
  }

  // ---- anteprima del pezzo ----
  let ghost: THREE.Object3D | null = null;
  let ghostKey = '';

  function setGhost(from: Terminal | null, to: Terminal | null): void {
    const key = from && to && from !== to ? `${tool}|${ohms}|${from}|${to}` : '';
    if (key === ghostKey) return;
    ghostKey = key;
    let next: THREE.Object3D | null = null;
    if (key) {
      if (tool === 'led') next = createLed(from!, to!).group;
      else if (tool === 'resistor') next = createResistor(from!, to!, ohms);
      else next = createWire(from!, to!, WIRE_COLORS[tool]);
      next.traverse((child) => {
        child.castShadow = false;
        if (child.userData.ground !== undefined || child instanceof THREE.Sprite) child.visible = false;
        for (const material of [(child as THREE.Mesh).material].flat()) {
          if (!material) continue;
          material.transparent = true;
          material.opacity = 0.5;
          material.depthWrite = false;
        }
      });
    }
    ghost = replace(group, ghost, next);
  }

  // ---- mouse ----
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
  const point = new THREE.Vector3();

  let active = true;

  function hitAt(event: PointerEvent): Hit | null {
    if (!active) return null;
    const box = viewport.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    group.updateMatrixWorld(true);
    // Vassoio, interruttore e piedini: si toccano loro.
    const solid = raycaster.intersectObjects([tray, source.lever, ...source.pins], true)[0]?.object;
    if (solid === source.lever || solid?.parent === source.lever) return { type: 'switch' };
    if (solid && solid.userData.tray !== undefined)
      return { type: 'tray', index: solid.userData.tray as number };
    for (let node = solid; node; node = node.parent ?? undefined) {
      if (node.userData.terminal) return { type: 'terminal', terminal: node.userData.terminal as Terminal };
    }
    // Sui fori si aggancia al più vicino, anche se si tocca appena di lato.
    if (!raycaster.ray.intersectPlane(floor, point)) return null;
    const finger = event.pointerType !== 'mouse';
    if (finger) {
      if (Math.hypot(point.x - SWITCH.x, point.z - SWITCH.z) < FINGER_REACH) return { type: 'switch' };
      const twoLegs = drag?.from === 'tray' && (tool === 'led' || tool === 'resistor');
      const marked = snapToMarked(wanted, point.x, point.z, twoLegs);
      if (marked) return { type: 'terminal', terminal: marked };
    }
    if (!breadboard.visible) return null;
    let best: Terminal | null = null;
    let distance = finger ? FINGER_HOLE : 0.3;
    for (const terminal of TERMINALS) {
      if (!finger && terminal.startsWith('pin-')) continue;
      const away = distanceTo(terminal, point.x, point.z);
      if (away < distance) [best, distance] = [terminal, away];
    }
    return best ? { type: 'terminal', terminal: best } : null;
  }

  let drag: { from: Terminal | 'tray' } | null = null;

  function onDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const hit = hitAt(event);
    if (!hit) return;
    // Mentre si prende un pezzo la camera sta ferma.
    options.holdCamera(true);
    if (hit.type === 'switch') intents.switchPower();
    else if (hit.type === 'tray') {
      const item = TRAY[hit.index]!;
      intents.chooseTool(item.tool, item.ohms);
      // Il pannello offre solo il pezzo del passo: se rifiuta, non si trascina nulla.
      if (tool === item.tool && (item.ohms === undefined || ohms === item.ohms)) drag = { from: 'tray' };
    } else drag = { from: hit.terminal };
  }

  function onMove(event: PointerEvent): void {
    const hit = hitAt(event);
    const terminal = hit?.type === 'terminal' ? hit.terminal : null;
    if (!active) return;
    element.style.cursor = drag ? 'grabbing' : hit ? (hit.type === 'tray' ? 'grab' : 'pointer') : '';
    if (terminal) place(hoverRing, terminal);
    else hoverRing.visible = false;
    showNode(terminal);
    cursorRing.visible = false;
    if (drag?.from === 'tray') {
      const other = terminal ? partnerOf(terminal, tool) : null;
      setGhost(other ? terminal : null, other);
    } else {
      setGhost(drag ? drag.from : first, terminal);
    }
  }

  function onUp(event: PointerEvent): void {
    if (event.button !== 0) return;
    options.holdCamera(false);
    if (!drag) return;
    const { from } = drag;
    setGhost(null, null);
    // Prima di lasciare la presa: col dito il punto scelto dipende da dove si è partiti.
    const hit = hitAt(event);
    drag = null;
    if (hit?.type !== 'terminal') return;
    for (const terminal of picksFor(from, hit.terminal, tool, first)) intents.pickTerminal(terminal);
  }

  const onLeave = () => {
    if (!active) return;
    hoverRing.visible = false;
    strip.visible = false;
    if (!drag) setGhost(null, null);
  };

  // ---- tastiera ----
  let cursor: Terminal = 'c5';
  const title = element.getAttribute('aria-label') ?? '';

  function onKey(event: KeyboardEvent): void {
    if (!active || event.ctrlKey || event.metaKey || event.altKey) return;
    const choice = Number(event.key);
    if (event.key.startsWith('Arrow')) {
      cursor = moveCursor(cursor, event.key);
      place(cursorRing, cursor);
      showNode(cursor);
      setGhost(first, cursor);
      element.setAttribute(
        'aria-label',
        cursor.startsWith('pin-')
          ? options.text(`led.panel.${cursor}`)
          : `${options.text('led.panel.hole')} ${cursor.toUpperCase()}`,
      );
    } else if (event.key === 'Enter' || event.key === ' ') {
      setGhost(null, null);
      intents.pickTerminal(cursor);
    } else if (event.key === 'p') intents.switchPower();
    else if (TRAY[choice - 1]) {
      const item = TRAY[choice - 1]!;
      intents.chooseTool(item.tool, item.ohms);
    } else return;
    event.preventDefault();
  }

  // Prima del controllo della camera: così un pezzo preso non fa girare la vista.
  const listeners = new AbortController();
  const { signal } = listeners;
  element.addEventListener('pointerdown', onDown, { signal, capture: true });
  element.addEventListener('pointermove', onMove, { signal });
  element.addEventListener('pointerleave', onLeave, { signal });
  // Un gesto interrotto dal telefono (una notifica, un bordo) non lascia il pezzo a mezz'aria.
  window.addEventListener(
    'pointercancel',
    () => {
      options.holdCamera(false);
      drag = null;
      setGhost(null, null);
    },
    { signal },
  );
  window.addEventListener('pointerup', onUp, { signal });
  element.addEventListener('keydown', onKey, { signal });

  const shine = (level: number) => {
    led?.glow(level);
    ledLight.intensity = led ? level * 3.2 : 0;
  };

  // Sul telefono si stringe sul banco: fori e scomparti diventano più grandi, e ci sta tutta la larghezza.
  const bounds = compactScreen()
    ? new THREE.Sphere(
        new THREE.Vector3(-0.45, 0.3, 1.05),
        Math.max(3.4, (5.6 * element.clientHeight) / element.clientWidth),
      )
    : new THREE.Sphere(new THREE.Vector3(-0.45, 0.3, 0.75), 5);

  return {
    group,
    bounds,
    setState(next, brightness, highlights, picking) {
      const animate = state !== null;
      if (next.breadboard && !state?.breadboard) boardAge = animate && !reducedMotion ? 0 : DROP;
      state = next;
      tool = picking.tool;
      ohms = picking.ohms;
      breadboard.visible = next.breadboard;
      if (
        set(
          'led',
          next.led,
          () => {
            led = createLed(next.led!.anode, next.led!.cathode);
            ledLight.position.copy(led.lightAt);
            return led.group;
          },
          animate,
        )
      ) {
        if (!next.led) led = null;
        glowNow = 0;
      }
      set(
        'resistor',
        next.resistor,
        () => createResistor(next.resistor!.a, next.resistor!.b, next.resistor!.ohms),
        animate,
      );
      set(
        'red',
        next.redWire,
        () => createWire(next.redWire![0]!, next.redWire![1]!, WIRE_COLORS.red),
        animate,
      );
      set(
        'black',
        next.blackWire,
        () => createWire(next.blackWire![0]!, next.blackWire![1]!, WIRE_COLORS.black),
        animate,
      );
      glowTarget = GLOW[brightness];
      if (reducedMotion) glowNow = glowTarget;
      shine(glowNow);
      source.setPower(next.powered);
      if (brightness === 'off') flow = null;
      else buildFlow(next);
      dots.visible = flow !== null && !reducedMotion;
      first = picking.first;
      if (first) place(firstRing, first);
      else firstRing.visible = false;
      mark(highlights.filter((id) => id !== first));
      wanted = highlights.filter((id) => id !== first && TERMINALS.includes(id));
      organiser.choose(
        TRAY.findIndex((item) => item.tool === tool && (item.ohms === undefined || item.ohms === ohms)),
      );
    },
    setActive(on) {
      active = on;
      if (!on) {
        element.style.cursor = '';
        element.setAttribute('aria-label', title);
      }
      drag = null;
      setGhost(null, null);
      hoverRing.visible = false;
      cursorRing.visible = false;
      strip.visible = false;
    },
    update(delta) {
      time += delta;
      if (boardAge < DROP) {
        boardAge = Math.min(DROP, boardAge + delta);
        lower(breadboard, (1 - boardAge / DROP) ** 3 * 2.5);
      }
      for (const slot of Object.values(slots)) {
        if (!slot.object || slot.age >= DROP) continue;
        slot.age = Math.min(DROP, slot.age + delta);
        const t = slot.age / DROP;
        const cable = slot.object.children.find((child) => child.userData.grow) as THREE.Mesh | undefined;
        if (cable) {
          // Il filo si disegna dal primo capo al secondo.
          const count = cable.geometry.index!.count;
          cable.geometry.setDrawRange(0, t >= 1 ? Infinity : Math.floor((count * t) / 3) * 3);
          slot.object.children[2]!.visible = t >= 0.95;
        } else lower(slot.object, (1 - t) ** 3 * 2.2);
      }
      if (glowNow !== glowTarget && slots.led.age >= DROP) {
        const step = delta * 3;
        glowNow =
          glowTarget > glowNow ? Math.min(glowTarget, glowNow + step) : Math.max(glowTarget, glowNow - step);
        shine(glowNow);
      }
      const aim = state?.powered ? -0.45 : 0.45;
      const turn = reducedMotion ? 1 : Math.min(1, delta * 12);
      source.lever.rotation.z += (aim - source.lever.rotation.z) * turn;
      if (dots.visible && flow) {
        const places = dots.geometry.getAttribute('position');
        for (let i = 0; i < DOTS; i++) {
          const at = flow.getPointAt((i / DOTS + time * 0.12) % 1);
          // Appena sopra il filo, altrimenti la guaina li nasconde.
          places.setXYZ(i, at.x, at.y + 0.085, at.z);
        }
        places.needsUpdate = true;
      }
      // Ciò che si indica pulsa.
      const wave = reducedMotion ? 0 : Math.sin(time * 5);
      for (const object of marked) {
        const pulse = 1 + wave * ((object.userData.swing as number | undefined) ?? 0.06);
        object.scale.set(pulse, 1, pulse);
      }
    },
    dispose() {
      listeners.abort();
      element.style.cursor = '';
      element.setAttribute('aria-label', title);
      disposeTree(group);
      group.clear();
    },
  };
}
