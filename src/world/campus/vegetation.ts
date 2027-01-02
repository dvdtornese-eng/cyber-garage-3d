// Il verde della piazza: alberi con tronco che si divide e chioma a schede di foglie, siepi, graminacee,
// fiori, foglie cadute, griglie in ghisa e vasche in corten. Le foglie nascono da un foglio disegnato qui
// (nessun file), ritagliato con alphaTest; ogni famiglia di piante è una sola InstancedMesh.

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  DoubleSide,
  ExtrudeGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Path,
  PlaneGeometry,
  RingGeometry,
  ShaderChunk,
  SRGBColorSpace,
  Vector3,
  type Group,
} from 'three';
import { layout } from '../../content/areas/campus';
import { withSurfaces } from '../../rendering/surfaces';
import { merge, paint, random, roundedRect } from './kit';
import { onPhone } from './phone';

type Rand = () => number;

// ---------------------------------------------------------------------------
// Il foglio delle foglie
// ---------------------------------------------------------------------------

const SIZE = 1024;
/** Zone del foglio, in pixel: x, y (dall'alto), larghezza, altezza. */
const SHEET = {
  broad: [0, 0, 320, 320],
  narrow: [320, 0, 320, 320],
  small: [640, 0, 320, 320],
  dense: [0, 320, 320, 320],
  daisy: [320, 320, 160, 256],
  spike: [480, 320, 160, 256],
  grass: [640, 320, 320, 512],
  bark: [0, 640, 256, 384],
  fallen: [320, 840, 160, 160],
} as const;
type Sprite = keyof typeof SHEET;

const hsl = (h: number, s: number, l: number): string => `hsl(${h} ${s}% ${l}%)`;

function leaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.35, -width, length, 0);
  ctx.quadraticCurveTo(length * 0.45, width, 0, 0);
  ctx.fill();
  // Mezza foglia in ombra e nervatura chiara: ogni foglia ha un suo volume.
  ctx.fillStyle = 'rgba(0, 25, 5, 0.2)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.45, width, length, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(225, 240, 160, 0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.85, 0);
  ctx.stroke();
  ctx.restore();
}

/** Un mazzetto di foglie su rametti, dal contorno frastagliato. */
function cluster(
  ctx: CanvasRenderingContext2D,
  rand: Rand,
  count: number,
  length: number,
  width: number,
  hue: number,
): void {
  const c = 160;
  const phase = rand() * 6;
  const reach = (a: number) => (c - length * 0.75) * (0.82 + 0.18 * Math.sin(a * 5 + phase));
  ctx.strokeStyle = '#4d3a24';
  ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand();
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.quadraticCurveTo(
      c + Math.cos(a + 0.4) * 50,
      c + Math.sin(a + 0.4) * 50,
      c + Math.cos(a) * reach(a) * 0.9,
      c + Math.sin(a) * reach(a) * 0.9,
    );
    ctx.stroke();
  }
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = reach(a) * Math.sqrt(rand());
    // Le prime stanno sotto e sono più scure.
    const light = 22 + (i / count) * 20 + rand() * 9;
    leaf(
      ctx,
      c + Math.cos(a) * (r - length * 0.3),
      c + Math.sin(a) * (r - length * 0.3),
      a + (rand() - 0.5) * 2.2,
      length * (0.75 + rand() * 0.4),
      width * (0.8 + rand() * 0.4),
      hsl(hue + (rand() - 0.5) * 18, 40 + rand() * 14, light),
    );
  }
}

function grassSprite(ctx: CanvasRenderingContext2D, rand: Rand): void {
  const blade = (tipX: number, tipY: number, width: number, color: string) => {
    const base = 160 + (rand() - 0.5) * 60;
    const midX = base + (tipX - base) * 0.25;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(base - width, 512);
    ctx.quadraticCurveTo(midX - width * 0.6, tipY + 120, tipX, tipY);
    ctx.quadraticCurveTo(midX + width * 0.6, tipY + 130, base + width, 512);
    ctx.fill();
  };
  for (let i = 0; i < 75; i++)
    blade(
      20 + rand() * 280,
      60 + rand() * 250,
      3 + rand() * 3.5,
      hsl(62 + rand() * 40, 34 + rand() * 20, 26 + rand() * 26),
    );
  // Pennacchi color paglia in cima agli steli più alti.
  for (let i = 0; i < 16; i++) {
    const x = 40 + rand() * 240;
    const y = 30 + rand() * 90;
    blade(x, y + 30, 1.8, '#a8955a');
    for (let k = 0; k < 16; k++)
      leaf(
        ctx,
        x + (rand() - 0.5) * 10,
        y + k * 3.6,
        -1.57 + (rand() - 0.5) * 1.3,
        15,
        3.5,
        hsl(40 + rand() * 8, 40, 58 + rand() * 18),
      );
  }
}

/** Piantine fiorite: foglie e steli verdi, petali grigio chiaro che prendono il colore dell'istanza. */
function flowerSprite(ctx: CanvasRenderingContext2D, rand: Rand, kind: 'daisy' | 'spike'): void {
  for (let i = 0; i < 44; i++)
    leaf(
      ctx,
      80 + (rand() - 0.5) * 50,
      256,
      -1.57 + (rand() - 0.5) * 2.4,
      34 + rand() * 50,
      7 + rand() * 5,
      hsl(88 + rand() * 30, 45, 22 + rand() * 18),
    );
  for (let i = 0; i < (kind === 'daisy' ? 9 : 11); i++) {
    const x = 26 + rand() * 108;
    const y = (kind === 'daisy' ? 40 : 30) + rand() * 110;
    ctx.strokeStyle = '#4f7030';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(80 + (rand() - 0.5) * 30, 256);
    ctx.quadraticCurveTo(x, 190, x, y);
    ctx.stroke();
    if (kind === 'daisy') {
      const size = 13 + rand() * 6;
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2 + rand() * 0.2;
        ctx.fillStyle = hsl(0, 0, 80 + rand() * 18);
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * size * 0.6, y + Math.sin(a) * size * 0.42, size * 0.55, 3.2, a, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#c4871c';
      ctx.beginPath();
      ctx.ellipse(x, y, 5, 4, 0, 0, 7);
      ctx.fill();
    } else
      for (let k = 0; k < 16; k++) {
        ctx.fillStyle = hsl(0, 0, 62 + rand() * 34);
        ctx.beginPath();
        ctx.ellipse(x + (rand() - 0.5) * (4 + k * 0.7), y + k * 4, 4, 5.5, 0, 0, 7);
        ctx.fill();
      }
  }
}

function barkSprite(ctx: CanvasRenderingContext2D, rand: Rand): void {
  ctx.fillStyle = '#756454';
  ctx.fillRect(0, 0, 256, 384);
  for (let i = 0; i < 520; i++) {
    const x = rand() * 256;
    const y = rand() * 384 - 20;
    ctx.strokeStyle = hsl(22 + rand() * 18, 10 + rand() * 12, 26 + rand() * 24);
    ctx.lineWidth = 1 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 6 * rand() - 3, y + 12, x + 8 * rand() - 4, y + 24, x + 6 * rand() - 3, y + 40);
    ctx.stroke();
  }
}

function fallenSprite(ctx: CanvasRenderingContext2D): void {
  leaf(ctx, 14, 80, 0, 138, 58, '#d9b463');
  ctx.strokeStyle = '#8a6a2c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 82);
  ctx.lineTo(130, 80);
  for (let x = 40; x < 120; x += 20)
    for (const side of [-1, 1]) {
      ctx.moveTo(x, 80);
      ctx.lineTo(x + 22, 80 + side * 22);
    }
  ctx.stroke();
}

/**
 * Disegna il foglio e prepara a mano le sue riduzioni: i pixel trasparenti prendono il colore delle
 * foglie (niente aloni neri) e l'opacità cresce con la distanza, così le chiome non si svuotano.
 */
function leafSheet(): DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const rand = random(48271);
  const draw: Record<Sprite, () => void> = {
    broad: () => cluster(ctx, rand, 85, 52, 19, 90),
    narrow: () => cluster(ctx, rand, 110, 46, 12, 78),
    small: () => cluster(ctx, rand, 150, 33, 14, 100),
    dense: () => cluster(ctx, rand, 300, 27, 12, 108),
    daisy: () => flowerSprite(ctx, rand, 'daisy'),
    spike: () => flowerSprite(ctx, rand, 'spike'),
    grass: () => grassSprite(ctx, rand),
    bark: () => barkSprite(ctx, rand),
    fallen: () => fallenSprite(ctx),
  };
  for (const name of Object.keys(SHEET) as Sprite[]) {
    const [x, y, w, h] = SHEET[name];
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(1, 1, w - 2, h - 2);
    ctx.clip();
    draw[name]();
    ctx.restore();
  }

  const base = new Uint8Array(ctx.getImageData(0, 0, SIZE, SIZE).data);
  for (const [x, y, w, h] of Object.values(SHEET)) {
    const sum = [0, 0, 0];
    let count = 0;
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const at = (j * SIZE + i) * 4;
        if (base[at + 3]! < 200) continue;
        for (let k = 0; k < 3; k++) sum[k]! += base[at + k]!;
        count++;
      }
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const at = (j * SIZE + i) * 4;
        if (base[at + 3]! > 8) continue;
        for (let k = 0; k < 3; k++) base[at + k] = sum[k]! / count;
      }
  }

  const mipmaps = [{ data: base, width: SIZE, height: SIZE }];
  let source = base;
  for (let size = SIZE / 2, level = 1; size >= 1; size /= 2, level++) {
    const next = new Uint8Array(size * size * 4);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const from = (j * size * 2 + i) * 8;
        const quad = [from, from + 4, from + size * 8, from + size * 8 + 4];
        let alpha = 0;
        for (const q of quad) alpha += source[q + 3]!;
        const to = (j * size + i) * 4;
        for (let k = 0; k < 3; k++) {
          let value = 0;
          for (const q of quad) value += source[q + k]! * (alpha ? source[q + 3]! : 1);
          next[to + k] = value / (alpha || 4);
        }
        next[to + 3] = alpha / 4;
      }
    source = next;
    const boosted = new Uint8Array(next);
    const gain = 1 + Math.min(level, 5) * 0.2;
    for (let i = 3; i < boosted.length; i += 4) boosted[i] = Math.min(255, boosted[i]! * gain);
    mipmaps.push({ data: boosted, width: size, height: size });
  }

  // Sul telefono si parte dalla prima riduzione: metà lato, un quarto del peso.
  const levels = onPhone(mipmaps, mipmaps.slice(1));
  const texture = new DataTexture(levels[0]!.data, levels[0]!.width, levels[0]!.height);
  texture.mipmaps = levels;
  texture.generateMipmaps = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Un materiale per tutte le piante. Le normali delle schede puntano fuori dalla chioma anche viste
 * da dietro, così il fogliame è illuminato come un volume morbido e non come tanti cartoncini.
 */
function foliageMaterial(map: DataTexture, petals = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map,
    // Nei fiori il colore dell'istanza tinge solo i petali (grigi nel disegno), non le foglie.
    vertexColors: !petals,
    side: DoubleSide,
    alphaTest: 0.45,
    alphaToCoverage: true,
    roughness: 0.85,
    // Un poco di luce propria: le foglie vere lasciano passare il sole.
    emissive: '#1a2008',
    emissiveMap: map,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
    );
    if (petals)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `
        float high = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float low = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float petal = 1.0 - smoothstep(0.2, 0.5, (high - low) / max(high, 0.001));
        diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, petal);`,
      );
  };
  material.customProgramCacheKey = () => (petals ? 'vegetation-petals' : 'vegetation');
  return material;
}

// ---------------------------------------------------------------------------
// Forme: schede e rami
// ---------------------------------------------------------------------------

type RGB = readonly [number, number, number];
/** Normale e colore di un vertice di una scheda. */
type Light = (p: Vector3) => { normal: Vector3; color: RGB };

const UP = new Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const randomDirection = (rand: Rand) => vec(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
/** Per le piante basse: normale dritta in alto, colore pieno. */
const flatLight: Light = () => ({ normal: UP, color: [1, 1, 1] });

/** Raccoglie schede e rami di una pianta e ne fa una geometria sola. */
class Plant {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];
  /** Triangoli disegnati solo dalla telecamera: l'ombra ne fa a meno. */
  private readonly unshaded: number[] = [];
  /** Se falso, ciò che si aggiunge non fa ombra. */
  shadow = true;

  private vertex(p: Vector3, n: Vector3, u: number, v: number, c: RGB): void {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u / SIZE, v / SIZE);
    this.color.push(...c);
  }

  /** Striscia di schede lungo una spina (dal basso all'alto): con due punti è un quadrilatero. */
  strip(spine: readonly Vector3[], halfWidth: Vector3, sprite: Sprite, light: Light): void {
    const [x, y, w, h] = SHEET[sprite];
    const start = this.position.length / 3;
    spine.forEach((point, row) => {
      const v = y + h - 2 - (row / (spine.length - 1)) * (h - 4);
      for (const side of [-1, 1]) {
        const p = point.clone().addScaledVector(halfWidth, side);
        const { normal, color } = light(p);
        this.vertex(p, normal, side < 0 ? x + 2 : x + w - 2, v, color);
      }
      if (row === 0) return;
      const a = start + (row - 1) * 2;
      (this.shadow ? this.index : this.unshaded).push(a, a + 1, a + 3, a, a + 3, a + 2);
    });
  }

  /** Scheda quadrata al centro `at`, rivolta verso `facing`, ruotata di `roll`. */
  card(at: Vector3, facing: Vector3, roll: number, size: number, sprite: Sprite, light: Light): void {
    const side = vec().crossVectors(Math.abs(facing.y) > 0.95 ? vec(1) : UP, facing);
    side.normalize().applyAxisAngle(facing, roll);
    const up = vec()
      .crossVectors(facing, side)
      .multiplyScalar(size / 2);
    this.strip([at.clone().sub(up), at.clone().add(up)], side.multiplyScalar(size / 2), sprite, light);
  }

  /** Ramo affusolato lungo una linea di punti, con la corteccia del foglio. */
  branch(points: readonly Vector3[], radii: readonly number[], sides: number): void {
    const [x, y, w, h] = SHEET.bark;
    const start = this.position.length / 3;
    let length = 0;
    // Un solo riferimento per tutto il ramo: se cambia da un anello all'altro il tubo si attorciglia.
    const course = vec()
      .subVectors(points[points.length - 1]!, points[0]!)
      .normalize();
    const reference = Math.abs(course.x) < 0.8 ? vec(1) : vec(0, 0, 1);
    points.forEach((point, row) => {
      const next = points[row + 1] ?? point;
      const previous = points[row - 1] ?? point;
      const axis = vec().subVectors(next, previous).normalize();
      const u = vec().crossVectors(reference, axis).normalize();
      const v = vec().crossVectors(axis, u);
      length += point.distanceTo(previous);
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        const p = point.clone().addScaledVector(n, radii[row]!);
        const shade = 0.75 + 0.35 * clamp(p.y * 2);
        const down = y + 2 + Math.min(1, length / 3) * (h - 4);
        this.vertex(p, n, x + 2 + (i / sides) * (w - 4), down, [shade, shade, shade]);
      }
      if (row === 0) return;
      for (let i = 0; i < sides; i++) {
        const a = start + (row - 1) * (sides + 1) + i;
        const b = a + sides + 1;
        (this.shadow ? this.index : this.unshaded).push(a, a + 1, b + 1, a, b + 1, b);
      }
    });
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    geometry.setIndex(this.index.concat(this.unshaded));
    geometry.userData.shadowCount = this.index.length;
    return geometry;
  }
}

interface TreeSpec {
  /** Quota a cui il tronco si divide e raggio del fusto. */
  fork: number;
  radius: number;
  /** Chioma: quota del centro, raggio in pianta e in altezza. */
  center: number;
  wide: number;
  high: number;
  clumps: number;
  cards: number;
  card: number;
  sprite: Sprite;
  tint: RGB;
}

/** Tre varianti: tiglio tondo, betulla alta, acero basso e largo. */
const TREES: readonly TreeSpec[] = [
  {
    fork: 1.65,
    radius: 0.17,
    center: 3.3,
    wide: 1.7,
    high: 1.4,
    clumps: 17,
    cards: 17,
    card: 0.76,
    sprite: 'broad',
    tint: [1.1, 1.12, 1],
  },
  {
    fork: 1.6,
    radius: 0.13,
    center: 3.8,
    wide: 1.15,
    high: 2.05,
    clumps: 17,
    cards: 15,
    card: 0.69,
    sprite: 'narrow',
    tint: [1.4, 1.3, 0.85],
  },
  {
    fork: 1.25,
    radius: 0.2,
    center: 2.75,
    wide: 1.95,
    high: 1.05,
    clumps: 16,
    cards: 17,
    card: 0.72,
    sprite: 'small',
    tint: [1, 1.08, 1],
  },
];

function tree(spec: TreeSpec, seed: number): BufferGeometry {
  const { fork, radius, center, wide, high } = spec;
  const rand = random(seed);
  const plant = new Plant();
  const heart = vec(0, center, 0);

  // Dove stanno i ciuffi: sparsi a spirale sull'ellissoide, con buchi e sporgenze.
  const clumps = Array.from({ length: spec.clumps }, (_, i) => {
    const y = 1 - (i / (spec.clumps - 1)) * 1.65;
    const a = i * 2.4 + rand() * 0.8;
    const ring = Math.sqrt(Math.max(0, 1 - y * y * 0.9));
    const reach = i % 5 === 4 ? 0.25 : 0.6 + rand() * 0.35;
    return vec(
      Math.sin(a) * ring * wide * reach,
      center + y * high * reach,
      Math.cos(a) * ring * wide * reach,
    );
  });

  // Tronco con il piede allargato, poi branche e rami fino a ogni ciuffo.
  const lean = vec((rand() - 0.5) * 0.14, fork, (rand() - 0.5) * 0.14);
  const knee = vec(-lean.x * 0.5, fork * 0.55, -lean.z * 0.5);
  plant.branch(
    [vec(), vec(0, 0.22, 0), knee, lean],
    [radius * 1.55, radius * 1.02, radius * 0.88, radius * 0.75],
    onPhone(7, 5),
  );
  const limbs = 4;
  const sector = (c: Vector3) => Math.floor((Math.atan2(c.x, c.z) / (Math.PI * 2) + 0.5) * limbs) % limbs;
  for (let limb = 0; limb < limbs; limb++) {
    const mine = clumps.filter((c) => sector(c) === limb);
    if (!mine.length) continue;
    const goal = mine.reduce((sum, c) => sum.add(c), vec()).divideScalar(mine.length);
    const from = vec().lerpVectors(knee, lean, 0.7 + rand() * 0.3);
    const end = from.clone().lerp(goal, 0.6);
    const elbow = from.clone().lerp(end, 0.5);
    elbow.y += 0.12;
    elbow.x += (rand() - 0.5) * 0.2;
    plant.branch([from, elbow, end], [radius * 0.55, radius * 0.43, radius * 0.32], onPhone(5, 4));
    for (const clump of mine) {
      // I rametti stanno dentro la chioma: la loro ombra non si distingue.
      plant.shadow = false;
      plant.branch([end, clump], [radius * 0.25, radius * 0.05], 3);
      plant.shadow = true;
    }
  }
  plant.branch(
    [lean, vec(0.05, center, -0.04), vec(0, center + high * 0.6, 0)],
    [radius * 0.58, radius * 0.32, radius * 0.06],
    5,
  );

  // Sul telefono meno schede e più grandi: la chioma copre lo stesso.
  const cards = onPhone(spec.cards, Math.round(spec.cards * 0.6));
  for (const clump of clumps) {
    const size = 0.42 + rand() * 0.16;
    for (let i = 0; i < cards; i++) {
      const out = randomDirection(rand);
      const at = clump.clone().addScaledVector(out, size * (0.35 + 0.75 * Math.sqrt(rand())));
      const facing = at.clone().sub(heart).normalize().multiplyScalar(0.6).add(out);
      facing.addScaledVector(randomDirection(rand), 0.8).normalize();
      const bright = 0.85 + rand() * 0.3;
      // Una scheda su tre basta a disegnare un'ombra screziata.
      plant.shadow = i % 3 === 0;
      plant.card(
        at,
        facing,
        rand() * 6.3,
        spec.card * onPhone(1, 1.28) * (0.8 + rand() * 0.4),
        spec.sprite,
        (p) => {
          const q = vec((p.x - heart.x) / wide, (p.y - heart.y) / high, (p.z - heart.z) / wide);
          // Dentro e sotto più scuro: l'ombra propria della chioma, senza calcolarla.
          const depth = clamp((q.length() - 0.2) / 0.75);
          const shade = bright * (0.42 + 0.58 * depth) * (0.8 + 0.25 * clamp(q.y * 0.6 + 0.5));
          const normal = q
            .normalize()
            .addScaledVector(p.clone().sub(clump).normalize(), 0.55)
            .addScaledVector(UP, 0.35)
            .normalize();
          return { normal, color: [spec.tint[0] * shade, spec.tint[1] * shade, spec.tint[2] * shade] };
        },
      );
    }
  }
  return plant.geometry();
}

/** Alberi oltre i confini: stesso disegno, poche schede grandi. */
function farTree(): BufferGeometry {
  const rand = random(900001);
  const plant = new Plant();
  const heart = vec(0, 3, 0);
  plant.branch([vec(), vec(0.05, 1.5, 0), vec(0, 3, 0)], [0.24, 0.16, 0.06], 5);
  const cards = onPhone(38, 22);
  for (let i = 0; i < cards; i++) {
    const y = 1 - ((i + 0.5) / cards) * 1.8;
    const ring = Math.sqrt(1 - y * y);
    const out = vec(Math.sin(i * 2.4) * ring, y, Math.cos(i * 2.4) * ring);
    const at = heart.clone().addScaledVector(out, 1.6 * (0.55 + rand() * 0.4));
    const facing = out.clone().addScaledVector(randomDirection(rand), 0.7).normalize();
    plant.card(at, facing, rand() * 6.3, onPhone(1, 1.3) * (1.38 + rand() * 0.42), 'small', (p) => {
      const normal = p.clone().sub(heart).normalize().addScaledVector(UP, 0.35).normalize();
      const shade = 0.7 + 0.35 * clamp((p.y - 1.5) / 3);
      return { normal, color: [shade, shade * 1.04, shade] };
    });
  }
  return plant.geometry();
}

type LightSpot = readonly [x: number, z: number, scale: number, y?: number];

/** Alberi e cespugli per i posti che si guardano solo da lontano: un foglio di foglie per tutti. */
export function lightPlants(world: Group, trees: readonly LightSpot[], shrubs: readonly LightSpot[]): void {
  const rand = random(7331);
  const material = foliageMaterial(leafSheet());
  const green = new Color('#ffffff');
  const spots = (list: readonly LightSpot[]) =>
    list.map(([x, z, scale, y = 0]) => ({ x, y, z, scale, turn: rand() * 6.3, color: green }));
  instances(world, farTree(), material, spots(trees), 'none');
  if (shrubs.length) instances(world, hedge(), material, spots(shrubs), 'none');
}

/** Un tratto di siepe (o un cespuglio): circa 1,1 × 0,8 × 0,75 m, con i rametti che sporgono. */
function hedge(): BufferGeometry {
  const rand = random(313370);
  const plant = new Plant();
  const round = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  const light: Light = (p) => {
    const normal = vec(p.x * 1.2, (p.y - 0.25) * 2, p.z * 2.2)
      .normalize()
      .addScaledVector(UP, 0.3)
      .normalize();
    const shade = 0.4 + 0.65 * clamp(p.y / 0.75);
    return { normal, color: [shade * 0.82, shade * 0.92, shade * 0.85] };
  };
  for (let i = 0; i < onPhone(32, 20); i++) {
    const out = randomDirection(rand);
    out.y = Math.abs(out.y) * (i % 6 === 0 ? -0.4 : 1);
    // Le prime riempiono il cuore, così non si vede attraverso.
    const reach = i < onPhone(9, 6) ? 0.45 : 0.9 + rand() * 0.18;
    // Una ogni quattro resta bassa, fino a terra: il cespuglio poggia, non galleggia.
    const at = vec(
      round(out.x, 0.6) * 0.52 * reach,
      i % 4 === 1 ? 0.14 : 0.3 + round(out.y, 0.7) * 0.42 * reach,
      round(out.z, 0.6) * 0.33 * reach,
    );
    const facing = out.clone().addScaledVector(randomDirection(rand), 0.9).normalize();
    // All'ombra ne basta una su quattro, col cuore del cespuglio.
    plant.shadow = i % 4 === 0;
    plant.card(at, facing, rand() * 6.3, onPhone(1, 1.25) * (0.4 + rand() * 0.2), 'dense', light);
  }
  return plant.geometry();
}

/** Graminacea alta: lame curve che si aprono a fontana. */
function grass(): BufferGeometry {
  const rand = random(552100);
  const plant = new Plant();
  const blades = onPhone(9, 6);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rand() * 0.5;
    const out = vec(Math.sin(a), 0, Math.cos(a));
    const lean = i % 3 === 0 ? 0.12 : 0.32 + rand() * 0.15;
    const height = 0.75 + rand() * 0.35;
    const spine = [0, 0.55, 1].map((t) =>
      out
        .clone()
        .multiplyScalar(0.05 + lean * t * t)
        .setY(height * t),
    );
    plant.strip(spine, vec(out.z, 0, -out.x).multiplyScalar(onPhone(0.2, 0.26)), 'grass', (p) => {
      const shade = 0.65 + 0.65 * clamp(p.y / 0.9);
      return { normal: vec(p.x, 0.6, p.z).normalize(), color: [shade, shade, shade] };
    });
  }
  return plant.geometry();
}

/** Ciuffo fiorito: margherite e spighe mescolate, come in un'aiuola vera. */
function bloom(): BufferGeometry {
  const rand = random(777700);
  const plant = new Plant();
  for (let i = 0; i < onPhone(5, 3); i++) {
    const r = i ? 0.1 + rand() * 0.12 : 0;
    const base = vec(Math.sin(i * 2.4) * r, 0, Math.cos(i * 2.4) * r);
    const height = 0.3 + rand() * 0.14;
    const turn = rand() * Math.PI;
    const top = base.clone().add(vec((rand() - 0.5) * 0.1, height, (rand() - 0.5) * 0.1));
    const side = vec(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(height * onPhone(0.34, 0.45));
    plant.strip([base, top], side, i % 3 === 2 ? 'spike' : 'daisy', flatLight);
  }
  return plant.geometry();
}

/** Foglia caduta, appena accartocciata. */
function fallen(): BufferGeometry {
  const plant = new Plant();
  plant.strip([vec(0, 0, 0.5), vec(0, 0.08, -0.5)], vec(0.5), 'fallen', flatLight);
  return plant.geometry();
}

// ---------------------------------------------------------------------------
// Ferro e corten
// ---------------------------------------------------------------------------

/** Griglie in ghisa al piede degli alberi e vasche in acciaio corten attorno alle fioriere. */
function ironwork(world: Group): void {
  const iron = '#3a3531';
  const rust = '#96522c';
  const parts: BufferGeometry[] = [];
  const flat = (geometry: BufferGeometry) => geometry.rotateX(-Math.PI / 2);
  for (const [x, z, s] of layout.trees) {
    parts.push(
      paint(flat(new CircleGeometry(0.74 * s, onPhone(16, 12))), '#3b2c20', 'bark').translate(x, 0.016, z),
    );
    for (const [inner, outer] of [
      [0.3, 0.35],
      [0.53, 0.57],
      [0.76, 0.86],
    ] as const)
      parts.push(
        paint(flat(new RingGeometry(inner * s, outer * s, onPhone(16, 12))), iron, 'concrete').translate(
          x,
          0.032,
          z,
        ),
      );
    const bars = onPhone(24, 12);
    for (let i = 0; i < bars; i++) {
      const bar = flat(new PlaneGeometry(onPhone(0.05, 0.085) * s, 0.45 * s)).translate(0, 0, -0.56 * s);
      parts.push(paint(bar.rotateY((i / bars) * Math.PI * 2), iron, 'concrete').translate(x, 0.031, z));
    }
  }
  for (const [x, z, w, d] of layout.planters) {
    const shape = roundedRect(w + 0.08, d + 0.08, 0.32);
    shape.holes.push(new Path(roundedRect(w - 0.1, d - 0.1, 0.24).getPoints(onPhone(4, 3))));
    const wall = new ExtrudeGeometry(shape, {
      depth: 0.62,
      bevelEnabled: false,
      curveSegments: onPhone(4, 3),
    });
    parts.push(paint(flat(wall), rust, 'plaster').translate(x, 0.03, z));
    // Giunti fra una lamiera e l'altra, con la loro ombra.
    const plates = Math.round(w / 1.4);
    for (let i = 1; i < plates; i++)
      for (const side of [-1, 1])
        parts.push(
          paint(new BoxGeometry(0.02, 0.6, 0.012), '#5a2f1a', 'plaster').translate(
            x - w / 2 + (w / plates) * i,
            0.34,
            z + side * (d / 2 + 0.042),
          ),
        );
  }
  const mesh = new Mesh(merge(parts), withSurfaces(new MeshStandardMaterial({ vertexColors: true })));
  mesh.receiveShadow = true;
  world.add(mesh);
}

// ---------------------------------------------------------------------------
// Dove sta ogni pianta
// ---------------------------------------------------------------------------

interface Spot {
  x: number;
  y?: number;
  z: number;
  turn?: number;
  tilt?: number;
  scale?: number;
  /** Altezza rispetto alla scala. */
  stretch?: number;
  color: Color;
}

function instances(
  world: Group,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  spots: readonly Spot[],
  shadows: 'cast' | 'receive' | 'none',
): void {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  const dummy = new Object3D();
  dummy.rotation.order = 'YXZ';
  spots.forEach(({ x, y = 0, z, turn = 0, tilt = 0, scale = 1, stretch = 1, color }, i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, turn, 0);
    dummy.scale.set(scale, scale * stretch, scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color);
  });
  mesh.computeBoundingSphere();
  mesh.castShadow = shadows === 'cast';
  mesh.receiveShadow = shadows !== 'none';
  const { shadowCount } = geometry.userData as { shadowCount: number };
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, shadowCount);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
  world.add(mesh);
}

/** `beyond`: quota Z oltre la quale bastano gli alberi semplici; serve a chi guarda da lontano, dalle finestre. */
export function buildVegetation(world: Group, beyond = Infinity): void {
  const sheet = leafSheet();
  const material = foliageMaterial(sheet);
  const rand = random(1103515);
  const turn = () => rand() * Math.PI * 2;
  /** Verdi un poco diversi da pianta a pianta: più gialli, più freddi, più scuri. */
  const green = () => {
    const warm = rand();
    const bright = 0.86 + rand() * 0.24;
    return new Color(0.88 + warm * 0.34, 0.97 + warm * 0.07, 1.1 - warm * 0.35).multiplyScalar(bright);
  };

  // Alberi: le tre varianti si alternano.
  const trees: Spot[][] = [[], [], []];
  /** Fuori dai confini: un anello rado di alberi che chiude la vista. */
  const outside: Spot[] = [];
  layout.trees.forEach(([x, z, scale], i) =>
    (z > beyond ? outside : trees[i % 3]!).push({ x, z, scale, turn: turn(), color: green() }),
  );
  TREES.forEach((spec, i) => instances(world, tree(spec, 104729 * (i + 1)), material, trees[i]!, 'cast'));

  const ring = outside.length + 34;
  while (outside.length < ring) {
    const x = (rand() - 0.5) * 110;
    const z = (rand() - 0.5) * 110;
    if (Math.max(Math.abs(x), Math.abs(z)) < 32 || (Math.abs(x) < 17 && z < 0)) continue;
    const scale = 0.9 + rand() * 0.55;
    outside.push({ x, z, scale, stretch: 0.8 + rand() * 0.55, turn: turn(), color: green() });
  }
  instances(world, farTree(), material, outside, 'none');

  const hedges: Spot[] = [];
  const grasses: Spot[] = [];
  const blooms: Spot[] = [];
  const petals = ['#f4f0e6', '#a58ad8', '#f0875c', '#f2c449', '#d9648c'].map((c) => new Color(c));
  const flower = (x: number, y: number, z: number, color: Color) =>
    blooms.push({ x, y, z, color, turn: turn(), scale: 0.8 + rand() * 0.45 });
  const tuft = (x: number, y: number, z: number, size: number) =>
    grasses.push({ x, y, z, scale: size * (0.85 + rand() * 0.3), turn: turn(), color: green() });
  const bush = (x: number, y: number, z: number, scale: number, rotation = turn()) =>
    hedges.push({ x, y, z, scale, stretch: 0.85 + rand() * 0.3, turn: rotation, color: green() });

  // Fioriere: siepi basse e graminacee alternate, fiori sui due bordi.
  layout.planters.forEach(([x, z, w, d], index) => {
    const count = Math.round(w / 0.75);
    for (let i = 0; i < count; i++) {
      const px = x - w / 2 + (w / count) * (i + 0.5);
      if (i % 3 === 1) tuft(px, 0.54, z + (rand() - 0.5) * 0.3, 1);
      else bush(px, 0.5, z + (rand() - 0.5) * 0.15, 0.7, (rand() - 0.5) * 0.5);
    }
    for (let px = x - w / 2 + 0.3; px < x + w / 2 - 0.2; px += 0.34)
      for (const side of [-1, 1])
        if (rand() > 0.3)
          flower(px, 0.57, z + side * (d / 2 - 0.27), petals[(index + (side > 0 ? 0 : 1)) % 3]!);
  });

  // Dietro i muretti una siepe continua, con un ciuffo alto a ogni testa.
  for (const [x, z, , d] of layout.walls) {
    const side = x + Math.sign(x) * 0.8;
    for (let dz = -d / 2 + 0.5; dz < d / 2 - 0.3; dz += 0.72)
      hedges.push({
        x: side,
        y: -0.03,
        z: z + dz,
        stretch: 1.15 + rand() * 0.12,
        turn: Math.PI / 2 + (rand() - 0.5) * 0.2,
        color: green(),
      });
    for (const end of [-1, 1]) tuft(side + (rand() - 0.5) * 0.3, 0, z + end * (d / 2 + 0.25), 1.25);
  }

  // Cespugli e macchie di graminacee nei prati.
  for (let i = 0; i < 24; i++) {
    const x = (i % 2 ? -1 : 1) * (21.5 + rand() * 8);
    const z = (rand() - 0.5) * 58;
    bush(x, -0.05, z, 0.9 + rand() * 0.7);
    for (let k = 0; k < (i % 3 === 0 ? 4 : 1); k++)
      tuft(x + (rand() - 0.5) * 2.2, -0.02, z + (rand() - 0.5) * 2.2, 0.95);
  }

  // Aiuole: un colore per volta, a chiazze.
  (
    [
      [19.5, -15],
      [20, 3],
      [19.5, 15],
      [-22.5, -13],
      [-22.5, 4],
      [-22, 16],
      [-13, 19],
      [14, 19],
    ] as const
  ).forEach(([cx, cz], index) => {
    bush(cx, -0.03, cz, 0.6);
    for (let k = 0; k < 3; k++) tuft(cx + Math.sin(k * 2.1) * 0.6, 0, cz + Math.cos(k * 2.1) * 0.6, 0.8);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rand() * 0.4;
      const r = 0.75 + rand() * 0.75;
      flower(cx + Math.sin(a) * r, 0, cz + Math.cos(a) * r, petals[(index + (i < 14 ? 0 : 2)) % 5]!);
    }
  });

  // Sul telefono, se si alza la qualità, le siepi ricevono ombra ma non ne fanno.
  instances(world, hedge(), material, hedges, onPhone('cast', 'receive'));
  instances(world, grass(), material, grasses, 'receive');
  instances(world, bloom(), foliageMaterial(sheet, true), blooms, 'receive');

  if (beyond < Infinity) return ironwork(world);
  // Foglie cadute: sotto le chiome e spinte contro i muretti.
  const dry = ['#ffffff', '#f2d27a', '#d9915a', '#b9a15c', '#a87448'].map((c) => new Color(c));
  const litter: Spot[] = [];
  const drop = (x: number, z: number) =>
    litter.push({
      x,
      z,
      y: 0.036 + rand() * 0.006,
      turn: turn(),
      tilt: (rand() - 0.5) * 0.1,
      scale: 0.11 + rand() * 0.08,
      color: dry[Math.floor(rand() * dry.length)]!,
    });
  for (const [x, z] of layout.trees)
    for (let i = 0; i < 20; i++) {
      const a = turn();
      const r = 0.25 + rand() * rand() * 2.4;
      drop(x + Math.sin(a) * r, z + Math.cos(a) * r);
    }
  for (const [x, z, w, d] of layout.walls)
    for (let i = 0; i < d * 2; i++)
      drop(x - Math.sign(x) * (w / 2 + rand() * rand() * 0.9), z + (rand() - 0.5) * d);
  instances(
    world,
    fallen(),
    material,
    onPhone(
      litter,
      litter.filter((_, i) => i % 2 === 0),
    ),
    'receive',
  );

  ironwork(world);
}
