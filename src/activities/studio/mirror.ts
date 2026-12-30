// Il doppio in 3D dei pannelli dello Studio: ogni cosa della pagina ha sotto il suo oggetto vero, con legno,
// carta, puntine, fili e ombre. La pagina resta quella che si tocca (mouse, tastiera, lettori di schermo).
// La camera guarda dritta: 100 pixel della pagina sono una unità della scena.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { GameContext, ModelInstance } from '../../contracts';
import { softDisc } from '../../explorer/kit';
import { grain, grayTexture, softRect, wood } from '../../explorer/textures';
import { disposeTree } from '../../rendering/dispose';
import { createWall } from '../workshop';

export type ItemKind =
  'cork' | 'tray' | 'paper' | 'pin' | 'yarn' | 'arrow' | 'monitor' | 'sign' | 'lamp' | 'seat' | 'mat';

export interface Item {
  kind: ItemKind;
  /** Centro e misure in pixel rispetto al canvas. */
  x: number;
  y: number;
  w: number;
  h: number;
  tilt?: number;
  /** Stato che cambia il disegno: colore, chi è seduto, percorso di un filo. */
  state?: string;
}

/** Che cosa c'è sulla pagina e va rifatto in 3D. */
export type Collect = (measure: (node: Element) => Item) => Item[];

export interface Mirror {
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera };
  update(): void;
  /** La persona che compare nel posto quando qualcuno vi si siede. */
  seatFigure(seat: number, model: ModelInstance): void;
  dispose(): void;
}

const UNIT = 100;
const FOV = 22;

/** Numeri ripetibili per la grana del sughero. */
function cork(): THREE.DataTexture {
  let state = 7;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const size = 256;
  const marks = new Float32Array(size * size).fill(0.82);
  for (let i = 0; i < 5200; i++) {
    const [cx, cy] = [random() * size, random() * size];
    const radius = 0.6 + random() * random() * 3.4;
    const value = 0.55 + random() * 0.45;
    for (let y = -radius; y <= radius; y++)
      for (let x = -radius; x <= radius; x++)
        if (x * x + y * y <= radius * radius)
          marks[
            (((Math.round(cy + y) % size) + size) % size) * size +
              (((Math.round(cx + x) % size) + size) % size)
          ] = value;
  }
  const texture = grayTexture(size, (u, v) => marks[Math.floor(v * size) * size + Math.floor(u * size)]!);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createMirror(game: GameContext, collect: Collect): Mirror {
  const high = game.quality.level !== 'low';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 120);
  scene.background = new THREE.Color(0x1d1610);
  const reflections = high ? game.environment('studio') : undefined;
  if (reflections) {
    scene.environment = reflections;
    scene.environmentIntensity = 0.5;
  }
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x3a2c22, reflections ? 0.5 : 1.7));
  const sun = new THREE.DirectionalLight(0xffdfb4, 1.7);
  sun.position.set(-5, 6, 9);
  sun.castShadow = game.quality.shadowMapSize > 0;
  sun.shadow.mapSize.setScalar(game.quality.shadowMapSize || 1);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6, near: 1, far: 30 });
  scene.add(sun);
  const lamp = new THREE.PointLight(0xffb45e, 6, 14, 1.8);
  lamp.position.set(-4.5, 2.6, 3.4);
  scene.add(lamp);

  const wall = createWall(high ? 'high' : 'low');
  wall.scale.setScalar(1.6);
  wall.position.set(0, -4.6, -1.6);
  scene.add(wall);

  // Materiali e disegni di base, fatti una volta sola.
  const textures = {
    cork: cork(),
    wood: wood(5, high ? 512 : 256),
    grain: grain(12),
    shade: softRect(),
    glow: softDisc(0xffffff),
  };
  textures.cork.repeat.set(2.2, 1.4);
  const materials = new Map<string, THREE.Material>();
  function material(name: string, options: () => THREE.MeshStandardMaterialParameters): THREE.Material {
    let found = materials.get(name);
    if (!found) materials.set(name, (found = new THREE.MeshStandardMaterial(options())));
    return found;
  }
  const paint = (color: number, roughness = 0.6, metalness = 0) =>
    material(`p${color}-${roughness}-${metalness}`, () => ({ color, roughness, metalness }));
  const glow = (color: number) =>
    material(`g${color}`, () => ({ color: 0x000000, emissive: color, emissiveIntensity: 1 }));
  const shade = new THREE.MeshBasicMaterial({
    map: textures.shade,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    toneMapped: false,
  });

  function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const node = new THREE.Mesh(geometry, mat);
    node.position.set(x, y, z);
    node.castShadow = node.receiveShadow = true;
    return node;
  }
  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, round = 0.03) =>
    mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, Math.min(w, h, d) / 2.2)), mat, x, y, z);

  /** Ombra morbida di una cosa staccata dal piano dietro. */
  function under(w: number, h: number, z: number): THREE.Mesh {
    const node = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.16, h * 1.18), shade);
    node.position.set(0.07, -0.09, z);
    return node;
  }

  /** Cornice di legno a quattro listelli smussati, con le viti agli angoli. */
  function frame(w: number, h: number, thick: number, depth: number): THREE.Group {
    const group = new THREE.Group();
    const timber = material('frame', () => ({ color: 0x6d4526, map: textures.wood, roughness: 0.42 }));
    for (const side of [-1, 1]) {
      group.add(box(w + thick * 2, thick, depth, timber, 0, side * (h / 2 + thick / 2), depth / 2, 0.05));
      const upright = box(h, thick, depth, timber, side * (w / 2 + thick / 2), 0, depth / 2, 0.05);
      upright.rotation.z = Math.PI / 2;
      group.add(upright);
      for (const other of [-1, 1])
        group.add(
          mesh(
            new THREE.SphereGeometry(thick * 0.2, 12, 8),
            paint(0xb9bec4, 0.3, 1),
            side * (w / 2 + thick / 2),
            other * (h / 2 + thick / 2),
            depth,
          ),
        );
    }
    return group;
  }

  /** Foglio di carta con l'angolo in basso che si solleva. */
  function paper(w: number, h: number, color: number): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(w, h, 12, 10);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i) / w + 0.5;
      const v = 0.5 - position.getY(i) / h;
      position.setZ(i, Math.max(0, u + v - 1.25) ** 2 * 0.5 + Math.sin(u * Math.PI) * 0.012);
    }
    geometry.computeVertexNormals();
    const mat = material(`paper${color}`, () => ({
      color,
      roughness: 0.92,
      roughnessMap: textures.grain,
      bumpMap: textures.grain,
      bumpScale: 0.25,
      side: THREE.DoubleSide,
    }));
    return mesh(geometry, mat, 0, 0, 0.09);
  }

  const px = (value: number) => value / UNIT;
  let size = { width: 1, height: 1 };
  /** Da pixel del canvas a punto della scena. */
  const point = (x: number, y: number, z = 0) =>
    new THREE.Vector3(px(x - size.width / 2), px(size.height / 2 - y), z);

  // Le persone sono modelli del gioco, messe in posa una volta: la loro memoria la libera chi li ha caricati.
  const figures = new Map<number, THREE.Object3D>();

  function seat(item: Item, group: THREE.Group): void {
    const [kind, who, index] = (item.state ?? '').split(':');
    const w = px(item.w) * 0.72;
    const h = px(item.h);
    const base = new THREE.Group();
    base.position.set(0, -h * 0.08, 0.1);
    base.rotation.x = 0.32;
    if (kind === 'sofa') {
      const cloth = material('cloth', () => ({
        color: 0x3f6b5a,
        roughness: 0.95,
        bumpMap: textures.grain,
        bumpScale: 0.6,
      }));
      base.add(box(w, h * 0.34, 0.16, cloth, 0, h * 0.04, -0.05, 0.09));
      base.add(box(w * 0.86, h * 0.14, 0.5, cloth, 0, -h * 0.12, 0.18, 0.08));
      for (const side of [-1, 1]) {
        base.add(box(w * 0.12, h * 0.26, 0.55, cloth, side * w * 0.47, -h * 0.08, 0.18, 0.07));
        base.add(box(0.07, h * 0.08, 0.07, paint(0x2a1c10, 0.5), side * w * 0.42, -h * 0.25, 0.3));
      }
    } else {
      const timber = material('frame', () => ({ color: 0x6d4526, map: textures.wood, roughness: 0.42 }));
      base.add(mesh(new THREE.CylinderGeometry(w * 0.3, w * 0.3, 0.09, 28), timber, 0, -h * 0.1, 0.2));
      for (const [x, z] of [
        [-0.2, 0.05],
        [0.2, 0.05],
        [0, 0.38],
      ] as const) {
        const leg = mesh(
          new THREE.CylinderGeometry(0.025, 0.03, h * 0.2, 10),
          paint(0x9aa0a8, 0.35, 0.9),
          x * w,
          -h * 0.2,
          z,
        );
        leg.rotation.z = x * 0.35;
        base.add(leg);
      }
    }
    const figure = who === 'person' ? figures.get(Number(index)) : undefined;
    if (figure) {
      // Il bacino va appoggiato sul cuscino, dovunque lo metta la posa di quel modello.
      const scale = h * 0.7;
      const hips = figure.userData.hips as THREE.Vector3;
      figure.scale.setScalar(scale);
      figure.position.set(0, h * 0.02, 0.3).addScaledVector(hips, -scale);
      base.add(figure);
    } else if (who === 'bag') {
      const canvas = paint(0x9c3d22, 0.8);
      base.add(box(w * 0.34, h * 0.24, 0.24, canvas, 0, h * 0.03, 0.26, 0.11));
      base.add(box(w * 0.26, h * 0.1, 0.1, paint(0x7a2c18, 0.8), 0, -h * 0.01, 0.4, 0.04));
      base.add(
        mesh(
          new THREE.TorusGeometry(w * 0.08, 0.025, 10, 20, Math.PI),
          paint(0x221e19, 0.7),
          0,
          h * 0.15,
          0.26,
        ),
      );
    }
    group.add(base);
  }

  function make(item: Item): THREE.Object3D {
    const group = new THREE.Group();
    const w = px(item.w);
    const h = px(item.h);
    group.position.copy(point(item.x, item.y));
    switch (item.kind) {
      case 'cork': {
        const sheet = mesh(
          new THREE.PlaneGeometry(w, h),
          material('cork', () => ({
            color: 0xc58d55,
            map: textures.cork,
            roughness: 0.95,
            bumpMap: textures.cork,
            bumpScale: 1.2,
          })),
        );
        sheet.castShadow = false;
        group.add(sheet, frame(w - 0.2, h - 0.2, 0.18, 0.2));
        break;
      }
      case 'tray': {
        const timber = material('tray', () => ({ color: 0x4a3020, map: textures.wood, roughness: 0.5 }));
        group.add(box(w, h, 0.08, timber, 0, 0, -0.04), frame(w - 0.18, h - 0.18, 0.1, 0.16));
        break;
      }
      case 'paper': {
        const color = item.state === 'question' ? 0xffd97a : item.state === 'marked' ? 0xeaffb8 : 0xfff1d4;
        group.rotation.z = -THREE.MathUtils.degToRad(item.tilt ?? 0);
        group.add(under(w, h, 0.012), paper(w, h, color));
        break;
      }
      case 'pin': {
        const head = item.state === 'marked' ? 0x9fe31c : 0xe8820c;
        group.add(
          mesh(
            new THREE.CylinderGeometry(0.02, 0.008, 0.18, 8).rotateX(Math.PI / 2),
            paint(0xc9ced6, 0.25, 1),
            0,
            0,
            0.14,
          ),
          mesh(
            new THREE.CylinderGeometry(0.075, 0.095, 0.05, 20).rotateX(Math.PI / 2),
            paint(head, 0.25),
            0,
            0,
            0.2,
          ),
          mesh(new THREE.SphereGeometry(0.085, 20, 14), paint(head, 0.2), 0, 0, 0.27),
        );
        break;
      }
      case 'yarn': {
        // "ax ay cx cy bx by" in pixel del canvas.
        const [ax, ay, cx, cy, bx, by] = (item.state ?? '').split(' ').map(Number) as [
          number,
          number,
          number,
          number,
          number,
          number,
        ];
        const curve = new THREE.QuadraticBezierCurve3(
          point(ax, ay, 0.23),
          point(cx, cy, 0.34),
          point(bx, by, 0.23),
        );
        const color = item.w > 0 ? 0x9fe31c : 0xf29a14;
        group.position.set(0, 0, 0);
        group.add(mesh(new THREE.TubeGeometry(curve, 40, 0.028, 8), paint(color, 0.85)));
        break;
      }
      case 'arrow': {
        const [lx, ly, tx, ty, rx, ry] = (item.state ?? '').split(' ').map(Number) as [
          number,
          number,
          number,
          number,
          number,
          number,
        ];
        const tip = point(tx, ty, 0.23);
        const back = point((lx + rx) / 2, (ly + ry) / 2, 0.23);
        const cone = mesh(
          new THREE.ConeGeometry(0.085, tip.distanceTo(back) + 0.06, 16),
          paint(0xf29a14, 0.5),
        );
        cone.position.copy(tip).add(back).multiplyScalar(0.5);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(back).normalize());
        group.position.set(0, 0, 0);
        group.add(cone);
        break;
      }
      case 'monitor': {
        const shell = paint(0x2b2d31, 0.35, 0.5);
        const edge = 0.14;
        group.add(box(w + edge * 2, h + edge * 2, 0.2, shell, 0, 0, -0.14, 0.08));
        group.add(box(w + 0.02, h + 0.02, 0.02, paint(0x0d1208, 0.2), 0, 0, -0.03, 0.005));
        const led = mesh(
          new THREE.SphereGeometry(0.025, 10, 8),
          glow(0x9fe31c),
          w / 2 - 0.1,
          -h / 2 - 0.07,
          -0.02,
        );
        group.add(led);
        break;
      }
      case 'sign': {
        group.add(under(w, h, -0.1), box(w, h, 0.22, paint(0xd87a0c, 0.3, 0.2), 0, 0, -0.12, 0.1));
        for (const side of [-1, 1])
          group.add(box(0.1, 0.5, 0.08, paint(0x9aa0a8, 0.3, 1), side * w * 0.32, h / 2 + 0.18, -0.16));
        break;
      }
      case 'lamp': {
        const [which, on] = (item.state ?? '').split(':');
        const lit = which === 'free' ? 0x9fe31c : 0xff8a1a;
        const glass = on === 'on' ? glow(lit) : paint(0x2f2b25, 0.12, 0.3);
        group.add(box(w + 0.08, h + 0.08, 0.06, paint(0x17140f, 0.5), 0, 0, -0.01, 0.06));
        group.add(box(w, h, 0.06, glass, 0, 0, 0.01, 0.05));
        if (on === 'on') {
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: textures.glow,
              color: lit,
              transparent: true,
              opacity: 0.45,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            }),
          );
          halo.scale.set(w * 1.5, h * 2.6, 1);
          halo.position.z = 0.1;
          halo.userData.own = true;
          group.add(halo);
        }
        break;
      }
      case 'mat': {
        const rug = material('rug', () => ({
          color: 0x4b3a2e,
          roughness: 1,
          bumpMap: textures.grain,
          bumpScale: 1.4,
        }));
        group.add(box(w, h, 0.1, rug, 0, 0, -0.34, 0.05));
        break;
      }
      case 'seat':
        seat(item, group);
        break;
    }
    return group;
  }

  let built = new THREE.Group();
  scene.add(built);
  let seen = '';

  const release = (root: THREE.Object3D) =>
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
      if (node instanceof THREE.Sprite && node.userData.own) node.material.dispose();
    });

  /** Le persone escono dal disegno prima che se ne liberino le forme. */
  const stand = () => figures.forEach((figure) => figure.removeFromParent());

  return {
    view: { scene, camera },
    seatFigure(index, { root, animations }) {
      const clip = animations.find((item) => item.name === 'sit');
      if (clip) {
        const mixer = new THREE.AnimationMixer(root);
        mixer.clipAction(clip).play();
        mixer.update(0.5);
      }
      // Degli avatar, che hanno più acconciature, se ne vede una sola.
      let hair = false;
      root.traverse((node) => {
        if (node.name.startsWith('hair-')) [node.visible, hair] = [!hair, true];
        node.castShadow = node.receiveShadow = true;
        node.frustumCulled = false;
      });
      root.updateMatrixWorld(true);
      const bone = root.getObjectByName('pelvis') ?? root.getObjectByName('hips');
      root.userData.hips = bone
        ? bone.getWorldPosition(new THREE.Vector3())
        : new THREE.Vector3(0, 0.55, -0.3);
      figures.set(index, root);
      seen = '';
    },
    update() {
      const canvas = game.canvas.getBoundingClientRect();
      if (canvas.width === 0 || canvas.height === 0) return;
      const items = collect((node) => {
        const box = node.getBoundingClientRect();
        return {
          kind: 'paper',
          x: box.left + box.width / 2 - canvas.left,
          y: box.top + box.height / 2 - canvas.top,
          w: box.width,
          h: box.height,
        };
      });
      const next = JSON.stringify([canvas.width, canvas.height, items], (_, value) =>
        typeof value === 'number' ? Math.round(value) : value,
      );
      if (next === seen) return;
      seen = next;
      size = { width: canvas.width, height: canvas.height };
      camera.aspect = canvas.width / canvas.height;
      camera.position.set(0, 0, px(canvas.height / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
      camera.updateProjectionMatrix();
      stand();
      release(built);
      scene.remove(built);
      built = new THREE.Group();
      for (const item of items) built.add(make(item));
      scene.add(built);
    },
    dispose() {
      // Gli ambienti sono del gioco.
      scene.environment = null;
      stand();
      for (const mat of materials.values()) built.add(new THREE.Mesh(new THREE.BufferGeometry(), mat));
      built.add(new THREE.Mesh(new THREE.BufferGeometry(), shade));
      disposeTree(scene);
      Object.values(textures).forEach((texture) => texture.dispose());
    },
  };
}
