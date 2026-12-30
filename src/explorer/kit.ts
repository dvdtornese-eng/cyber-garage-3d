// Attrezzi per costruire modelli in codice: materiali fisici, spigoli smussati, colori nei vertici,
// geometrie unite (una mesh per finitura, così si disegna poco).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brushed, grain, softRect } from './textures';

/** 'high' curato, 'low' per PC modesti: meno segmenti e materiali più semplici. */
export type Detail = 'high' | 'low';

/**
 * 'matte' plastica opaca e vetroresina, 'gloss' plastica lucida e vernice, 'rubber' gomma,
 * 'metal' stagno, alluminio e oro lucidi, 'brushed' metallo spazzolato, 'solder' saldatura,
 * 'glow' brilla di luce propria.
 */
export type Finish = 'matte' | 'gloss' | 'rubber' | 'metal' | 'brushed' | 'solder' | 'glow';

export type Vec = readonly [number, number, number];

export interface Kit {
  readonly detail: Detail;
  /** Posizione e rotazione date a tutto ciò che si aggiunge dopo; `null` torna alle misure del disegno. */
  place(matrix: THREE.Matrix4 | null): void;
  /** Aggiunge una geometria già pronta; la geometria diventa del kit. */
  add(geometry: THREE.BufferGeometry, color: number, at?: Vec, finish?: Finish): void;
  /** Parallelepipedo con gli spigoli smussati; `radius` 0 li lascia vivi. */
  box(size: Vec, color: number, at?: Vec, finish?: Finish, radius?: number): void;
  /** Cilindro verticale con i bordi smussati. */
  cylinder(radius: number, height: number, color: number, at?: Vec, finish?: Finish, segments?: number): void;
  /** Solido di rotazione: coppie [raggio, altezza] dal basso verso l'alto. Gli spigoli restano netti. */
  lathe(
    profile: ReadonlyArray<readonly [number, number]>,
    color: number,
    at?: Vec,
    finish?: Finish,
    segments?: number,
  ): void;
  /** Filo o piedino tondo che passa per i punti; gli angoli sono arrotondati. */
  tube(points: readonly Vec[], radius: number, color: number, finish?: Finish): void;
  /** Gruppo con una mesh per ogni finitura usata. Il kit resta vuoto. */
  build(name: string): THREE.Group;
}

/** Proietta le UV dall'asse più vicino alla normale: la grana ha la stessa misura ovunque. */
function boxUV(geometry: THREE.BufferGeometry, tile: number): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [ax, ay, az] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv.set([u / tile, v / tile], i * 2);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** `scale` converte le misure di disegno in metri. */
export function createKit(scale = 1, detail: Detail = 'high'): Kit {
  const layers = new Map<Finish, THREE.BufferGeometry[]>();
  const high = detail === 'high';
  // Le texture sono condivise da tutti i pezzi fatti con questo kit; le libera la scena.
  let fineGrain: THREE.DataTexture | null = null;
  let lines: THREE.DataTexture | null = null;

  let placed: THREE.Matrix4 | null = null;

  const add: Kit['add'] = (geometry, color, at = [0, 0, 0], finish = 'matte') => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.clearGroups();
    flat.translate(at[0], at[1], at[2]);
    if (placed) flat.applyMatrix4(placed);
    boxUV(flat, 1.1);
    flat.scale(scale, scale, scale);
    const { r, g, b } = new THREE.Color(color);
    const count = flat.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const list = layers.get(finish) ?? [];
    list.push(flat);
    layers.set(finish, list);
  };

  function material(finish: Finish): THREE.Material {
    if (finish === 'glow') return new THREE.MeshBasicMaterial({ vertexColors: true });
    const surface = {
      matte: { roughness: 0.62, metalness: 0, relief: 0.006 },
      gloss: { roughness: 0.3, metalness: 0, relief: 0.002 },
      rubber: { roughness: 0.85, metalness: 0, relief: 0.01 },
      metal: { roughness: 0.28, metalness: 1, relief: 0.0015 },
      brushed: { roughness: 0.48, metalness: 1, relief: 0.003 },
      solder: { roughness: 0.4, metalness: 0.92, relief: 0.012 },
    }[finish];
    const options: THREE.MeshStandardMaterialParameters = {
      vertexColors: true,
      roughness: surface.roughness,
      metalness: surface.metalness,
    };
    // In qualità bassa mancano i riflessi: un metallo pieno verrebbe nero.
    if (!high) return new THREE.MeshStandardMaterial({ ...options, metalness: surface.metalness * 0.35 });
    const map = finish === 'brushed' ? (lines ??= brushed()) : (fineGrain ??= grain());
    Object.assign(options, { roughnessMap: map, bumpMap: map, bumpScale: surface.relief * scale * 40 });
    if (finish !== 'gloss') return new THREE.MeshStandardMaterial(options);
    return new THREE.MeshPhysicalMaterial({ ...options, clearcoat: 0.8, clearcoatRoughness: 0.25 });
  }

  const radial = (segments: number) => (high ? segments : Math.max(8, Math.round(segments * 0.6)));

  const kit: Kit = {
    detail,
    add,
    place(matrix) {
      placed = matrix;
    },
    box(size, color, at, finish, radius) {
      const [w, h, d] = size;
      const smallest = Math.min(w, h, d);
      const rounded = Math.min(radius ?? Math.min(0.05, smallest * 0.2), smallest / 2.1);
      // Sotto una certa misura lo smusso non si vede: si risparmiano triangoli.
      const bevel = rounded > 0.006 && smallest > 0.03;
      add(
        bevel
          ? new RoundedBoxGeometry(w, h, d, high && rounded > 0.06 ? 3 : 1, rounded)
          : new THREE.BoxGeometry(w, h, d),
        color,
        at,
        finish,
      );
    },
    cylinder(radius, height, color, at, finish, segments = 24) {
      const bevel = Math.min(radius * 0.18, height * 0.25, 0.04);
      const half = height / 2;
      kit.lathe(
        [
          [0, -half],
          [radius - bevel, -half],
          [radius, -half + bevel],
          [radius, half - bevel],
          [radius - bevel, half],
          [0, half],
        ],
        color,
        at,
        finish,
        segments,
      );
    },
    lathe(profile, color, at, finish, segments = 24) {
      const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
      const raw = new THREE.LatheGeometry(points, radial(segments));
      const creased = toCreasedNormals(raw, Math.PI / 5);
      if (creased !== raw) raw.dispose();
      add(creased, color, at, finish);
    },
    tube(points, radius, color, finish = 'metal') {
      const vectors = points.map((p) => new THREE.Vector3(...p));
      const path = new THREE.CurvePath<THREE.Vector3>();
      let from = vectors[0]!;
      for (let i = 1; i < vectors.length; i++) {
        const corner = vectors[i]!;
        const next = vectors[i + 1];
        if (!next) {
          path.add(new THREE.LineCurve3(from, corner));
          break;
        }
        const round = Math.min(radius * 3, from.distanceTo(corner) / 2, corner.distanceTo(next) / 2);
        const before = corner.clone().add(from.clone().sub(corner).setLength(round));
        const after = corner.clone().add(next.clone().sub(corner).setLength(round));
        path.add(new THREE.LineCurve3(from, before));
        path.add(new THREE.QuadraticBezierCurve3(before, corner, after));
        from = after;
      }
      const segments = (vectors.length - 1) * (high ? 14 : 8);
      add(new THREE.TubeGeometry(path, segments, radius, high ? 10 : 6), color, [0, 0, 0], finish);
    },
    build(name) {
      const group = new THREE.Group();
      group.name = name;
      for (const [finish, list] of layers) {
        const merged = mergeGeometries(list)!;
        list.forEach((geometry) => geometry.dispose());
        const mesh = new THREE.Mesh(merged, material(finish));
        mesh.userData.finish = finish;
        mesh.castShadow = finish !== 'glow';
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      layers.clear();
      return group;
    },
  };
  return kit;
}

/** Ombra di contatto sotto un pezzo appoggiato: larghezza, profondità e altezza nelle unità della scena. */
export function contactShadow(width: number, depth: number, y = 0.002, strength = 0.55): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: softRect(),
      transparent: true,
      opacity: strength,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.position.y = y;
  mesh.renderOrder = -1;
  // Non si tocca con il mouse.
  mesh.raycast = () => {};
  return mesh;
}

/** Alone tondo sfumato, disegnato senza canvas: serve per bagliori. */
export function softDisc(color: number, strength = 1): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const { r, g, b } = new THREE.Color(color).convertLinearToSRGB();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const alpha = Math.max(0, 1 - distance) ** 2 * strength;
      data.set([r * 255, g * 255, b * 255, Math.min(255, alpha * 255)], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
