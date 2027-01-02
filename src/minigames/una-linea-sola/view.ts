// La piazza vera vista dall'alto, con le strade del giro accese a terra. Il robot delle consegne le percorre
// mentre si scelgono e lascia la scia lime.

import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Material,
  type Scene,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { robot } from '../../world/campus/life';
import { clearPeople, dimPiazza, piazzaStage } from '../../world/campus/stage';
import type { LineState, Puzzle } from './logic';

const LIME = '#a8f030';
const ROAD = '#d6ebff';
const AMBER = '#ffb63d';
/** Secondi perché il robot percorra una strada. */
const RIDE = 0.45;
/** Sopra il pavimento e i suoi intarsi. */
const UP = 0.14;

export interface LineView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Vero mentre il robot è ancora per strada. */
  readonly riding: boolean;
  /** Dove finisce sullo schermo un incrocio, in frazioni del riquadro (0..1). */
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  onScreen(junction: number): readonly [number, number];
  /** Dove sta nella scena un incrocio: per la prova guidata. */
  at(junction: number): Vector3;
  draw(state: LineState, marks: Marks, delta: number): void;
  dispose(): void;
}

export interface Marks {
  /** Incroci dove si può andare adesso. */
  open: readonly number[];
  /** Quello scelto con le frecce; -1 nessuno. */
  aim: number;
  /** Incroci da cui conviene partire, se vanno accesi. */
  hints: readonly number[];
}

/** Sfumatura di traverso: piena al centro, niente ai lati. */
function shadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 4;
  const ctx = canvas.getContext('2d')!;
  const across = ctx.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0, 'rgba(0, 8, 16, 0)');
  across.addColorStop(0.5, 'rgba(0, 8, 16, 0.62)');
  across.addColorStop(1, 'rgba(0, 8, 16, 0)');
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, 64, 4);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createLineView(
  map: Puzzle,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  reducedMotion: boolean,
): LineView {
  const materials: Material[] = [];
  const shapes: BufferGeometry[] = [];
  const paint = (color: string, opacity = 1): MeshBasicMaterial => {
    const material = new MeshBasicMaterial({
      color,
      opacity,
      transparent: opacity < 1,
      depthWrite: opacity >= 1,
      fog: false,
    });
    materials.push(material);
    return material;
  };
  const shape = <T extends BufferGeometry>(geometry: T): T => (shapes.push(geometry), geometry);

  // L'obiettivo si mette sopra il giro di oggi, ovunque sia nella piazza.
  const camera = new PerspectiveCamera(42, 16 / 9, 0.5, 260);
  const xs = map.junctions.map(([x]) => x);
  const zs = map.junctions.map(([, z]) => z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  camera.position.set(cx, 35, cz + 17);
  camera.lookAt(cx, 0, cz);
  let framed = 0;

  const piazza = piazzaStage({ camera, ...setup });
  const scene = piazza.scene;
  const relight = dimPiazza(scene, 0.5);
  // Chi passa sopra le strade le coprirebbe.
  const crowd = clearPeople(scene, (x, z) => Math.abs(x) < 13 && z > -16 && z < 16);
  const stage = new Group();
  scene.add(stage);

  const dark = paint('#06121c', 0.72);
  const idle = paint(ROAD);
  const done = paint(LIME);
  const next = paint(AMBER);
  const dim = paint('#5f7f9d');
  // Gli incroci già passati: lime scuro, come la scia.
  const passed = paint('#6f9c1f');
  // Un'ombra morbida sotto le strade: le appoggia al pavimento senza contorni.
  const soft = shadowTexture();
  const shadow = paint('#ffffff', 0.99);
  shadow.map = soft;
  const flat = shape(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));

  const strip = shape(new BoxGeometry(1, 0.02, 1));
  const arrow = shape(new ConeGeometry(0.42, 0.75, 3).rotateX(Math.PI / 2));
  const roads = map.roads.map((road) => {
    const [ax, az] = map.junctions[road.a]!;
    const [bx, bz] = map.junctions[road.b]!;
    const length = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    const put = (material: Material, wide: number, y: number, long = length): Mesh => {
      const mesh = new Mesh(strip, material);
      mesh.position.set((ax + bx) / 2, y, (az + bz) / 2);
      mesh.rotation.y = yaw;
      mesh.scale.set(wide, 1, long);
      stage.add(mesh);
      return mesh;
    };
    const under = new Mesh(flat, shadow);
    under.position.set((ax + bx) / 2 + 0.09, UP - 0.02, (az + bz) / 2 + 0.12);
    under.rotation.y = yaw;
    under.scale.set(0.74, 1, length);
    stage.add(under);
    const line = put(idle, 0.18, UP + 0.03);
    // Senso unico: tre frecce nel verso permesso.
    const arrows = road.oneWay
      ? [0.38, 0.5, 0.62].map((t) => {
          const mesh = new Mesh(arrow, idle);
          mesh.position.set(ax + (bx - ax) * t, UP + 0.08, az + (bz - az) * t);
          mesh.rotation.y = yaw;
          mesh.scale.y = 0.15;
          stage.add(mesh);
          return mesh;
        })
      : [];
    return { line, arrows };
  });

  const disc = shape(new CircleGeometry(0.78, 28).rotateX(-Math.PI / 2));
  const ring = shape(new RingGeometry(0.62, 0.86, 32).rotateX(-Math.PI / 2));
  const halo = shape(new RingGeometry(1.15, 1.38, 40).rotateX(-Math.PI / 2));
  const spots = map.junctions.map(([x, z]) => {
    const put = (geometry: BufferGeometry, material: Material, y: number): Mesh => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      stage.add(mesh);
      return mesh;
    };
    put(disc, dark, UP + 0.05);
    return { ring: put(ring, idle, UP + 0.07), halo: put(halo, next, UP + 0.08) };
  });

  // La scia lime si allunga dietro al robot mentre percorre la strada.
  const trail = new Mesh(strip, done);
  trail.visible = false;
  stage.add(trail);

  const rover = robot();
  rover.scale.setScalar(2.1);
  rover.visible = false;
  stage.add(rover);

  const pointer = new Vector3();
  const point = new Vector3();
  /** Incroci già raggiunti dal robot, e da quale sta partendo. */
  let reached: number[] = [];
  let ride = 1;
  let clock = 0;

  /** Stringe il campo finché tutti gli incroci stanno fra il cartellino in alto e i tasti in basso. */
  function frame(): void {
    // L'inquadratura si calcola sullo schermo intero; poi la si stringe, se serve.
    camera.clearViewOffset();
    framed = camera.aspect;
    let narrow = 24;
    let wide = 70;
    for (let i = 0; i < 12; i++) {
      camera.fov = (narrow + wide) / 2;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const fits = map.junctions.every(([x, z]) => {
        point.set(x, UP, z).project(camera);
        return Math.abs(point.x) < 0.82 && point.y < 0.66 && point.y > -0.56;
      });
      if (fits) wide = camera.fov;
      else narrow = camera.fov;
    }
    camera.fov = Math.max(30, wide);
    camera.updateProjectionMatrix();
  }

  function place(x: number, z: number): void {
    rover.position.set(x, UP, z);
  }

  return {
    scene,
    camera,
    contact: 0.3,
    subject: map.junctions.map(([x, z]) => new Vector3(x, UP, z)),
    get riding() {
      return ride < 1;
    },
    at(junction) {
      const [x, z] = map.junctions[junction]!;
      return pointer.set(x, UP, z);
    },
    onScreen(junction) {
      const [x, z] = map.junctions[junction]!;
      camera.updateMatrixWorld();
      point.set(x, UP, z).project(camera);
      return [(point.x + 1) / 2, (1 - point.y) / 2];
    },
    draw(state, marks, delta) {
      clock += delta;
      if (camera.aspect !== framed) frame();

      crowd.update();

      // Un passo avanti si guarda; un passo indietro è immediato.
      const length = state.path.length;
      if (length === reached.length + 1) {
        ride = length > 1 && !reducedMotion ? 0 : 1;
        reached.push(state.path[length - 1]!);
      } else if (length !== reached.length) {
        ride = 1;
        reached = state.path.slice();
      }
      ride = Math.min(1, ride + delta / RIDE);

      const moving = ride < 1 ? reached.length - 2 : -1;
      rover.visible = reached.length > 0;
      trail.visible = moving >= 0;
      if (reached.length) {
        const [bx, bz] = map.junctions[reached[reached.length - 1]!]!;
        const [ax, az] = map.junctions[reached[reached.length - 2] ?? reached[0]!]!;
        const x = ax + (bx - ax) * ride;
        const z = az + (bz - az) * ride;
        place(reached.length > 1 ? x : bx, reached.length > 1 ? z : bz);
        if (reached.length > 1) rover.rotation.y = Math.atan2(-(bz - az), bx - ax);
        if (trail.visible) {
          trail.position.set((ax + x) / 2, UP + 0.05, (az + z) / 2);
          trail.rotation.y = Math.atan2(bx - ax, bz - az);
          trail.scale.set(0.27, 1, Math.hypot(x - ax, z - az));
        }
      }

      const from = moving >= 0 ? reached[moving]! : -1;
      const to = moving >= 0 ? reached[moving + 1]! : -1;
      for (let i = 0; i < map.roads.length; i++) {
        const { a, b } = map.roads[i]!;
        const now = (a === from && b === to) || (b === from && a === to);
        const material = state.used[i] && !now ? done : idle;
        const { line, arrows } = roads[i]!;
        line.material = material;
        line.scale.x = material === done ? 0.27 : 0.18;
        for (const mesh of arrows) mesh.material = material;
      }
      const here = state.path.at(-1) ?? -1;
      const pulse = reducedMotion ? 1.1 : 1.12 + Math.sin(clock * 6) * 0.2;
      for (let i = 0; i < spots.length; i++) {
        const spot = spots[i]!;
        const open = marks.open.includes(i);
        const lit = marks.hints.includes(i);
        spot.ring.material = i === here ? done : open || lit ? next : reached.includes(i) ? passed : dim;
        // Dopo il primo clic si vede dove si può andare: un cerchio che pulsa.
        const near = open && length > 0;
        spot.halo.visible = lit || near || i === marks.aim;
        spot.halo.material = i === marks.aim ? done : next;
        spot.halo.scale.setScalar(near || i === marks.aim ? pulse : 1);
        spot.ring.scale.setScalar(near ? pulse : 1);
      }
    },
    dispose() {
      scene.remove(stage);
      const own = new Set<BufferGeometry>(shapes);
      rover.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        own.add(node.geometry);
        materials.push(node.material as Material);
      });
      for (const geometry of own) geometry.dispose();
      for (const material of materials) material.dispose();
      soft.dispose();
      crowd.restore();
      relight();
      piazza.release();
    },
  };
}
