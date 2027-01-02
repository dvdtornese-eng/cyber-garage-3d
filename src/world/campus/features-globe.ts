// Ologramma del globo: solo punti e linee, proiettato dalle lenti del basamento (furniture-street.ts).

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineSegments,
  NormalBlending,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';
import { layout } from '../../content/areas/campus';
import { random } from './kit';
import { onPhone } from './phone';

const R = 1.75;
const CENTER_Y = 3.3;
const TAU = Math.PI * 2;

const VERTEX = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 tint;
attribute float size;
uniform float uFade, uScale, uScan, uTime;
varying vec4 vTint;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = max(1.6, size * uScale / -mvPosition.z);
  // Il lato lontano della sfera resta appena accennato: è ciò che la fa leggere come un volume.
  vec3 out_ = normalize(mat3(modelMatrix) * position);
  float facing = smoothstep(-0.25, 0.35, dot(out_, normalize(cameraPosition - world.xyz)));
  float scan = exp(-pow((position.y - uScan) * 7.0, 2.0)) * uFade;
  float flicker = 0.93 + 0.07 * sin(position.y * 34.0 - uTime * 5.0);
  vTint = vec4(mix(tint.rgb, vec3(0.8, 1.0, 1.0), scan * 0.7),
    tint.a * mix(1.0, mix(0.16, 1.0, facing), uFade) * flicker + scan * 0.3);
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform float uRound;
varying vec4 vTint;
void main() {
  float alpha = vTint.a;
  if (uRound > 0.5) alpha *= 1.0 - smoothstep(0.32, 0.5, length(gl_PointCoord - 0.5));
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(vTint.rgb, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Raccoglie vertici colorati per una sola mesh di punti o di linee. */
class Ink {
  private readonly position: number[] = [];
  private readonly tint: number[] = [];
  private readonly size: number[] = [];

  put(p: Vector3, color: string, alpha: number, size = 0, boost = 1): void {
    const c = new Color(color).multiplyScalar(boost);
    this.position.push(p.x, p.y, p.z);
    this.tint.push(c.r, c.g, c.b, alpha);
    this.size.push(size);
  }

  line(a: Vector3, b: Vector3, color: string, alpha: number, endAlpha = alpha, boost = 1): void {
    this.put(a, color, alpha, 0, boost);
    this.put(b, color, endAlpha, 0, boost);
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('tint', new Float32BufferAttribute(this.tint, 4));
    geometry.setAttribute('size', new Float32BufferAttribute(this.size, 1));
    return geometry;
  }
}

const onSphere = (lon: number, lat: number, radius = R): Vector3 =>
  new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)).multiplyScalar(
    radius,
  );

/** Terre di fantasia: positivo sulla terraferma, negativo in mare. */
function makeLand(): (p: Vector3) => number {
  const rand = random(41);
  const unit = () => onSphere(rand() * TAU, Math.asin(rand() * 2 - 1), 1);
  const continents = Array.from({ length: 11 }, () => ({ at: unit(), r: 0.24 + rand() * 0.36 }));
  // Tre grane di rumore: la forma larga, i golfi e le frastagliature.
  const waves = [
    [7, 5, 0.06],
    [8, 11, 0.034],
    [10, 23, 0.019],
  ].flatMap(([count, frequency, force]) =>
    Array.from({ length: count! }, () => ({
      k: unit().multiplyScalar(frequency!),
      phase: rand() * TAU,
      force: force!,
    })),
  );
  return (p) => {
    const n = p.clone().normalize();
    let value = -1;
    for (const { at, r } of continents) value = Math.max(value, r - n.angleTo(at));
    for (const { k, phase, force } of waves) value += Math.sin(n.dot(k) + phase) * force;
    return value;
  };
}

/** Coste: la linea dove il terreno cambia segno, cercata quadratino per quadratino. */
function coasts(ink: Ink, land: (p: Vector3) => number): void {
  const COLS = onPhone(144, 96);
  const ROWS = onPhone(68, 46);
  const at = (i: number, j: number) => {
    const p = onSphere((i / COLS) * TAU, (j / ROWS - 0.5) * 2.7);
    return { p, v: land(p) };
  };
  for (let i = 0; i < COLS; i++)
    for (let j = 0; j < ROWS; j++) {
      const corners = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const cuts: Vector3[] = [];
      for (let k = 0; k < 4; k++) {
        const a = corners[k]!;
        const b = corners[(k + 1) % 4]!;
        if (a.v > 0 !== b.v > 0) cuts.push(a.p.clone().lerp(b.p, a.v / (a.v - b.v)));
      }
      // Due passate vicine: la costa resta più grossa del reticolo anche con linee di un pixel.
      for (let k = 0; k + 1 < cuts.length; k += 2)
        for (const grow of onPhone([1.001, 1.009], [1.004]))
          ink.line(
            cuts[k]!.clone().setLength(R * grow),
            cuts[k + 1]!.clone().setLength(R * grow),
            '#48dcff',
            1,
          );
    }
}

/** Cerchio a tratti: `dash` segmenti accesi e `gap` spenti. */
function circle(
  ink: Ink,
  radius: number,
  place: (p: Vector3) => Vector3,
  color: string,
  alpha: number,
  steps = 72,
  dash = 1,
  gap = 0,
): void {
  const at = (i: number) =>
    place(new Vector3(Math.sin((i / steps) * TAU) * radius, 0, Math.cos((i / steps) * TAU) * radius));
  for (let i = 0; i < steps; i++) if (i % (dash + gap) < dash) ink.line(at(i), at(i + 1), color, alpha);
}

export function buildGlobe(world: Group): (time: number) => void {
  const land = makeLand();
  const spin = new Ink();
  const dots = new Ink();
  const rand = random(19);

  // Puntini a spirale: fitti e chiari sulla terra, radi e scuri sul mare.
  const COUNT = onPhone(5600, 3000);
  const cities: Vector3[] = [];
  for (let i = 0; i < COUNT; i++) {
    const p = onSphere(i * 2.39996, Math.asin(1 - (2 * (i + 0.5)) / COUNT));
    if (land(p) > 0.015) {
      dots.put(p, i % 7 ? '#00a8f0' : '#7ff0ff', 1, onPhone(0.062, 0.08));
      if (rand() < 0.012 && cities.every((c) => c.distanceTo(p) > 0.7)) cities.push(p);
    } else if (i % 8 === 0) dots.put(p, '#0a55c8', 0.75, onPhone(0.034, 0.045));
  }
  coasts(spin, land);

  // Reticolo.
  for (let m = 0; m < 12; m++)
    for (let i = 0; i < 40; i++) {
      const lat = (k: number) => (k / 40 - 0.5) * 2.9;
      const lon = (m / 12) * TAU;
      spin.line(onSphere(lon, lat(i)), onSphere(lon, lat(i + 1)), '#0872d8', 0.55);
    }
  for (let n = -3; n <= 3; n++) {
    const lat = (n / 8) * Math.PI;
    circle(spin, R * Math.cos(lat), (p) => p.setY(R * Math.sin(lat)), '#0872d8', n ? 0.55 : 0.9, 64);
  }

  // Collegamenti: archi alzati fra le città, con un nodo acceso a ogni capo.
  cities.forEach((from, i) => {
    dots.put(from.clone().setLength(R * 1.012), '#d4fbff', 1, 0.1, 1.3);
    const to = cities[(i * 3 + 4) % cities.length]!;
    const angle = from.angleTo(to);
    if (from === to || angle > 2.4) return;
    let last = from;
    for (let k = 1; k <= 24; k++) {
      const t = k / 24;
      const p = from
        .clone()
        .lerp(to, t)
        .setLength(R * (1 + Math.sin(t * Math.PI) * angle * 0.085));
      spin.line(last, p, '#3fe0ff', 0.9, 0.9, 1.25);
      last = p;
    }
  });

  // Fermo rispetto alla piazza: fasci dalle sei lenti, anelli di proiezione e orbite.
  const still = new Ink();
  const motes = new Ink();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const lens = onSphere(a, 0, 1.5).setY(0.945 - CENTER_Y);
    for (const side of [-0.42, 0, 0.42]) {
      const hit = onSphere(a + side, -0.92);
      still.line(lens, hit, '#12b8f5', side ? 0.6 : 0.95, 0.08);
      // Granelli sospesi dentro il fascio.
      for (let k = 0; k < 4; k++)
        motes.put(lens.clone().lerp(hit, 0.15 + rand() * 0.8), '#9ff2ff', 0.7, 0.022);
    }
  }
  for (const [radius, y, alpha, gap] of [
    [0.55, -1.93, 0.9, 0],
    [0.95, -1.83, 0.55, 1],
  ] as const)
    circle(still, radius, (p) => p.setY(y), '#38c6e8', alpha, 64, 3, gap);
  const tilt = (p: Vector3) => p.applyAxisAngle(new Vector3(1, 0, 0.35).normalize(), -0.2);
  circle(still, R * 1.28, tilt, '#2aa9e6', 0.7, 120, 5, 1);
  circle(still, R * 1.33, tilt, '#2aa9e6', 0.35, 160, 1, 3);
  for (const at of [0.4, 2.5, 4.6]) motes.put(tilt(onSphere(at, 0, R * 1.28)), '#e8ffff', 1, 0.1, 1.3);

  const scan = new Ink();
  circle(scan, 1, (p) => p, '#bdf6ff', 0.9, 72);
  circle(scan, 1.035, (p) => p, '#38c6e8', 0.45, 72);

  const time = { value: 0 };
  const band = { value: 0.45 };
  const scale = { value: 600 };
  const viewport = new Vector4();
  const material = (fade: number, round: number): ShaderMaterial => {
    const made = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: UniformsUtils.merge([UniformsLib.fog, {}]),
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      fog: true,
    });
    Object.assign(made.uniforms, {
      uTime: time,
      uScan: band,
      uScale: scale,
      uFade: { value: fade },
      uRound: { value: round },
    });
    return made;
  };
  const points = (ink: Ink, fade: number) => {
    const made = new Points(ink.geometry(), material(fade, 1));
    // La grandezza dei punti segue l'altezza dell'immagine su cui si disegna.
    made.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(viewport);
      scale.value = (viewport.w * camera.projectionMatrix.elements[5]!) / 2;
    };
    return made;
  };

  const [x, z] = layout.globe;
  const holder = new Group();
  holder.position.set(x, CENTER_Y, z);
  const tilted = new Group();
  tilted.rotation.z = 0.2;
  const turning = new Group();
  turning.add(new LineSegments(spin.geometry(), material(1, 0)), points(dots, 1));
  const ring = new LineSegments(scan.geometry(), material(0, 0));
  tilted.add(turning, ring);
  holder.add(tilted, new LineSegments(still.geometry(), material(0, 0)), points(motes, 0));
  world.add(holder);

  const move = (t: number) => {
    time.value = t;
    turning.rotation.y = t * 0.16;
    const y = Math.sin(t * 0.55 + 0.27) * R * 0.94;
    band.value = y;
    ring.position.y = y;
    ring.scale.setScalar(Math.sqrt(R * R - y * y) * 1.02);
  };
  move(0);
  return move;
}
