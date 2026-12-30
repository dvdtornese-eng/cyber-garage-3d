import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Triple = readonly [x: number, y: number, z: number];

/** Disegna su un canvas e ne fa una texture. */
export function canvasTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Pochi materiali per tutta l'area: il colore sta nei vertici. */
export function createMaterials() {
  const halo = canvasTexture(64, 64, (c) => {
    const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(1, '#000');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 64, 64);
  });
  return {
    matte: new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    /** Ciò che «emette luce»: non riceve ombre né illuminazione. */
    glow: new MeshBasicMaterial({ vertexColors: true }),
    halo: new MeshBasicMaterial({
      vertexColors: true,
      map: halo,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  };
}
export type Materials = ReturnType<typeof createMaterials>;

const matrix = new Matrix4();
const quaternion = new Quaternion();
const euler = new Euler();
const color = new Color();
const one = new Vector3(1, 1, 1);
const position = new Vector3();

/** Raccoglie pezzi colorati e li fonde in una sola mesh. */
export class Batch {
  private readonly parts: BufferGeometry[] = [];

  /** Con `keepUv` le coordinate della texture restano quelle del pezzo. */
  constructor(private readonly keepUv = false) {}

  add(source: BufferGeometry, tint: string, at: Triple = [0, 0, 0], rotation: Triple = [0, 0, 0]): this {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    if (!this.keepUv) geometry.deleteAttribute('uv');
    quaternion.setFromEuler(euler.set(...rotation));
    geometry.applyMatrix4(matrix.compose(position.set(...at), quaternion, one));
    color.set(tint);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    this.parts.push(geometry);
    return this;
  }

  box(size: Triple, tint: string, at: Triple, rotation?: Triple): this {
    return this.add(new BoxGeometry(...size), tint, at, rotation);
  }

  /** Scatola con spigoli smussati, per i volumi vicini al giocatore. */
  soft(size: Triple, tint: string, at: Triple, radius = 0.04, rotation?: Triple): this {
    const [w, h, d] = size;
    const geometry = new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w / 2, h / 2, d / 2));
    // RoundedBoxGeometry porta già i gruppi: qui non servono.
    geometry.clearGroups();
    return this.add(geometry, tint, at, rotation);
  }

  cyl(
    top: number,
    bottom: number,
    height: number,
    tint: string,
    at: Triple,
    rotation?: Triple,
    sides = 10,
  ): this {
    return this.add(new CylinderGeometry(top, bottom, height, sides), tint, at, rotation);
  }

  cone(radius: number, height: number, tint: string, at: Triple, rotation?: Triple, sides = 8): this {
    return this.add(new ConeGeometry(radius, height, sides), tint, at, rotation);
  }

  /** Rettangolo a una sola faccia, rivolto verso +Z prima della rotazione. */
  plane(width: number, height: number, tint: string, at: Triple, rotation?: Triple): this {
    return this.add(new PlaneGeometry(width, height), tint, at, rotation);
  }

  /** Aggiunge pezzi già colorati e posizionati. */
  merge(geometry: BufferGeometry): void {
    this.parts.push(geometry);
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  mesh(material: Material, shadows: 'cast' | 'receive' | 'none' = 'none'): Mesh {
    const geometry = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadows === 'cast';
    mesh.receiveShadow = shadows !== 'none';
    return mesh;
  }
}

/** Numeri ripetibili: la stanza è uguale a ogni visita. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
