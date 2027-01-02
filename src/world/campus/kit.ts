import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Mesh,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaced, type SurfaceKind } from '../../rendering/surfaces';
import { onPhone } from './phone';

/** Colori della piazza: caldi, con accenti ciano e ambra. */
export const C = {
  wall: '#d9cfbd',
  trim: '#e9e3d6',
  dark: '#3d4a5c',
  navy: '#1f3a5f',
  cyan: '#38c6e8',
  amber: '#f2a93b',
  wood: '#b9824f',
  woodDark: '#8a5d38',
  stone: '#bdb4a5',
  soil: '#6b5240',
  grass: '#6f9a45',
  leaf: '#5fa044',
  leafLight: '#86b94a',
  pave: '#b9ad99',
  avenue: '#a98d6e',
  accent: '#84796a',
};

/** Di che cosa è fatto ogni colore; il resto è vernice. */
const MADE_OF: Record<string, SurfaceKind> = {
  [C.wall]: 'plaster',
  [C.trim]: 'concrete',
  [C.dark]: 'metal',
  [C.navy]: 'fabric',
  '#3f7fb5': 'fabric',
  [C.wood]: 'wood',
  [C.woodDark]: 'wood',
  '#c8986a': 'wood',
  [C.stone]: 'stone',
  [C.soil]: 'bark',
  [C.grass]: 'grass',
  '#7aa64c': 'grass',
  '#628c3f': 'grass',
  [C.leaf]: 'grass',
  [C.leafLight]: 'grass',
  '#3f8a4a': 'grass',
  '#4f9a4c': 'grass',
  [C.pave]: 'paving',
  [C.avenue]: 'paving',
  [C.accent]: 'stone',
  '#e3d3b0': 'stone',
};

/** Geometria colorata per vertice, pronta da unire: tante forme, un solo materiale. */
export function paint(
  geometry: BufferGeometry,
  color: string,
  kind: SurfaceKind = MADE_OF[color] ?? 'paint',
): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.clearGroups();
  surfaced(flat, kind);
  const { r, g, b } = new Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  return flat;
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('Geometrie non unibili');
  for (const part of parts) part.dispose();
  return merged;
}

/** Raccoglie pezzi e ne fa una sola mesh. `y` è il centro del pezzo. */
export class Batch {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, color: string, x = 0, y = 0, z = 0, rotationY = 0): void {
    if (rotationY) geometry.rotateY(rotationY);
    this.parts.push(paint(geometry, color).translate(x, y, z));
  }

  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, rotationY = 0): void {
    this.add(new BoxGeometry(w, h, d), color, x, y, z, rotationY);
  }

  cylinder(
    top: number,
    bottom: number,
    h: number,
    color: string,
    x: number,
    y: number,
    z: number,
    segments = 12,
  ): void {
    // Sul telefono i pali sottili hanno sei facce, i tamburi medi dieci.
    const wide = Math.max(top, bottom);
    const most = onPhone(segments, wide < 0.12 ? 6 : wide < 0.6 ? 10 : 20);
    this.add(new CylinderGeometry(top, bottom, h, Math.min(segments, most)), color, x, y, z);
  }

  /** Lastra con pianta a rettangolo arrotondato, dalla quota `y` alta `h`. */
  slab(w: number, d: number, r: number, h: number, color: string, x: number, y: number, z: number): void {
    const geometry = new ExtrudeGeometry(roundedRect(w, d, r), {
      depth: h,
      bevelEnabled: false,
      curveSegments: onPhone(5, 3),
    });
    this.add(geometry.rotateX(-Math.PI / 2), color, x, y, z);
  }

  mesh(material: Material, shadows: 'cast' | 'receive' | 'none' = 'cast'): Mesh {
    const mesh = new Mesh(merge(this.parts.splice(0)), material);
    mesh.castShadow = shadows === 'cast';
    mesh.receiveShadow = shadows !== 'none';
    return mesh;
  }
}

export function roundedRect(w: number, h: number, r: number): Shape {
  const x = -w / 2;
  const y = -h / 2;
  return new Shape()
    .moveTo(x + r, y)
    .lineTo(x + w - r, y)
    .quadraticCurveTo(x + w, y, x + w, y + r)
    .lineTo(x + w, y + h - r)
    .quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    .lineTo(x + r, y + h)
    .quadraticCurveTo(x, y + h, x, y + h - r)
    .lineTo(x, y + r)
    .quadraticCurveTo(x, y, x + r, y);
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat = false,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Caso ripetibile: la piazza è uguale a ogni visita. */
export function random(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
