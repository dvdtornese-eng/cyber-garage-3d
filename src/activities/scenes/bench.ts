// Il banco di lavoro in 3D. Riceve lo stato, lo anima e traduce mouse e tastiera in richieste al pannello.

import * as THREE from 'three';
import { softDisc } from '../../explorer/kit';
import { disposeTree } from '../../rendering/dispose';
import {
  currentPath,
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
import type { BenchIntents, BenchState, Brightness, Picking, Terminal, Tool } from './types';

const GLOW: Record<Brightness, number> = { off: 0, dim: 0.3, on: 1 };
const DROP = 0.55;
const DOTS = 28;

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
  const tray = new THREE.Group();
  group.add(tray);
  const trayItems = TRAY.map((item, index) => {
    const holder = new THREE.Group();
    holder.position.set(item.x, 0, TRAY_Z);
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.62, 0.14, 28),
      new THREE.MeshLambertMaterial({ color: 0x2a3a58 }),
    );
    dish.position.y = 0.07;
    holder.add(dish, miniature(item), tag(options.text(item.labelKey)));
    holder.traverse((child) => (child.userData.tray = index));
    tray.add(holder);
    return { holder, dish };
  });

  function miniature(item: (typeof TRAY)[number]): THREE.Object3D {
    const model = new THREE.Group();
    if (item.tool === 'led') {
      const piece = createLed('e5', 'e6');
      piece.group.position.set(
        -(terminalPoint('e5')[0] + terminalPoint('e6')[0]) / 2,
        -TOP,
        -terminalPoint('e5')[2],
      );
      model.add(piece.group);
      model.scale.setScalar(0.62);
    } else if (item.tool === 'resistor') {
      const piece = createResistor('e4', 'e7', item.ohms!);
      piece.position.set(
        -(terminalPoint('e4')[0] + terminalPoint('e7')[0]) / 2,
        -TOP,
        -terminalPoint('e4')[2],
      );
      model.add(piece);
      model.scale.setScalar(0.62);
    } else {
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(
          new THREE.TorusGeometry(0.34 - i * 0.015, 0.055, 8, 32).rotateX(Math.PI / 2),
          new THREE.MeshLambertMaterial({ color: WIRE_COLORS[item.tool] }),
        );
        coil.position.set(i * 0.02, 0.06 + i * 0.08, 0);
        model.add(coil);
      }
    }
    model.position.y = 0.15;
    return model;
  }

  function tag(label: string): THREE.Object3D {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 80;
      const paint = canvas.getContext('2d');
      if (paint) {
        paint.font = 'bold 40px system-ui, sans-serif';
        const width = Math.min(312, paint.measureText(label).width + 36);
        paint.fillStyle = '#10233f';
        paint.beginPath();
        paint.roundRect((320 - width) / 2, 8, width, 64, 20);
        paint.fill();
        paint.fillStyle = '#f4f8ff';
        paint.textAlign = 'center';
        paint.textBaseline = 'middle';
        paint.fillText(label, 160, 42, 290);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        sprite.material.map = texture;
      }
    }
    sprite.scale.set(1.35, 0.34, 1);
    sprite.position.set(0, 0.1, 0.78);
    sprite.renderOrder = 5;
    return sprite;
  }

  // ---- anelli, mezza riga, cursore ----
  function ring(color: number, radius: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(radius, Math.min(0.065, radius * 0.16 + 0.015), 8, 48).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }
  const hoverRing = ring(0xffffff, 0.17);
  const cursorRing = ring(0x4fe0ff, 0.24);
  const firstRing = ring(0xffc14d, 0.24);
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.01, 1.95),
    new THREE.MeshBasicMaterial({ color: 0x4fe0ff, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  strip.visible = false;
  group.add(strip);

  const place = (mesh: THREE.Object3D, terminal: Terminal) => {
    const [x, y, z] = terminalPoint(terminal);
    mesh.position.set(x, y + 0.04, z);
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
  let marked: THREE.Mesh[] = [];
  let flow: THREE.CurvePath<THREE.Vector3> | null = null;
  const dots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd76a }),
    DOTS,
  );
  dots.visible = false;
  dots.frustumCulled = false;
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
    for (const mesh of marked) {
      group.remove(mesh);
      disposeTree(mesh);
    }
    marked = highlights.flatMap((id) => {
      let radius = 0.27;
      let position: [number, number, number] | null = null;
      if (TERMINALS.includes(id)) position = [...terminalPoint(id)] as [number, number, number];
      else if (id === 'power-switch') [position, radius] = [[SWITCH.x, 0.55, SWITCH.z], 0.75];
      else if (id === 'breadboard') [position, radius] = [[0, 0.06, 0], 4.25];
      else {
        const items = TRAY.filter((item) => item.tool === id && (id !== 'resistor' || item.ohms === ohms));
        if (items[0]) [position, radius] = [[items[0].x, 0.15, TRAY_Z], 0.72];
      }
      if (!position) return [];
      const mesh = ring(0xffc14d, radius);
      mesh.position.set(position[0], position[1] + 0.06, position[2]);
      mesh.visible = true;
      return [mesh];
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
        if (child instanceof THREE.Light) child.visible = false;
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
    if (solid === source.lever) return { type: 'switch' };
    if (solid && solid.userData.tray !== undefined)
      return { type: 'tray', index: solid.userData.tray as number };
    for (let node = solid; node; node = node.parent ?? undefined) {
      if (node.userData.terminal) return { type: 'terminal', terminal: node.userData.terminal as Terminal };
    }
    // Sui fori si aggancia al più vicino, anche se si tocca appena di lato.
    if (!breadboard.visible || !raycaster.ray.intersectPlane(floor, point)) return null;
    let best: Terminal | null = null;
    let distance = 0.3;
    for (const terminal of TERMINALS) {
      if (terminal.startsWith('pin-')) continue;
      const [x, , z] = terminalPoint(terminal);
      const away = Math.hypot(point.x - x, point.z - z);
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
    drag = null;
    setGhost(null, null);
    const hit = hitAt(event);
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
  window.addEventListener('pointerup', onUp, { signal });
  element.addEventListener('keydown', onKey, { signal });

  // Ombra a terra sotto tutto il banco.
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: softDisc(0x000000, 0.9), transparent: true, depthWrite: false }),
  );
  shade.position.set(-0.4, -0.02, 0.8);
  group.add(shade);

  const matrix = new THREE.Matrix4();

  return {
    group,
    bounds: new THREE.Sphere(new THREE.Vector3(-0.45, 0.3, 0.75), 5),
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
      led?.glow(reducedMotion ? glowTarget : glowNow);
      if (reducedMotion) glowNow = glowTarget;
      if (brightness === 'off') flow = null;
      else buildFlow(next);
      dots.visible = flow !== null && !reducedMotion;
      first = picking.first;
      if (first) place(firstRing, first);
      else firstRing.visible = false;
      mark(highlights.filter((id) => id !== first));
      trayItems.forEach((item, index) => {
        const entry = TRAY[index]!;
        const chosen = entry.tool === tool && (entry.ohms === undefined || entry.ohms === ohms);
        item.dish.material.color.setHex(chosen ? 0x1f6fe0 : 0x2a3a58);
        item.holder.position.y = chosen ? 0.12 : 0;
      });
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
        breadboard.position.y = (1 - boardAge / DROP) ** 3 * 2.5;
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
        } else slot.object.position.y = (1 - t) ** 3 * 2.2;
      }
      if (glowNow !== glowTarget && slots.led.age >= DROP) {
        const step = delta * 3;
        glowNow =
          glowTarget > glowNow ? Math.min(glowTarget, glowNow + step) : Math.max(glowTarget, glowNow - step);
        led?.glow(glowNow);
      }
      const aim = state?.powered ? -0.45 : 0.45;
      const turn = reducedMotion ? 1 : Math.min(1, delta * 12);
      source.lever.rotation.z += (aim - source.lever.rotation.z) * turn;
      source.lever.material.color.setHex(state?.powered ? 0x58f08f : 0x9aa4b8);
      if (dots.visible && flow) {
        for (let i = 0; i < DOTS; i++) {
          const at = flow.getPointAt((i / DOTS + time * 0.12) % 1);
          dots.setMatrixAt(i, matrix.makeTranslation(at.x, at.y, at.z));
        }
        dots.instanceMatrix.needsUpdate = true;
      }
      // Gli anelli da guardare respirano appena.
      const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 4) * 0.05;
      for (const mesh of marked) mesh.scale.set(pulse, 1, pulse);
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
