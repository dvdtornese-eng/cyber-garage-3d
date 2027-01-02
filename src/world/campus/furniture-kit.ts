// Attrezzi comuni dell'arredo: forme smussate, tubi piegati, raccolte di pezzi e ombre di contatto.

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  CylinderGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  TubeGeometry,
  Vector3,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { isPhone } from '../../rendering/device';
import type { SurfaceKind } from '../../rendering/surfaces';
import { canvasTexture, merge, paint, type Batch } from './kit';
import { onPhone } from './phone';

export type Vec = readonly [x: number, y: number, z: number];

/** Alluminio anodizzato, acciaio scuro e gomma: i metalli veri dell'arredo. */
export const ALU = '#aab5bf';
export const STEEL = '#3b4652';
export const RUBBER = '#24262a';
export const LIME = '#8fdc14';

/**
 * Scatola con gli spigoli smussati, in 44 triangoli: le normali delle facce sfumano sullo smusso, così
 * ogni bordo prende luce. Fino a 8 mm lo smusso è meno di un pixel: resta una scatola da 12.
 */
export function rbox(w: number, h: number, d: number, r = 0.012): BufferGeometry {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  // Sul telefono anche gli smussi fino a 2 cm stanno in un pixel.
  if (r <= onPhone(0.008, 0.02)) return new BoxGeometry(w, h, d);
  const half = [w / 2, h / 2, d / 2];
  const position: number[] = [];
  const normal: number[] = [];
  // Il vertice dell'angolo `s` che sta sulla faccia dell'asse `face`.
  const at = (s: number[], face: number) => half.map((size, k) => s[k]! * (k === face ? size : size - r));
  const triangle = (...corners: [number[], number][]) => {
    const points = corners.map(([s, face]) => new Vector3(...at(s, face)));
    const [a, b, c] = points as [Vector3, Vector3, Vector3];
    const out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) > 0;
    for (const i of out ? [0, 1, 2] : [0, 2, 1]) {
      const [s, face] = corners[i]!;
      position.push(...points[i]!.toArray());
      normal.push(...[0, 1, 2].map((k) => (k === face ? s[k]! : 0)));
    }
  };
  const quad = (
    a: [number[], number],
    b: [number[], number],
    c: [number[], number],
    e: [number[], number],
  ) => {
    triangle(a, b, c);
    triangle(a, c, e);
  };
  const sign = (axis: number, main: number, u: number, v: number) => {
    const s = [0, 0, 0];
    s[axis] = main;
    s[(axis + 1) % 3] = u;
    s[(axis + 2) % 3] = v;
    return s;
  };
  for (let axis = 0; axis < 3; axis++)
    for (const main of [-1, 1])
      quad(
        [sign(axis, main, -1, -1), axis],
        [sign(axis, main, 1, -1), axis],
        [sign(axis, main, 1, 1), axis],
        [sign(axis, main, -1, 1), axis],
      );
  // Smussi lungo i dodici spigoli, paralleli a `axis`.
  for (let axis = 0; axis < 3; axis++) {
    const p = (axis + 1) % 3;
    const q = (axis + 2) % 3;
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        const from = sign(axis, -1, u, v);
        const to = sign(axis, 1, u, v);
        quad([from, p], [to, p], [to, q], [from, q]);
      }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) triangle([[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  return geometry;
}

/** Imbottiti: angoli davvero tondi. */
export const soft = (w: number, h: number, d: number, r: number, segments = 2): BufferGeometry =>
  // Sul telefono lo smusso semplice di `rbox`: 44 triangoli invece di un centinaio.
  isPhone() ? rbox(w, h, d, r) : new RoundedBoxGeometry(w, h, d, segments, r);

export const cyl = (top: number, bottom: number, h: number, segments = 10): BufferGeometry =>
  new CylinderGeometry(top, bottom, h, Math.min(segments, onPhone(segments, 8)));

/** Nome della maglia con tutte le ombre di contatto: chi sgombra la piazza la riconosce. */
export const CONTACT_SHADE = 'contact-shade';

/** Testa di vite o bullone: larga pochi pixel, bastano 8 triangoli. */
export const bolt = (r = 0.012): BufferGeometry => new OctahedronGeometry(r * 1.15).scale(1, 0.6, 1);

/** Tondino dritto fra due punti. */
export function rod(from: Vec, to: Vec, radius: number, segments = 6): BufferGeometry {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const span = b.clone().sub(a);
  const geometry = new CylinderGeometry(
    radius,
    radius,
    span.length(),
    Math.min(segments, onPhone(segments, 4)),
    1,
    true,
  );
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), span.normalize()));
  return geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** Tubo piegato che passa dai punti dati. `tension` bassa: tratti dritti e curve strette. */
export function tube(
  points: readonly Vec[],
  radius: number,
  steps = 16,
  sides = 6,
  tension = 0.2,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    false,
    'catmullrom',
    tension,
  );
  return new TubeGeometry(
    curve,
    onPhone(steps, Math.ceil(steps * 0.6)),
    radius,
    Math.min(sides, onPhone(sides, 3)),
    false,
  );
}

/** Matrice di un oggetto posato in (x, y, z) e girato di `yaw`. */
export const frameAt = (x: number, y: number, z: number, yaw = 0): Matrix4 =>
  new Matrix4().makeRotationY(yaw).setPosition(x, y, z);

/** Sotto questa misura un pezzo non si vede su uno schermo di telefono. */
const TINY = 0.055;

function longest(geometry: BufferGeometry): number {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
}

/**
 * Pezzi di una sola mesh, con la superficie scelta pezzo per pezzo. `use` sposta l'origine: gli oggetti
 * si costruiscono in coordinate proprie, e le venature restano le loro anche se girati.
 */
export class Parts {
  private readonly parts: BufferGeometry[] = [];
  private frame = new Matrix4();

  use(frame = new Matrix4()): void {
    this.frame = frame;
  }

  add(geometry: BufferGeometry, color: string, kind?: SurfaceKind): void {
    // Sul telefono la minuteria (viti, fermi, rondelle) è più piccola di un pixel: non si fa.
    if (isPhone() && longest(geometry) < TINY) return void geometry.dispose();
    this.parts.push(paint(geometry, color, kind).applyMatrix4(this.frame));
  }

  mesh(material: Material, cast: boolean): Mesh {
    const mesh = new Mesh(merge(this.parts.splice(0)), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    this.use();
    return mesh;
  }
}

/** Una luce con il suo posto: stessa matrice del corpo che la porta. */
export function lit(glow: Batch, frame: Matrix4, geometry: BufferGeometry, color: string): void {
  glow.add(geometry.applyMatrix4(frame), color);
}

/** Ombre di contatto: tutte in una sola mesh trasparente, visibili a ogni livello di qualità. */
export class Shade {
  private readonly parts: BufferGeometry[] = [];

  /** Ombra tonda: sotto pali, tavoli, piedi. */
  round(x: number, z: number, radius: number, strength = 0.5): void {
    this.push(radius * 2, radius * 2, x, z, 0, 0, strength);
  }

  /** Ombra rettangolare dai bordi morbidi: sotto panchine, fioriere, muretti. */
  rect(x: number, z: number, w: number, d: number, yaw = 0, strength = 0.45): void {
    this.push(w, d, x, z, yaw, 0.5, strength);
  }

  private push(w: number, d: number, x: number, z: number, yaw: number, u: number, strength: number): void {
    const geometry = new PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, u + uv.getX(i) * 0.5);
    const colors = new Float32Array(uv.count * 4);
    for (let i = 0; i < uv.count; i++) colors.set([1, 1, 1, strength], i * 4);
    geometry.setAttribute('color', new BufferAttribute(colors, 4));
    // Ogni ombra ha un capello di quota diversa: due che si sovrappongono non sfarfallano.
    this.parts.push(geometry.rotateY(yaw).translate(x, 0.042 + (this.parts.length % 7) * 0.0004, z));
  }

  mesh(): Mesh {
    const map = canvasTexture(256, 128, (ctx) => {
      const radial = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
      radial.addColorStop(0, 'rgba(12, 14, 22, 1)');
      radial.addColorStop(0.45, 'rgba(12, 14, 22, 0.62)');
      radial.addColorStop(1, 'rgba(12, 14, 22, 0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, 128, 128);
      // Rettangolo sfumato: tanti rettangoli tenui uno dentro l'altro.
      ctx.fillStyle = 'rgba(12, 14, 22, 0.14)';
      for (let inset = 1; inset < 30; inset += 2) {
        ctx.beginPath();
        ctx.roundRect(128 + inset, inset, 128 - inset * 2, 128 - inset * 2, 34 - inset * 0.6);
        ctx.fill();
      }
    });
    const mesh = new Mesh(
      merge(this.parts.splice(0)),
      new MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false }),
    );
    mesh.renderOrder = 1;
    mesh.name = CONTACT_SHADE;
    return mesh;
  }
}

/** Ciò che ogni pezzo d'arredo riempie. */
export interface Sinks {
  /** Mesh ferma della piazza: fa ombra. */
  solid: Batch;
  /** Luci: senza ombreggiatura, oltre il bianco. */
  glow: Batch;
  /** Corpi con superfici scelte a mano: fanno ombra. */
  body: Parts;
  /** Minuteria: viti, fili, spie. Niente ombra, così non si paga due volte. */
  fine: Parts;
  shade: Shade;
}
