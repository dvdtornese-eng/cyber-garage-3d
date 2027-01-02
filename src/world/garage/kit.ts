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
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type Box3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AreaDefinition, GameContext, ModelScope, PlacedRoom } from '../../contracts';
import type { RoomLight } from './lights';
import type { Facade } from './windows';
import { surfaced, withSurfaces, type SurfaceKind } from '../../rendering/surfaces';
import { isPhone } from '../../rendering/device';

export type Triple = readonly [x: number, y: number, z: number];

/** Disegna su un canvas e ne fa una texture. */
export function canvasTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): CanvasTexture {
  // Sul telefono le tele più larghe di 512 px scendono a 512: stesso disegno, in scala.
  const scale = isPhone() && width > 512 ? 512 / width : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d')!;
  context.scale(scale, scale);
  draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const of = (kind: SurfaceKind, ...colors: string[]) => colors.map((tint) => [tint, kind] as const);
/** Di che cosa è fatto ogni colore; il resto è vernice o plastica. */
const MADE_OF = new Map<string, SurfaceKind>([
  ...of('metal', '#3b4356', '#333a48', '#3a4254', '#7b8494', '#9aa5b8', '#8fa3b8', '#54657c', '#d7b35a'),
  ...of(
    'wood',
    '#a9774a',
    '#c6935c',
    '#b9834f',
    '#8a6242',
    '#d8b584',
    '#a9633a',
    '#6b4a30',
    '#eda04c',
    '#c4752f',
  ),
  ...of('plaster', '#cfc2ad', '#6d6257', '#c4704a'),
  ...of('brick', '#4a5a73'),
  ...of('fabric', '#3f7f8f', '#2f5f6c', '#4d94a3', '#c9804a', '#d6905a', '#e0a447'),
  ...of('grass', '#3e8a55', '#55a065', '#2f7350'),
  ...of('bark', '#4a3426'),
  ...of('stone', '#d8cbb4', '#ece7da'),
]);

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
    matte: withSurfaces(new MeshStandardMaterial({ vertexColors: true })),
    /** Ciò che «emette luce»: non riceve ombre né illuminazione. */
    glow: new MeshBasicMaterial({ vertexColors: true, color: new Color().setScalar(1.7) }),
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

  add(
    source: BufferGeometry,
    tint: string,
    at: Triple = [0, 0, 0],
    rotation: Triple = [0, 0, 0],
    kind: SurfaceKind = MADE_OF.get(tint) ?? 'paint',
  ): this {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    if (!this.keepUv) surfaced(geometry, kind);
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
  plane(
    width: number,
    height: number,
    tint: string,
    at: Triple,
    rotation?: Triple,
    kind?: SurfaceKind,
  ): this {
    return this.add(new PlaneGeometry(width, height), tint, at, rotation, kind);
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

/** Righe di «codice» che scorrono sui monitor accesi. */
export function codeTexture(): CanvasTexture {
  const texture = canvasTexture(256, 256, (c) => {
    const random = seeded(5);
    c.fillStyle = '#0d2236';
    c.fillRect(0, 0, 256, 256);
    for (let y = 8; y < 256; y += 16) {
      let x = 12 + Math.floor(random() * 3) * 20;
      while (x < 200) {
        const width = 12 + random() * 44;
        c.fillStyle = ['#5ee8ff', '#7dff9a', '#ffd27a', '#9bb8ff'][Math.floor(random() * 4)]!;
        c.fillRect(x, y, width, 6);
        x += width + 10;
        if (random() > 0.6) break;
      }
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Come si guarda una stanza: da dentro, attraverso le porte da lontano o da molto lontano, dall'alto da vicino o con tutta la pianta. */
export type View = 'inside' | 'across' | 'distant' | 'remote' | 'near' | 'far';
export type Trim = (view: View) => void;
/** Una parte di stanza e lo spazio che occupa nel mondo. */
export type Piece = { readonly mesh: Mesh; readonly box: Box3 };

/** Ciò che una stanza mette nella scena, in metri dal centro del suo pavimento. */
export interface RoomInstance {
  objects: Object3D[];
  /** Bordo dei muri tagliati, da `buildShell`. */
  rim: Object3D;
  /** Toglie dal disegno ciò che da lì non si vedrebbe comunque. */
  trim?: Trim;
  /** I pezzi delle mesh più pesanti: si disegnano solo quelli che la porta scopre. */
  pieces?: readonly Piece[];
  /** I vetri da cui si vede fuori. */
  glass?: readonly Mesh[];
  /** Da che parte danno: la piazza davanti, se non si dice altro. */
  facade?: Facade;
  /** Al massimo tre. */
  lights: readonly RoomLight[];
  /** Movimento delle parti decorative; `time` in secondi. */
  animate?(time: number): void;
  /** A ogni fotogramma anche col movimento ridotto: ciò che succede muovendosi. */
  watch?(): void;
}

export interface RoomTools {
  game: GameContext;
  definition: AreaDefinition;
  room: PlacedRoom;
  materials: Materials;
  models: ModelScope;
}

/** src/world/garage/rooms/<id>/index.ts: `export default` di una RoomFactory. */
export type RoomFactory = (tools: RoomTools) => Promise<RoomInstance>;
