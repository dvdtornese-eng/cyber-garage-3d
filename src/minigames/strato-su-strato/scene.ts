// Il piatto della stampante vera visto da vicino: strati di plastica che crescono, l'ugello che li porta.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import lightUrl from '../../assets/rooms/printing-light.webp?url';
import light from '../../assets/rooms/printing-light.json';
import { PRINTER } from '../../content/rooms/garage-printing';
import { addRoom } from '../shell/room';
import { createStage, keepWidth } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { keepInView, onScreen } from './inview';
import { LEVELS, REACH, type Drop, type Game } from './logic';

/** Una larghezza del gioco, in metri; altezza di uno strato. */
const UNIT = 0.5;
const THICK = 0.06;
/** Cordoni di plastica in uno strato. */
const BEADS = 4;
/** La base stampata prima del primo strato. */
const BASE = 0.012;

/** Il pezzo di ogni livello: colore, quanti lati e come cambia salendo (`k` da 0 in basso a 1 in cima). */
const SHAPES: readonly {
  color: string;
  sides: number;
  profile(k: number): number;
  twist?: number;
}[] = [
  { color: '#fa9f0b', sides: 6, profile: () => 1 },
  { color: '#38b6c9', sides: 32, profile: (k) => 0.8 + 0.28 * Math.sin(k * 4.2) },
  { color: '#e6e2d8', sides: 4, profile: (k) => 1 - 0.3 * k },
  { color: '#ffd45a', sides: 8, profile: (k) => 0.75 + 0.3 * Math.sin(k * Math.PI) },
  { color: '#8fdc14', sides: 3, profile: () => 1.1, twist: 0.2 },
  { color: '#d8322a', sides: 32, profile: (k) => (k < 0.72 ? 0.85 : 0.85 * (1 - (k - 0.72) / 0.36)) },
];

/** La camera al tavolo, dopo `placed` strati: l'inquadratura sale con il pezzo. */
export function pose(camera: THREE.PerspectiveCamera, placed: number): void {
  const height = placed * THICK;
  camera.position.set(0.3, 1.5 + height * 0.4, 2.5);
  camera.lookAt(0, 0.2 + height * 0.45, 0);
}

/** Dove arrivano strato e ugello agli estremi del carro, a ogni altezza del livello `at`, visti da `base`. */
export function extremes(base: THREE.PerspectiveCamera, at: number): THREE.Vector3[] {
  const camera = base.clone();
  const shape = SHAPES[at]!;
  const { layers } = LEVELS[at]!;
  const radius = (shape.sides === 4 ? Math.SQRT1_2 : 0.54) * UNIT;
  const seen: THREE.Vector3[] = [];
  for (let placed = 0; placed < layers; placed++) {
    pose(camera, placed);
    const wide = radius * shape.profile(placed / Math.max(1, layers - 1));
    const top = BASE + (placed + 1) * THICK;
    const points: THREE.Vector3[] = [];
    for (const [x, z] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const cx = x * REACH * UNIT;
      const cz = z * REACH * UNIT;
      // L'ugello con il suo carrello.
      points.push(new THREE.Vector3(cx, top + 0.19, cz));
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        for (const y of [top - THICK, top])
          points.push(new THREE.Vector3(cx + Math.cos(angle) * wide, y, cz + Math.sin(angle) * wide));
      }
    }
    seen.push(...onScreen(camera, points));
  }
  return seen;
}

export function createLayerScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality' | 'reducedMotion'>,
  at: number,
  layers: number,
) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  pose(camera, 0);
  camera.near = 1.2;
  camera.updateProjectionMatrix();
  keepWidth(scene, camera, 1.35);
  // La stanza è chiara e vicina: le luci del gioco si abbassano.
  scene.traverse((node) => {
    if (node instanceof THREE.Light) node.intensity *= 0.6;
  });
  // Il piatto della stampante vera sta a quota zero, al centro.
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-printing',
    light: lightUrl,
    scale: light.scala * 0.6,
    at: [-PRINTER.x, -PRINTER.bed, -PRINTER.z],
    glow: 0.85,
    // Il vaso che la stampante sta facendo nella stanza qui non c'è: sul piatto cresce il pezzo del gioco.
    hide: ({ x, y, z }) =>
      y > PRINTER.bed + 0.006 && y < PRINTER.bed + 1 && Math.hypot(x - PRINTER.x, z - PRINTER.z) < 0.64,
  });

  // Il piatto del gioco, sopra quello della stanza: lì la luce cotta ha stampata l'ombra del vaso.
  const plate = mesh(
    new THREE.BoxGeometry(1.55, 0.004, 1.55),
    standard('#171a1f', 0.45, 0.5),
    [0, -0.0005, 0],
  );
  plate.castShadow = false;
  const lines: THREE.BufferGeometry[] = [];
  for (let i = 1; i < 8; i++) {
    const d = -0.775 + (i * 1.55) / 8;
    lines.push(new THREE.BoxGeometry(0.006, 0.001, 1.5).translate(d, 0, 0));
    lines.push(new THREE.BoxGeometry(1.5, 0.001, 0.006).translate(0, 0, d));
  }
  const grid = mesh(mergeGeometries(lines), standard('#46505c', 0.5, 0.4), [0, 0.0018, 0]);
  grid.castShadow = false;
  for (const line of lines) line.dispose();

  const shape = SHAPES[at]!;
  const round = shape.sides > 12;
  // I bordi sono cordoni di plastica sovrapposti: da vicino si vedono le righe della stampa.
  const radius = shape.sides === 4 ? Math.SQRT1_2 : 0.54;
  const bead = THICK / BEADS;
  const edge = [new THREE.Vector2(0, -THICK / 2)];
  for (let i = 0; i < BEADS; i++) {
    const low = i * bead - THICK / 2;
    edge.push(new THREE.Vector2(radius - bead * 0.55, low + bead * 0.04));
    edge.push(new THREE.Vector2(radius, low + bead * 0.3), new THREE.Vector2(radius, low + bead * 0.7));
  }
  edge.push(new THREE.Vector2(radius - bead * 0.55, THICK / 2), new THREE.Vector2(0, THICK / 2));
  const turned = new THREE.LatheGeometry(edge, shape.sides, shape.sides === 4 ? Math.PI / 4 : 0);
  // Tondo liscio, oppure facce nette se il pezzo ha degli spigoli.
  const geometry = round ? turned : turned.toNonIndexed();
  if (!round) {
    turned.dispose();
    geometry.computeVertexNormals();
  }
  keep(geometry);
  // Due toni alternati: si leggono le righe della stampa.
  const filament = [0, 0.07].map((darker) => {
    const material = standard(shape.color, 0.45);
    material.color.offsetHSL(0, 0, -darker);
    return material;
  });
  // Lo strato in volo è più chiaro della pila: si vede quanto è allineato.
  const flying = filament.map((material) => {
    const light = keep(material.clone());
    light.emissive.copy(material.color);
    light.emissiveIntensity = 0.3;
    return light;
  });

  /** Uno strato: il gruppo fa le larghezze, la forma dentro può girare. */
  const slab = () => {
    const group = new THREE.Group();
    const solid = new THREE.Mesh(geometry, filament[0]);
    solid.castShadow = solid.receiveShadow = true;
    group.add(solid);
    group.visible = false;
    scene.add(group);
    return { group, solid };
  };
  const stack = Array.from({ length: layers }, slab);
  const chunk = slab();

  const place = (
    piece: ReturnType<typeof slab>,
    index: number,
    x: number,
    wx: number,
    z: number,
    wz: number,
  ) => {
    const wide = shape.profile(index / Math.max(1, layers - 1));
    piece.group.position.set(x * UNIT, BASE + THICK / 2 + index * THICK, z * UNIT);
    piece.group.scale.set(wx * UNIT * wide, 1, wz * UNIT * wide);
    piece.solid.material = filament[index % 2]!;
    piece.solid.rotation.y = (shape.sides === 4 ? 0 : Math.PI / shape.sides) + (shape.twist ?? 0) * index;
    piece.group.visible = true;
  };

  // Il primo strato ha sotto la sua base, larga quanto il pezzo intero: si vede dove fermarsi.
  const base = slab();
  const wide = shape.profile(0) * UNIT;
  base.group.position.y = BASE / 2;
  base.group.scale.set(wide * 1.06, BASE / THICK, wide * 1.06);
  base.solid.rotation.y = shape.sides === 4 ? 0 : Math.PI / shape.sides;
  base.solid.material = filament[1]!;
  base.group.visible = true;

  const dark = standard('#1f1d1b', 0.4, 0.6);
  const head = new THREE.Group();
  scene.add(head);
  mesh(new RoundedBoxGeometry(0.17, 0.11, 0.15, 2, 0.02), dark, [0, 0.135, 0], head);
  mesh(
    new THREE.ConeGeometry(0.03, 0.06, 20),
    standard('#c9a24a', 0.3, 0.9),
    [0, 0.045, 0],
    head,
  ).rotation.x = Math.PI;
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 8), dark, [0, 0.49, 0], head);

  // La riga che segna il punto giusto, per chi gioca senza fretta.
  const ink = keep(new THREE.MeshBasicMaterial({ color: '#b8ff3a', toneMapped: false }));
  const guide = mesh(new THREE.BoxGeometry(0.012, 0.006, 0.9), ink, [0, BASE + 0.004, 0]);
  guide.castShadow = false;
  guide.visible = false;

  let falling = 0;
  return {
    scene,
    camera,
    /** Da chiamare quando il resto dell'inquadratura è a posto. Torna come si smette. */
    keep: (canvas: HTMLElement, host: HTMLElement) =>
      keepInView(scene, camera, canvas, host, (base) => extremes(base, at)),
    /** Lo strato in volo, sopra l'ultimo posato. */
    show(game: Game, offset: number): void {
      pose(camera, game.placed);
      const piece = stack[game.placed];
      head.visible = !!piece;
      // Nei primi due livelli la riga guida c'è sempre.
      guide.visible = !!piece && (game.calm || at < 2);
      if (!piece) return;
      const x = game.x.center + (game.axis === 'x' ? offset : 0);
      const z = game.z.center + (game.axis === 'z' ? offset : 0);
      place(piece, game.placed, x, game.x.width, z, game.z.width);
      piece.solid.material = flying[game.placed % 2]!;
      head.position.set(x * UNIT, BASE + (game.placed + 1) * THICK, z * UNIT);
      guide.rotation.y = game.axis === 'x' ? 0 : Math.PI / 2;
      guide.position.set(game.x.center * UNIT, BASE + 0.004, game.z.center * UNIT);
    },
    /** Lo strato si ferma dov'è rimasto, e ciò che sporgeva comincia a cadere. */
    settle(game: Game, { cut, axis }: Drop, index: number): void {
      const piece = stack[index]!;
      if (game.lost) piece.group.visible = false;
      else place(piece, index, game.x.center, game.x.width, game.z.center, game.z.width);
      if (!cut) return;
      const alongX = axis === 'x';
      place(
        chunk,
        index,
        alongX ? cut.center : game.x.center,
        alongX ? cut.width : game.x.width,
        alongX ? game.z.center : cut.center,
        alongX ? game.z.width : cut.width,
      );
      chunk.group.visible = !context.reducedMotion;
      falling = 0;
    },
    fall(delta: number): void {
      if (!chunk.group.visible) return;
      falling += delta;
      chunk.group.position.y -= falling * delta * 4;
      chunk.group.rotation.z += delta * 2.5;
      if (chunk.group.position.y < 0.02) chunk.group.visible = false;
    },
    dispose(): void {
      removeRoom();
      stage.dispose();
    },
  };
}
