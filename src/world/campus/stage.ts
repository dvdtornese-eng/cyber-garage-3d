// La piazza come fondale per i giochi all'aperto: quella già costruita oppure, rigiocando dal Libretto da
// un'altra zona, una messa in piedi per l'occasione con gli stessi pezzi.

import {
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Camera,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { disposeTree } from '../../rendering/dispose';
import { withSurfaces } from '../../rendering/surfaces';
import { buildFountain, buildGlobe } from './features';
import { buildBanners, buildFurniture } from './furniture';
import { CONTACT_SHADE } from './furniture-kit';
import { buildGarage } from './building';
import { buildGround } from './ground';
import { Batch } from './kit';
import { buildPark } from './park';
import { buildSky } from './sky';
import { buildSurroundings } from './surroundings';
import { buildVegetation } from './vegetation';
import { slimTextures } from './phone';

/** La tinta delle lampade: oltre il bianco, così nella qualità alta hanno l'alone. */
const LAMP = new Color().setScalar(1.7);

type Fountain = (time: number, reach?: number) => void;

let live: { scene: Scene; fountain: Fountain } | null = null;

/** La zona piazza si annuncia quando è pronta e si ritira quando si butta. */
export function setLivePiazza(piazza: typeof live): void {
  live = piazza;
}

export interface PiazzaStage {
  scene: Scene;
  fountain: Fountain;
  /** Alla chiusura del gioco: rimette l'acqua com'era, o butta ciò che è stato costruito. */
  release(): void;
}

/** Tre soli materiali per tutto ciò che sta fermo: pieno, vetro, luci. */
export function sealBatches(world: Group, solid: Batch, glass: Batch, glow: Batch): void {
  world.add(
    solid.mesh(withSurfaces(new MeshStandardMaterial({ vertexColors: true }))),
    glass.mesh(
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.18,
        metalness: 0.15,
        emissive: '#16405e',
        flatShading: true,
      }),
      'receive',
    ),
    glow.mesh(new MeshBasicMaterial({ vertexColors: true, color: LAMP }), 'none'),
  );
}

export function piazzaStage(setup: {
  camera: Camera;
  quality: QualityProfile;
  reflections: Texture;
  t(key: TextKey): string;
}): PiazzaStage {
  if (live) {
    const { scene, fountain } = live;
    return { scene, fountain, release: () => fountain(0) };
  }
  const scene = new Scene();
  scene.environment = setup.reflections;
  const world = new Group();
  scene.add(world);
  buildSky(scene, () => setup.quality, setup.camera)();
  const solid = new Batch();
  const glass = new Batch();
  const glow = new Batch();
  buildGround(world, solid);
  buildGarage(world, solid, glow, setup.t('area.garage'));
  buildFurniture(solid, glow);
  const fountain = buildFountain(world, solid, glass, glow);
  buildGlobe(world);
  buildBanners(world);
  buildVegetation(world);
  buildSurroundings(world);
  buildPark(world, glow);
  sealBatches(world, solid, glass, glow);
  slimTextures(scene);
  return { scene, fountain, release: () => disposeTree(scene) };
}

/** Per i giochi serali: si abbassa la luce della piazza (vetrine e lampioni restano). Torna la funzione che la rimette. */
export function dimPiazza(scene: Scene, level: number): () => void {
  const dimmed: [DirectionalLight | HemisphereLight, number][] = [];
  scene.traverse((node) => {
    if (node instanceof DirectionalLight || node instanceof HemisphereLight)
      dimmed.push([node, node.intensity]);
  });
  const reflected = scene.environmentIntensity;
  for (const [lamp, full] of dimmed) lamp.intensity = full * level;
  scene.environmentIntensity = reflected * (0.4 + level * 0.6);
  return () => {
    for (const [lamp, full] of dimmed) lamp.intensity = full;
    scene.environmentIntensity = reflected;
  };
}

/** Un punto della piazza da sgombrare: centro e raggio. */
export type Spot = readonly [x: number, z: number, radius: number];

/**
 * Pali, panchine e simili fra l'obiettivo e la scena si fanno da parte. Torna l'interruttore: `true` li
 * toglie, `false` li rimette. Si prepara una volta: scambiare poi non crea niente.
 * Gli oggetti a sé si nascondono; quelli fusi in un blocco unico hanno i vertici spinti sotto terra.
 */
export function setAside(scene: Scene, spots: readonly Spot[]): (away: boolean) => void {
  const inside = (x: number, z: number): boolean =>
    spots.some(([cx, cz, radius]) => Math.hypot(x - cx, z - cz) < radius);
  const whole: Mesh[] = [];
  const sunk: { attribute: Mesh['geometry']['attributes'][string]; at: number[]; y: number[] }[] = [];
  const copies: { mesh: InstancedMesh; index: number; full: Matrix4; none: Matrix4 }[] = [];
  const uses = new Map<BufferGeometry, number>();
  const box = new Box3();
  const point = new Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (node instanceof Mesh) uses.set(node.geometry, (uses.get(node.geometry) ?? 0) + 1);
  });
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || node instanceof SkinnedMesh || !node.visible) return;
    if (node instanceof InstancedMesh) {
      for (let index = 0; index < node.count; index++) {
        const full = new Matrix4();
        node.getMatrixAt(index, full);
        point.setFromMatrixPosition(full).applyMatrix4(node.matrixWorld);
        if (inside(point.x, point.z))
          copies.push({ mesh: node, index, full, none: full.clone().scale(new Vector3()) });
      }
      return;
    }
    // Le ombre di contatto stanno in una maglia sola, quattro vertici l'una: va via intera quella
    // che ha il centro nella zona, o sotto una panchina tolta resta la sua macchia.
    if (node.name === CONTACT_SHADE) {
      const attribute = node.geometry.getAttribute('position');
      const at: number[] = [];
      for (let i = 0; i + 3 < attribute.count; i += 4) {
        const quad = [i, i + 1, i + 2, i + 3];
        const x = quad.reduce((sum, k) => sum + attribute.getX(k), 0) / 4;
        const z = quad.reduce((sum, k) => sum + attribute.getZ(k), 0) / 4;
        if (inside(x, z)) at.push(...quad);
      }
      if (at.length) sunk.push({ attribute, at, y: at.map((i) => attribute.getY(i)) });
      return;
    }
    box.setFromObject(node);
    if (box.max.y < 0.12) return;
    const corners = [box.min, box.max];
    if (corners.every((a) => corners.every((b) => inside(a.x, b.z)))) {
      whole.push(node);
      return;
    }
    // Solo i blocchi non ruotati né scalati: lì «giù» è giù.
    const e = node.matrixWorld.elements;
    const straight = [e[0], e[5], e[10]].every((scale) => Math.abs(scale! - 1) < 1e-6);
    if (!straight || uses.get(node.geometry)! > 1) return;
    const attribute = node.geometry.getAttribute('position');
    const at: number[] = [];
    const y: number[] = [];
    // Dove ci sono arredi alti, anche le cose basse sono loro (piedini, bulloni, copricavo). Le maglie
    // tutte raso terra sono il pavimento, e non si toccano.
    const floor = box.max.y > 1 ? 0.004 : 0.12;
    for (let i = 0; i < attribute.count; i++) {
      if (attribute.getY(i) + e[13]! < floor) continue;
      if (!inside(attribute.getX(i) + e[12]!, attribute.getZ(i) + e[14]!)) continue;
      at.push(i);
      y.push(attribute.getY(i));
    }
    if (at.length) sunk.push({ attribute, at, y });
  });
  let gone = false;
  return (away) => {
    if (away === gone) return;
    gone = away;
    for (const mesh of whole) mesh.visible = !away;
    for (const { mesh, index, full, none } of copies) {
      mesh.setMatrixAt(index, away ? none : full);
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const { attribute, at, y } of sunk) {
      for (let k = 0; k < at.length; k++) attribute.setY(at[k]!, away ? y[k]! - 20 : y[k]!);
      if ('data' in attribute) attribute.data.needsUpdate = true;
      else attribute.needsUpdate = true;
    }
  };
}

/**
 * Chi sta fra l'obiettivo e la scena del gioco si fa da parte. `update` va chiamata a ogni fotogramma,
 * `restore` alla chiusura.
 */
export function clearPeople(scene: Scene, inTheWay: (x: number, z: number) => boolean) {
  const people: [SkinnedMesh, boolean][] = [];
  scene.traverse((node) => {
    if (node instanceof SkinnedMesh) people.push([node, node.visible]);
  });
  const spot = new Vector3();
  return {
    update(): void {
      for (const [person] of people) {
        person.getWorldPosition(spot);
        if (inTheWay(spot.x, spot.z)) person.visible = false;
      }
    },
    restore(): void {
      for (const [person, shown] of people) person.visible = shown;
    },
  };
}

/** Pixel di margine attorno a ciò che deve restare in vista. */
const AIR = 8;

/**
 * Tiene in vista ciò che serve per giocare: la scena riempie tutto lo schermo, ma sopra ha la barra del
 * gioco e sotto le targhette, che su un telefono ne coprono una buona parte. Se qualcuno dei `points` non
 * sta nello spazio libero (`frame`, meno il `below` in fondo), l'immagine si rimpicciolisce e si sposta
 * quanto basta; se ci stanno già, non cambia niente. Raggi e proiezioni seguono da soli.
 */
export function keepInView(
  camera: PerspectiveCamera,
  canvas: HTMLElement,
  frame: HTMLElement,
  points: readonly Vector3[],
  below?: HTMLElement,
): void {
  const screen = canvas.getBoundingClientRect();
  const free = frame.getBoundingClientRect();
  const under = below?.childElementCount ? below.getBoundingClientRect().top : free.bottom;
  const { width, height } = screen;
  if (!width || !height || !free.height) return;
  // Come è inquadrata adesso: a schermo si vede (disegno - o) * s.
  const now = camera.view?.enabled ? camera.view : null;
  const was = now ? width / now.width : 1;
  const ox = now?.offsetX ?? 0;
  const oy = now?.offsetY ?? 0;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  camera.updateMatrixWorld();
  for (const point of points) {
    seen.copy(point).project(camera);
    const x = ox + ((seen.x + 1) * width) / 2 / was;
    const y = oy + ((1 - seen.y) * height) / 2 / was;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const from = { x: free.left - screen.left + AIR, y: free.top - screen.top + AIR };
  const to = { x: free.right - screen.left - AIR, y: Math.min(under, free.bottom) - screen.top - AIR };
  const s = Math.max(0.4, Math.min(1, (to.x - from.x) / (right - left), (to.y - from.y) / (bottom - top)));
  // Si rimpicciolisce attorno al centro, poi si sposta solo di quanto manca.
  const shift = (size: number, low: number, high: number, min: number, max: number) =>
    Math.max(min - low * s, Math.min(max - high * s, (size * (1 - s)) / 2));
  const x = -shift(width, left, right, from.x, to.x) / s;
  const y = -shift(height, top, bottom, from.y, to.y) / s;
  if (s > 0.999 && Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
    if (now) camera.clearViewOffset();
  } else if (Math.abs(s - was) > 0.002 || Math.abs(x - ox) > 0.5 || Math.abs(y - oy) > 0.5)
    camera.setViewOffset(width, height, x, y, width / s, height / s);
}

const seen = new Vector3();
