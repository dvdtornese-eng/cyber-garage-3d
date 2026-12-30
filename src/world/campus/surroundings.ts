// Oltre i confini: palazzi del campus con piede abitato, volumi arretrati, impianti e antenne.
// Colline, nubi e profilo della città stanno nel cielo dipinto (sky.ts).

import { Mesh, MeshBasicMaterial, type Group, type Texture } from 'three';
import { random } from './kit';
import { paintAtlas } from './surroundings-atlas';
import { base, type Role } from './surroundings-base';
import { FLOOR, LOBBY, MODULES, Shell, type Style, type Turn } from './surroundings-facade';
import { horizon } from './surroundings-horizon';
import { haze } from './surroundings-skyart';

interface Building {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  style: Style;
  /** Piani del volume arretrato in cima. */
  crown: number;
}

const b = (
  x: number,
  z: number,
  w: number,
  d: number,
  floors: number,
  style: Style,
  crown = 1,
): Building => ({ x, z, w, d, floors, style, crown });

/** Alto, a est, fuori dall'arrivo: la sua ombra lascia una fascia di sole davanti all'ingresso. */
const TOWER = b(38, 22, 4, 6, 8, 'glass', 0);

const BUILDINGS: Building[] = [
  TOWER,
  b(-25, -40, 11, 9, 1, 'terrace'),
  b(-42, -31, 9, 10, 3, 'glass'),
  b(23, -40, 11, 9, 2, 'stone'),
  b(41, -27, 8, 12, 1, 'terrace'),
  b(42, -2, 9, 12, 3, 'glass'),
  b(-43, -6, 10, 14, 2, 'stone'),
  b(-42, 17, 9, 11, 3, 'terrace'),
  b(-22, 42, 16, 9, 2, 'stone'),
  b(2, 47, 18, 9, 3, 'glass'),
  b(27, 42, 13, 10, 2, 'terrace'),
  b(-9, -46, 9, 8, 4, 'glass', 2),
  b(9, -48, 8, 8, 5, 'stone', 2),
];

type Face = [x: number, z: number, turn: Turn, width: number];

/** Solo le facce che si possono vedere da dentro i confini (30 m dal centro). */
function faces({ x, z, w, d }: Building): Face[] {
  const all: [boolean, number, number, Turn, number][] = [
    [z + d / 2 < 30, x, z + d / 2, 0, w],
    [x + w / 2 < 30, x + w / 2, z, 1, d],
    [z - d / 2 > -30, x, z - d / 2, 2, w],
    [x - w / 2 > -30, x - w / 2, z, 3, d],
  ];
  return all.filter(([seen]) => seen).map(([, fx, fz, turn, width]) => [fx, fz, turn, width]);
}

/** Quanto una faccia guarda il centro della piazza. */
function facing([x, z, turn]: Face): number {
  const toCentre = [-z, -x, z, x][turn]!;
  return toCentre / Math.hypot(x, z);
}

/** Impianti sul tetto: macchine dell'aria, ventole, antenna con la spia, pannelli. */
function roof(shell: Shell, rand: () => number, { x, z, w }: Building, y: number): void {
  shell.face(x, z, 0);
  const all = { top: true, back: true };
  for (let i = 0; i < 3; i++) {
    const u = -w * 0.3 + i * w * 0.24 + rand() * 0.4;
    const h = 0.6 + rand() * 0.8;
    shell.box(u, u + 1.3, y, y + h, -0.8, 0.8, i % 2 ? '#77727e' : '#8d8288', all);
    shell.wall(u + 0.15, u + 1.15, y + h * 0.25, y + h * 0.75, 0.82, '#3a3a4c');
    shell.box(u + 0.4, u + 0.9, y + h, y + h + 0.25, -0.25, 0.25, '#4a4858', all);
  }
  const mast = w * (rand() - 0.5) * 0.5;
  const high = y + 2.6 + rand() * 2.4;
  const thin = { back: true };
  shell.box(mast - 0.07, mast + 0.07, y, high, -0.07, 0.07, '#4a4558', thin);
  for (const at of [0.55, 0.8]) {
    const bar = y + (high - y) * at;
    shell.box(mast - 0.6, mast + 0.6, bar, bar + 0.08, -0.03, 0.03, '#4a4558', thin);
  }
  shell.pane(mast - 0.14, mast + 0.14, high, high + 0.28, 0.08, '#ff5a4f', '#ff5a4f', 1.5);
  // Pannelli solari inclinati.
  for (let i = 0; i < 2; i++) {
    const u = w * 0.12 + i * 1.5 - 1;
    shell.pane(u, u + 1.3, y + 0.3, y + 0.95, 1.6 - i * 0.05, '#1e2d52', '#6d7fb0');
    shell.box(u + 0.6, u + 0.7, y, y + 0.35, 1.5 - i * 0.05, 1.55 - i * 0.05, '#4a4558');
  }
}

function building(shell: Shell, rand: () => number, spec: Building, tone: number): void {
  const { x, z, w, d, floors, style, crown } = spec;
  const top = LOBBY + floors * FLOOR;
  const seen = faces(spec);
  const main = seen.reduce((best, face) => (facing(face) > facing(best) ? face : best));
  // Dietro il garage il piede non si vede: restano solo le vetrine spente.
  const hidden = z < -30 && Math.abs(x) < 16;
  for (const face of seen) {
    const [fx, fz, turn, width] = face;
    shell.face(fx, fz, turn);
    const role: Role = hidden ? 'back' : face === main ? 'main' : 'side';
    base(shell, rand, { width, role, tone, turn, banner: style !== 'terrace' }, tone);
    MODULES[style](shell, rand, { style, width, from: LOBBY, floors, tone });
    // Coronamento sottile e parapetto della terrazza.
    const half = width / 2;
    shell.box(-half - 0.2, half + 0.2, top, top + 0.35, -0.3, 0.75, '#bfa288', { bottom: true });
    shell.pane(-half, half, top + 0.35, top + 1.15, 0.6, '#2f4264', '#7189a8');
    shell.wall(-half, half, top + 1.15, top + 1.23, 0.62, '#e0cfbc');
  }
  if (!crown) return roof(shell, rand, spec, top + 0.35);
  // Volume arretrato: rompe la scatola.
  const upper = { ...spec, w: w * 0.62, d: d * 0.62, x: x + (rand() - 0.5) * w * 0.25 };
  const other: Style = style === 'glass' ? 'stone' : 'glass';
  const eaves = top + crown * FLOOR;
  for (const [fx, fz, turn, width] of faces(upper)) {
    shell.face(fx, fz, turn);
    MODULES[other](shell, rand, { style: other, width, from: top, floors: crown, tone: tone + 1 });
    const half = width / 2 + 0.3;
    shell.box(-half, half, eaves, eaves + 0.3, -0.3, 0.9, '#a88f80', { bottom: true });
  }
  roof(shell, rand, upper, eaves + 0.3);
}

function material(map: Texture): MeshBasicMaterial {
  const basic = new MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.45, toneMapped: false });
  // Un filo di foschia ai piedi e una nebbia più leggera: le facciate restano leggibili.
  basic.onBeforeCompile = (shader) => {
    shader.uniforms.hazeColor = { value: haze };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeight = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 hazeColor;\nvarying float vHeight;')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `float mist = 0.02 + 0.05 * (1.0 - smoothstep(0.0, 9.0, vHeight));
        outgoingLight = mix(outgoingLight, hazeColor, mist);
        #include <opaque_fragment>`,
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `#ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.55 * smoothstep(fogNear, fogFar, vFogDepth));
        #endif`,
      );
  };
  basic.customProgramCacheKey = () => 'surroundings';
  return basic;
}

/** Tutti i palazzi in una sola mesh con un solo foglio dipinto: l'orizzonte non è mai vuoto. */
export function buildSurroundings(world: Group): void {
  horizon(world);
  const atlas = paintAtlas();
  const shell = new Shell(atlas);
  const rand = random(29);
  let towerCount = 0;
  BUILDINGS.forEach((spec, i) => {
    building(shell, rand, spec, i);
    if (spec === TOWER) towerCount = shell.count;
  });

  const geometry = shell.geometry();
  const mesh = new Mesh(geometry, material(atlas.texture));
  // Ombra solo dal palazzo alto, il primo della lista: gli altri non arrivano sulla piazza.
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, towerCount);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
  world.add(mesh);
}
