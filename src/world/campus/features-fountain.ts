// Fontana: vasca bassa in pietra nera lucida, velo d'acqua che trabocca nella canaletta,
// getti sottili dal bordo e luce ciano che esce da apparecchi che si vedono.

import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  QuadraticBezierCurve3,
  ShaderMaterial,
  TorusGeometry,
  TubeGeometry,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  type BufferGeometry,
  type IUniform,
} from 'three';
import { layout } from '../../content/areas/campus';
import { C, merge, paint, type Batch } from './kit';
import { onPhone } from './phone';

const TAU = Math.PI * 2;
/** Quota del velo d'acqua: appena sopra la copertina. */
const LEVEL = 0.578;
const JETS = 12;
const INNER_LAMPS = 8;
const OUTER_LAMPS = 16;
const LAND = 0.78;

const BLACK = '#161c27';
const BED = '#0b2a33';
const GRATE = '#56636f';
const GLOSS = '#7d95a8';

type Profile = readonly (readonly [r: number, y: number])[];

const lathe = (profile: Profile, segments: number, from = 0, length = TAU): LatheGeometry =>
  new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    // Sul telefono due terzi degli spicchi: il bordo resta tondo.
    onPhone(segments, Math.max(3, Math.round(segments * 0.67))),
    from,
    length,
  );

/** Pietra, grata e fondo della vasca: una sola mesh lucida. */
function basin(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, color: string) => parts.push(paint(geometry, color));
  // Parete rientrante al piede e copertina smussata, in sedici conci.
  for (let i = 0; i < 16; i++)
    add(
      lathe(
        [
          [2.56, 0.02],
          [2.6, 0.09],
          [2.67, 0.12],
          [2.8, 0.45],
          [2.85, 0.49],
          [2.85, 0.53],
          [2.79, 0.57],
          [2.5, 0.57],
          [2.45, 0.53],
          [2.45, 0.22],
        ],
        6,
        (i / 16) * TAU + 0.002,
        TAU / 16 - 0.004,
      ),
      BLACK,
    );
  add(
    lathe(
      [
        [2.45, 0.22],
        [1.2, 0.22],
        [0, 0.22],
      ],
      48,
    ),
    BED,
  );
  // Canaletta di raccolta e cordolo esterno.
  add(
    lathe(
      [
        [3.05, 0.024],
        [2.5, 0.024],
      ],
      64,
    ),
    '#05080c',
  );
  add(
    lathe(
      [
        [3.2, 0],
        [3.2, 0.075],
        [3.16, 0.11],
        [3.09, 0.11],
        [3.05, 0.07],
        [3.05, 0.02],
      ],
      72,
    ),
    BLACK,
  );
  const BARS = onPhone(96, 64);
  for (let i = 0; i < BARS; i++) {
    // Un posto libero ogni sei sbarre: lì sta il faretto.
    if (i % (BARS / OUTER_LAMPS) === 0) continue;
    const a = (i / BARS) * TAU;
    add(new BoxGeometry(onPhone(0.038, 0.055), 0.022, 0.4).translate(0, 0.055, 2.84).rotateY(a), GRATE);
  }
  return merge(parts);
}

const WORLD_VERTEX = /* glsl */ `
#include <fog_pars_vertex>
attribute float kind;
varying vec2 vUv;
varying vec3 vLocal, vWorld;
varying float vKind;
void main() {
  vUv = uv;
  vKind = kind;
  vLocal = position;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const HEAD = /* glsl */ `
#include <fog_pars_fragment>
uniform float uTime, uReach;
varying vec2 vUv;
varying vec3 vLocal, vWorld;
varying float vKind;
const float TAU = 6.2831853;
const vec3 CYAN = vec3(0.0, 0.5, 0.74);
float hash(float n) { return fract(sin(n * 78.233) * 43758.5453); }
// Scarto, attorno alla vasca, dal più vicino di count oggetti messi in cerchio.
vec2 nearest(vec2 p, float count, float radius) {
  float step_ = TAU / count;
  float a = floor(atan(p.x, p.y) / step_ + 0.5) * step_;
  return p - radius * vec2(sin(a), cos(a));
}`;

/** Specchio d'acqua: increspature, cielo riflesso e aloni dei faretti sommersi. */
const SURFACE = /* glsl */ `
vec4 surfaceInk() {
  vec2 p = vLocal.xz;
  float t = uTime;
  vec2 slope =
    vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 4.3 + t * 1.3) * 0.028 +
    vec2(-0.5, 0.87) * cos(dot(p, vec2(-0.5, 0.87)) * 7.1 + t * 1.7) * 0.018 +
    vec2(0.96, -0.28) * cos(dot(p, vec2(0.96, -0.28)) * 11.0 - t * 2.1) * 0.01;
  // Cerchi nell'acqua dove cadono i getti.
  vec2 hit = nearest(p, ${JETS}.0, ${LAND});
  float d = length(hit);
  float wave = cos(d * 30.0 - t * 8.0) * exp(-d * 4.5);
  slope += hit / max(d, 0.001) * wave * 0.16;
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 view = normalize(cameraPosition - vWorld);
  float fresnel = 0.05 + 0.95 * pow(1.0 - max(dot(n, view), 0.0), 4.0);
  vec3 r = reflect(-view, n);
  float up = abs(r.y);
  vec3 sky = mix(vec3(0.87, 0.69, 0.55), vec3(0.07, 0.18, 0.5), pow(clamp(up * 2.6, 0.0, 1.0), 0.75));
  // Sagome scure dei palazzi e degli alberi riflesse all'orizzonte.
  float roof = 0.05 + 0.13 * hash(floor(atan(r.x, r.z) * 11.0));
  sky = mix(vec3(0.02, 0.035, 0.06), sky, smoothstep(roof - 0.015, roof + 0.015, up));
  float sun = pow(max(dot(r, normalize(vec3(34.0, 17.0, 18.0))), 0.0), 900.0) * 1.8;

  float pool = exp(-dot(nearest(p, ${INNER_LAMPS}.0, 2.08), nearest(p, ${INNER_LAMPS}.0, 2.08)) * 5.0);
  float middle = exp(-pow((length(p) - 0.42) * 2.6, 2.0));
  float caustic = pow(abs(sin(p.x * 6.0 + slope.x * 26.0 + t * 0.9) * sin(p.y * 6.0 + slope.y * 26.0 - t * 0.7)), 3.0);
  vec3 glow = CYAN * ((pool * 0.42 + middle * 0.3) * (0.45 + caustic * 1.7) + caustic * 0.035 + 0.008);
  float foam = exp(-d * d * 90.0) * 0.5 + max(wave, 0.0) * 0.22;

  float cover = mix(0.38, 0.92, fresnel);
  vec3 color = vec3(0.002, 0.008, 0.014) * cover + sky * fresnel * 0.9 + glow + sun + vec3(0.6, 0.85, 0.92) * foam;
  return vec4(color, min(cover + foam, 1.0));
}`;

/** Getti (kind 0) e velo che trabocca (kind 1). uv.x segue la corrente, uv.y gira attorno. */
const FLOW = /* glsl */ `
vec4 flowInk() {
  vec3 color;
  float alpha;
  if (vKind < 0.5) {
    float run = 0.5 + 0.5 * sin(vUv.x * 46.0 - uTime * 13.0 + vUv.y * TAU);
    float bead = pow(0.5 + 0.5 * sin(vUv.x * 115.0 - uTime * 27.0), 3.0);
    color = mix(vec3(0.16, 0.56, 0.78), vec3(0.9, 0.98, 1.0), run * 0.35 + bead * 0.55);
    color += CYAN * (1.0 - smoothstep(0.0, 0.3, vUv.x)) * 0.8;
    alpha = (0.34 + 0.22 * run + 0.42 * bead) * (1.0 - smoothstep(0.82, 1.0, vUv.x) * 0.55);
    // Quando i getti «chiedono» si allungano solo fin dove arriva uReach.
    alpha *= 1.0 - smoothstep(uReach - 0.08, uReach, vUv.x);
  } else {
    float a = vUv.y * TAU;
    float strand = pow(0.5 + 0.5 * sin(a * 150.0 + sin(a * 41.0) * 2.5), 3.0);
    float fall = 0.5 + 0.5 * sin(vUv.x * 15.0 - uTime * 7.0 + hash(floor(a * 55.0)) * TAU);
    float lip = exp(-pow((vUv.x - 0.34) * 8.0, 2.0));
    // Luce dei faretti della canaletta che risale il velo.
    float near = (fract(a / TAU * ${OUTER_LAMPS}.0 + 0.5) - 0.5) * TAU / ${OUTER_LAMPS}.0 * 2.9;
    float lamp = exp(-near * near * 11.0) * smoothstep(0.2, 0.95, vUv.x);
    float foot = smoothstep(0.86, 1.0, vUv.x);
    color = vec3(0.04, 0.16, 0.25) + vec3(0.32, 0.66, 0.82) * (strand * fall * 0.5 + lip * 0.75 + foot * 0.2) + CYAN * (lamp * 2.8 + (1.0 - lip) * vUv.x * 0.35);
    alpha = 0.1 + 0.32 * strand * fall + 0.45 * lip + 0.55 * lamp + 0.2 * foot;
  }
  return vec4(color, clamp(alpha, 0.0, 1.0));
}`;

/**
 * Un programma solo per tutta l'acqua. Il colore esce già moltiplicato: nello specchio la luce si somma
 * senza coprire il fondo, getti e velo invece si moltiplicano qui, dopo la conversione del colore.
 */
const WATER_FRAGMENT = /* glsl */ `
${HEAD}
${SURFACE}
${FLOW}
void main() {
  bool pool = vKind > 1.5;
  vec4 ink = pool ? surfaceInk() : flowInk();
  gl_FragColor = vec4(ink.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * (pool ? 1.0 : ink.a), ink.a);
}`;

/** Segna un pezzo come getto (0), velo (1) o specchio (2); `swap` mette in uv.x il verso della caduta. */
function flowing(geometry: BufferGeometry, kind: number, swap = false): BufferGeometry {
  if (swap) {
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  }
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('kind', new Float32BufferAttribute(new Float32Array(count).fill(kind), 1));
  return geometry;
}

/** Un getto d'acqua lungo la curva data; uv.x va dall'ugello alla caduta. */
export function jetGeometry(curve: QuadraticBezierCurve3, segments = onPhone(24, 14)): BufferGeometry {
  return flowing(new TubeGeometry(curve, segments, 0.022, onPhone(5, 4), false), 0);
}

/** La bocca dell'ugello numero `j` dei `JETS`, o di un angolo qualsiasi. */
export const nozzleAt = (angle: number, r = 2.4, y = 0.69): Vector3 =>
  new Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);

function waterGeometry(jets: boolean): BufferGeometry {
  // Lo specchio per primo: velo e getti si disegnano sopra.
  const parts = [
    flowing(new CircleGeometry(2.76, onPhone(72, 48)).rotateX(-Math.PI / 2).translate(0, LEVEL, 0), 2),
    flowing(
      lathe(
        [
          [2.74, LEVEL + 0.001],
          [2.81, 0.575],
          [2.862, 0.535],
          [2.875, 0.485],
          [2.885, 0.33],
          [2.895, 0.18],
          [2.91, 0.035],
        ],
        96,
      ),
      1,
      true,
    ),
  ];
  for (let j = 0; jets && j < JETS; j++) {
    const a = (j / JETS) * TAU;
    const curve = new QuadraticBezierCurve3(nozzleAt(a), nozzleAt(a, 1.62, 2.62), nozzleAt(a, LAND, LEVEL));
    parts.push(jetGeometry(curve));
  }
  return merge(parts);
}

/** L'acqua della fontana: lo stesso programma per la piazza e per il gioco dei getti. */
export function waterMaterial(): ShaderMaterial {
  const material = new ShaderMaterial({
    vertexShader: WORLD_VERTEX,
    fragmentShader: WATER_FRAGMENT,
    uniforms: UniformsUtils.merge([UniformsLib.fog, { uTime: { value: 0 }, uReach: { value: 2 } }]),
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: DoubleSide,
    forceSinglePass: true,
    fog: true,
  });
  return material;
}

/** `jets: false` toglie i getti fissi: il gioco ci mette i suoi. */
export function buildFountain(
  world: Object3D,
  solid: Batch,
  glass: Batch,
  glow: Batch,
  jets = true,
): (time: number, reach?: number) => void {
  const [x, z] = layout.fountain;
  const stone = new Mesh(
    basin(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.3, flatShading: true }),
  );

  // Ugelli sul bordo, inclinati verso il centro.
  for (let j = 0; j < JETS; j++) {
    const a = (j / JETS) * TAU;
    const nozzle = new CylinderGeometry(0.028, 0.045, 0.16, 8).rotateX(-0.45).translate(0, 0.635, 2.43);
    solid.add(nozzle.rotateY(a), C.dark, x, 0, z);
  }
  // Faretti sommersi: ghiera lucida e lente accesa. Al centro, un anello di luce.
  const lens = (radius: number, height: number) => new CylinderGeometry(radius * 0.8, radius, height, 12);
  for (let i = 0; i < INNER_LAMPS; i++) {
    const a = (i / INNER_LAMPS) * TAU;
    const [dx, dz] = [x + Math.sin(a) * 2.08, z + Math.cos(a) * 2.08];
    glass.add(
      new TorusGeometry(0.13, 0.035, onPhone(4, 3), onPhone(14, 10)).rotateX(Math.PI / 2),
      GLOSS,
      dx,
      0.245,
      dz,
    );
    glow.add(lens(0.11, 0.07), '#4fd8ff', dx, 0.25, dz);
  }
  glass.add(
    new TorusGeometry(0.42, 0.06, onPhone(4, 3), onPhone(32, 20)).rotateX(Math.PI / 2),
    GLOSS,
    x,
    0.25,
    z,
  );
  glow.add(
    new TorusGeometry(0.42, 0.022, onPhone(4, 3), onPhone(32, 20)).rotateX(Math.PI / 2),
    C.cyan,
    x,
    0.31,
    z,
  );
  // Faretti nella canaletta, puntati sul velo.
  for (let i = 0; i < OUTER_LAMPS; i++) {
    const a = (i / OUTER_LAMPS) * TAU;
    const body = new CylinderGeometry(0.075, 0.09, 0.07, 10).rotateX(-0.4).translate(0, 0.06, 2.97);
    solid.add(body.rotateY(a), C.dark, x, 0, z);
    const eye = new CylinderGeometry(0.052, 0.052, 0.016, 10)
      .translate(0, 0.042, 0)
      .rotateX(-0.4)
      .translate(0, 0.06, 2.97);
    glow.add(eye.rotateY(a), '#17a6d8', x, 0, z);
  }

  const water = new Mesh(waterGeometry(jets), waterMaterial());
  const { uTime, uReach } = water.material.uniforms as Record<'uTime' | 'uReach', IUniform<number>>;

  stone.receiveShadow = true;
  for (const mesh of [stone, water]) {
    mesh.position.set(x, 0, z);
    world.add(mesh);
  }
  return (t, reach = 2) => {
    uTime.value = t;
    uReach.value = reach;
  };
}
