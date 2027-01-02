// La stanza al buio: il carrellino con la tromba di ottone, la spia verde sopra la porta, la polvere che il
// suono accende, le cose che si illuminano quando rispondono e l'oscilloscopio con la riga del tempo.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { withSurfaces, type SurfaceKind } from '../../rendering/surfaces';
import { merge, paint } from '../../world/campus/kit';
import { painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { METRE, STEPS, type Echo, type Obstacle, type Ping, type Run } from './logic';

/** Quanto è inclinata la vista, dall'orizzonte. */
const TILT = (56 * Math.PI) / 180;
/** Altezza della tromba. */
const HORN = 0.5;
/** Grani di polvere per ogni fronte: uno che va, due che tornano. */
const GRAINS = 40;
const MAX_METRES = 7;

const box = (w: number, h: number, d: number, r = 0.012) => new RoundedBoxGeometry(w, h, d, 1, r);
const rod = (r: number, h: number, sides = 10) => new THREE.CylinderGeometry(r, r, h, sides);
const hoop = (r: number, tube: number) => new THREE.TorusGeometry(r, tube, 5, 24).rotateX(Math.PI / 2);
const piece = (g: THREE.BufferGeometry, color: string, kind: SurfaceKind, x = 0, y = 0, z = 0) =>
  paint(g, color, kind).translate(x, y, z);

/** Un alone tondo, per le luci. */
const halo = () =>
  painted(64, 64, (c) => {
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, 'rgba(255,255,255,1)');
    light.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
  });

/** Il pavimento del laboratorio: piastre di un metro, con la fuga e qualche graffio. */
const tiles = (n: number) =>
  painted(512, 512, (c) => {
    const side = 512 / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const seed = y * n + x;
        const tone = 92 + Math.floor(scatter(seed) * 22);
        c.fillStyle = `rgb(${tone + 8},${tone},${tone - 10})`;
        c.fillRect(x * side, y * side, side, side);
        c.strokeStyle = 'rgba(255,240,220,0.14)';
        c.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const u = x * side + scatter(seed + i * 17) * side * 0.8;
          const v = y * side + scatter(seed + i * 31) * side * 0.8;
          c.beginPath();
          c.moveTo(u, v);
          c.lineTo(u + scatter(seed + i) * side * 0.2, v + scatter(seed - i) * side * 0.1);
          c.stroke();
        }
        c.strokeStyle = '#d9cbb0';
        c.lineWidth = 3;
        c.strokeRect(x * side + 1.5, y * side + 1.5, side - 3, side - 3);
      }
  });

/** Le forme di un ostacolo, con l'origine a terra al centro della casella. */
function shapes({ x, y, kind }: Obstacle): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const pick = scatter(x * 7 + y * 13 + 3);
  if (kind === 'post') {
    parts.push(
      piece(rod(0.2, 0.06, 20), '#30353c', 'metal', 0, 0.03),
      piece(rod(0.045, 0.92), '#c9a45a', 'metal', 0, 0.52),
      piece(new THREE.SphereGeometry(0.085, 12, 8), '#d8b567', 'metal', 0, 1.02),
    );
  } else if (kind === 'curtain') {
    // Una tenda a pieghe sul suo bastone, di sbieco: si vede da tutti i lati.
    const drape = new THREE.PlaneGeometry(0.96, 0.82, 48, 1);
    const at = drape.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setZ(i, 0.07 * Math.sin(at.getX(i) * 40));
    drape.computeVertexNormals();
    parts.push(
      piece(drape, '#b23b48', 'fabric', 0, 0.48),
      piece(rod(0.022, 1.08).rotateZ(Math.PI / 2), '#c9a45a', 'metal', 0, 0.94),
    );
    for (const u of [-0.54, 0.54])
      parts.push(
        piece(rod(0.025, 0.98), '#aab3bc', 'metal', u, 0.49),
        piece(box(0.1, 0.05, 0.3), '#30353c', 'metal', u, 0.025),
      );
    for (const part of parts) part.rotateY(Math.PI / 4);
  } else if (pick < 0.45) {
    // Un barile cerchiato.
    const profile = [0.28, 0.35, 0.37, 0.35, 0.28].map((r, i) => new THREE.Vector2(r, i * 0.19));
    parts.push(
      piece(new THREE.LatheGeometry(profile, 20), '#8a5a34', 'wood'),
      piece(rod(0.28, 0.02, 20), '#6f4526', 'wood', 0, 0.75),
    );
    for (const [at, r] of [
      [0.08, 0.31],
      [0.38, 0.372],
      [0.68, 0.31],
    ] as const)
      parts.push(piece(hoop(r, 0.018), '#8f969e', 'metal', 0, at));
  } else {
    // Una cassa di assi, con gli spigoli rinforzati e la traversa.
    const h = 0.6 + pick * 0.14;
    parts.push(piece(box(0.72, h, 0.72), '#a97c4e', 'wood', 0, h / 2));
    for (const u of [-0.35, 0.35])
      for (const w of [-0.35, 0.35])
        parts.push(piece(box(0.09, h + 0.03, 0.09), '#6d4a2c', 'wood', u, h / 2, w));
    for (const at of [0.04, h - 0.02])
      for (const s of [-0.36, 0.36])
        parts.push(
          piece(box(0.72, 0.07, 0.05), '#6d4a2c', 'wood', 0, at, s),
          piece(box(0.05, 0.07, 0.72), '#6d4a2c', 'wood', s, at, 0),
        );
    const brace = Math.atan2(h, 0.66);
    parts.push(
      piece(box(0.9, 0.08, 0.04).rotateZ(brace), '#7d5733', 'wood', 0, h / 2, 0.37),
      piece(box(0.82, 0.03, 0.09), '#7d5733', 'wood', 0, h + 0.01, 0),
    );
  }
  return parts;
}

export function createEchoView(
  context: Pick<ShellContext, 'environment' | 'quality' | 't' | 'reducedMotion'>,
  run: Run,
) {
  const { t, reducedMotion, quality } = context;
  const { size: n, goal, obstacles } = run.map;
  const half = n / 2;
  const cell = (x: number, y: number, out: THREE.Vector3, up = 0) =>
    out.set(x - half + 0.5, up, y - half + 0.5);

  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T): T => (owned.push(item), item);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#06080c');
  scene.environment = context.environment('workshop');
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 90);

  const sky = new THREE.HemisphereLight('#b4c4ee', '#4a3826', 0.2);
  const sun = keep(new THREE.DirectionalLight('#ffd7a8', 0));
  sun.position.set(-n * 0.6, n, n * 0.5);
  sun.castShadow = quality.shadowMapSize > 0;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -n, right: n, top: n, bottom: -n, near: 0.5, far: n * 4 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  const spia = new THREE.PointLight('#46ff8c', 2.2, 3.2, 1.6);
  scene.add(sky, sun, spia);

  function add<T extends THREE.Object3D>(node: T, parent: THREE.Object3D = scene): T {
    parent.add(node);
    return node;
  }
  function mesh<M extends THREE.Material>(
    geometry: THREE.BufferGeometry,
    material: M,
    parent: THREE.Object3D = scene,
  ) {
    return add(new THREE.Mesh(keep(geometry), keep(material)), parent);
  }
  /** Tanti pezzi con la loro superficie, un disegno solo. */
  function solid(parts: THREE.BufferGeometry[], parent: THREE.Object3D = scene, side?: THREE.Side) {
    const material = withSurfaces(new THREE.MeshStandardMaterial({ vertexColors: true }));
    if (side !== undefined) material.side = side;
    const node = mesh(merge(parts), material, parent);
    node.castShadow = node.receiveShadow = true;
    return node;
  }
  const glowMap = keep(halo());
  const glow = (color: string, opacity: number) =>
    new THREE.MeshBasicMaterial({
      map: glowMap,
      color,
      opacity,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });

  // La stanza: pavimento a piastre, muri bassi per vederci dentro, la porta con la sua spia.
  const floor = mesh(
    new THREE.PlaneGeometry(n, n).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: keep(tiles(n)), roughness: 0.82 }),
  );
  floor.receiveShadow = true;
  const door = goal[0] - half + 0.5;
  const back = -half;
  solid([
    piece(box(n + 0.3, 1.5, 0.14), '#5f6f7d', 'plaster', 0, 0.75, back - 0.07),
    piece(box(0.14, 0.55, n), '#5f6f7d', 'plaster', -half - 0.07, 0.275),
    piece(box(0.14, 0.55, n), '#5f6f7d', 'plaster', half + 0.07, 0.275),
    piece(box(0.18, 0.05, n), '#5c4029', 'wood', -half - 0.07, 0.575),
    piece(box(0.18, 0.05, n), '#5c4029', 'wood', half + 0.07, 0.575),
    piece(box(n + 0.3, 0.1, 0.14), '#5c4029', 'wood', 0, 0.05, half + 0.07),
    piece(box(0.72, 1.16, 0.06), '#7a5535', 'wood', door, 0.58, back + 0.03),
    piece(box(0.07, 1.22, 0.1), '#c3b9a4', 'paint', door - 0.41, 0.61, back + 0.05),
    piece(box(0.07, 1.22, 0.1), '#c3b9a4', 'paint', door + 0.41, 0.61, back + 0.05),
    piece(box(0.9, 0.07, 0.1), '#c3b9a4', 'paint', door, 1.22, back + 0.05),
    piece(new THREE.SphereGeometry(0.045, 10, 8), '#d8b567', 'metal', door + 0.24, 0.6, back + 0.1),
    piece(box(0.28, 0.2, 0.1), '#2b3038', 'metal', door, 1.39, back + 0.05),
  ]);
  const bulb = mesh(
    new THREE.SphereGeometry(0.085, 14, 10),
    new THREE.MeshBasicMaterial({ color: '#7dffab', toneMapped: false }),
  );
  bulb.position.set(door, 1.39, back + 0.12);
  const aura = mesh(new THREE.PlaneGeometry(0.9, 0.9), glow('#2fe070', 0.85));
  aura.position.set(door, 1.39, back + 0.2);
  spia.position.set(door, 1.1, back + 0.5);

  // Il carrellino: la sua parte davanti è +x.
  const cart = add(new THREE.Group());
  const wheels: THREE.BufferGeometry[] = [];
  for (const x of [-0.2, 0.2])
    for (const z of [-0.27, 0.27])
      wheels.push(
        piece(rod(0.11, 0.06, 16).rotateX(Math.PI / 2), '#22252b', 'paint', x, 0.11, z),
        piece(rod(0.04, 0.075).rotateX(Math.PI / 2), '#aab3bc', 'metal', x, 0.11, z),
      );
  solid(
    [
      ...wheels,
      piece(box(0.62, 0.08, 0.46), '#a97c4e', 'wood', 0, 0.19),
      piece(box(0.64, 0.035, 0.48), '#5c4029', 'wood', 0, 0.15),
      piece(box(0.2, 0.13, 0.22), '#5c4029', 'wood', -0.03, 0.295),
      piece(rod(0.03, 0.14), '#c9a45a', 'metal', -0.03, 0.4),
      piece(rod(0.085, 0.13, 16).rotateZ(Math.PI / 2), '#39424d', 'metal', -0.12, HORN),
      piece(rod(0.018, 0.44), '#aab3bc', 'metal', -0.31, 0.41, -0.17),
      piece(rod(0.018, 0.44), '#aab3bc', 'metal', -0.31, 0.41, 0.17),
      piece(rod(0.028, 0.38).rotateX(Math.PI / 2), '#22252b', 'paint', -0.31, 0.63),
      piece(rod(0.012, 0.2), '#aab3bc', 'metal', -0.24, 0.33, 0.17),
    ],
    cart,
  );
  const profile = [
    [0.05, 0],
    [0.058, 0.12],
    [0.08, 0.24],
    [0.125, 0.34],
    [0.19, 0.42],
    [0.27, 0.47],
  ].map(([r, h]) => new THREE.Vector2(r!, h!));
  const horn = mesh(
    merge([
      new THREE.LatheGeometry(profile, 28).rotateZ(-Math.PI / 2).translate(-0.08, HORN, 0),
      new THREE.TorusGeometry(0.27, 0.016, 8, 32).rotateY(Math.PI / 2).translate(0.39, HORN, 0),
    ]),
    new THREE.MeshStandardMaterial({
      color: '#d2a14a',
      emissive: '#3a2406',
      metalness: 0.95,
      roughness: 0.28,
      side: THREE.DoubleSide,
    }),
    cart,
  );
  horn.castShadow = true;
  const lamp = mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#ffe0a8', toneMapped: false }),
    cart,
  );
  lamp.position.set(-0.24, 0.47, 0.17);
  const lampLight = new THREE.PointLight('#ffbd72', 1.5, 2.4, 1.4);
  lampLight.position.set(-0.24, 0.75, 0.17);
  cart.add(lampLight);
  const pool = mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glow('#ff9d45', 0.16), cart);
  pool.position.y = 0.012;

  // Gli ostacoli: ognuno ha il suo materiale, per accendersi da solo.
  const things = obstacles.map((item) => {
    const node = solid(shapes(item), scene, item.kind === 'curtain' ? THREE.DoubleSide : undefined);
    cell(item.x, item.y, node.position);
    node.material.transparent = true;
    node.visible = false;
    return { item, node, glow: 0 };
  });
  // Due luci fredde, per ciò che risponde: sono sempre in scena, spente.
  const lamps = [0, 1].map(() => {
    const node = add(new THREE.PointLight('#a8e8ff', 0, 2.6, 1.2));
    return { node, thing: undefined as (typeof things)[number] | undefined };
  });
  let lampAt = 0;
  // Un muro che risponde si accende a chiazza.
  const answer = mesh(new THREE.PlaneGeometry(1.4, 1), glow('#79e4ff', 0));
  answer.visible = false;
  let answerGlow = 0;
  // Il punto dell'urto.
  const mark = mesh(
    new THREE.RingGeometry(0.4, 0.5, 32),
    new THREE.MeshBasicMaterial({
      color: '#ff9a2e',
      transparent: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
  );
  mark.visible = false;
  let markFor = 0;

  const dust = new THREE.InstancedMesh(
    keep(new THREE.OctahedronGeometry(0.035)),
    keep(
      new THREE.MeshBasicMaterial({
        color: '#aeeaff',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    ),
    GRAINS * 3,
  );
  dust.frustumCulled = false;
  dust.visible = false;
  scene.add(dust);

  // L'oscilloscopio, appoggiato al banco: lo si guarda di faccia. Sotto, la targhetta.
  camera.position.set(0, Math.sin(TILT) * 30, Math.cos(TILT) * 30);
  camera.lookAt(0, 0, 0);
  const W = n * 0.92;
  const glassW = W * 0.93;
  const glassH = glassW / 1.6;
  const plateH = (glassW * 150) / 512;
  const H = glassH + plateH + W * 0.14;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const foot = new THREE.Vector3(half + 0.4 + W / 2, 0.42, half - 0.25);
  const scope = add(new THREE.Group());
  scope.quaternion.copy(camera.quaternion);
  scope.position.copy(foot).addScaledVector(up, H / 2);
  const knobs = [-0.3, -0.2, 0.3].map((u) =>
    piece(
      rod(W * 0.022, W * 0.04, 14).rotateX(Math.PI / 2),
      '#c3cad1',
      'metal',
      u * W,
      H / 2 - glassH - W * 0.065,
      0.03,
    ),
  );
  solid(
    [
      piece(box(W, H, 0.22, 0.08), '#4c5a55', 'paint', 0, 0, -0.13),
      piece(
        box(glassW + 0.1, glassH + 0.1, 0.05),
        '#1c211f',
        'metal',
        0,
        H / 2 - glassH / 2 - W * 0.03,
        -0.035,
      ),
      ...knobs,
    ],
    scope,
  );
  solid([
    piece(box(W + 0.3, 0.1, 0.7), '#8a6440', 'wood', foot.x, 0.34, foot.z - 0.05),
    piece(box(0.1, 0.3, 0.5), '#5c4029', 'wood', foot.x - W / 2, 0.15, foot.z - 0.05),
    piece(box(0.1, 0.3, 0.5), '#5c4029', 'wood', foot.x + W / 2, 0.15, foot.z - 0.05),
  ]);
  const sheet = (w: number, h: number) => {
    const element = document.createElement('canvas');
    element.width = w;
    element.height = h;
    const map = keep(new THREE.CanvasTexture(element));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return { map, c: element.getContext('2d')! };
  };
  const flat = (w: number, h: number, map: THREE.Texture) => {
    const node = mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map, toneMapped: false }),
      scope,
    );
    return node;
  };
  const screen = sheet(512, 320);
  flat(glassW, glassH, screen.map).position.set(0, H / 2 - glassH / 2 - W * 0.03, 0.005);
  const plate = sheet(512, 150);
  {
    const c = plate.c;
    const brass = c.createLinearGradient(0, 0, 512, 150);
    brass.addColorStop(0, '#d9b56a');
    brass.addColorStop(0.5, '#f0d593');
    brass.addColorStop(1, '#b98f45');
    c.fillStyle = brass;
    c.fillRect(0, 0, 512, 150);
    c.strokeStyle = '#6d5020';
    c.lineWidth = 6;
    c.strokeRect(5, 5, 502, 140);
    c.fillStyle = '#2a1d08';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 46px system-ui, sans-serif';
    c.fillText(t('mg-eco.plate.1'), 256, 49, 470);
    c.fillText(t('mg-eco.plate.2'), 256, 104, 470);
  }
  flat(glassW, plateH, plate.map).position.set(0, -H / 2 + plateH / 2 + W * 0.025, 0.005);

  /** La riga del tempo fino a `at` metri: un picco alla partenza, uno a ogni ritorno già arrivato. */
  let shown: readonly Echo[] = [];
  function trace(at: number, stale: boolean): void {
    const c = screen.c;
    const x0 = 34;
    const step = (512 - x0 - 24) / MAX_METRES;
    const base = 232;
    c.fillStyle = '#04150d';
    c.fillRect(0, 0, 512, 320);
    c.strokeStyle = 'rgba(90,200,140,0.13)';
    c.lineWidth = 2;
    for (let y = 40; y < 320; y += 48) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(512, y);
      c.stroke();
    }
    // Le tacche: una ogni metro.
    c.fillStyle = '#d7ffe6';
    for (let k = 0; k <= MAX_METRES; k++) c.fillRect(x0 + k * step - 2.5, base + 14, 5, 34);
    c.fillRect(x0, base + 46, MAX_METRES * step, 3);
    c.font = '600 30px system-ui, sans-serif';
    c.textBaseline = 'alphabetic';
    c.textAlign = 'right';
    c.fillText(`${t('mg-eco.time')} →`, 500, 310);

    const peaks = [{ x: x0, h: 150 }];
    for (const echo of shown) {
      if (echo.distance > at) continue;
      peaks.push({ x: x0 + Math.max(echo.distance * step, 18), h: 30 + 120 * echo.strength });
    }
    c.globalAlpha = stale ? 0.45 : 1;
    c.strokeStyle = '#72ff9e';
    c.lineWidth = 6;
    c.lineJoin = 'round';
    c.shadowColor = '#72ff9e';
    c.shadowBlur = 10;
    c.beginPath();
    const end = shown.length ? x0 + Math.min(at, MAX_METRES) * step + 14 : 500;
    for (let x = 6; x <= end; x += 3) {
      let y = base;
      if (shown.length) for (const peak of peaks) y -= peak.h * Math.exp(-(((x - peak.x) / 6) ** 2));
      y += Math.sin(x * 1.7) * 0.8;
      if (x === 6) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.shadowBlur = 0;
    // Ai primi livelli c'è il numero; poi si contano le tacche.
    const first = shown[0];
    if (!run.level.ticks && first && first.distance <= at) {
      c.fillStyle = '#eafff1';
      c.font = '800 96px system-ui, sans-serif';
      c.textAlign = 'right';
      c.textBaseline = 'top';
      c.fillText(t('mg-eco.metres', { n: first.distance }), 496, 14);
    }
    c.globalAlpha = 1;
    screen.map.needsUpdate = true;
  }

  // ---- il suono che va e torna ----
  /** Il suono in volo: da dove, e da quanti metri di tempo. */
  let wave: { ping: Ping; at: number; heard: number } | null = null;
  const dummy = new THREE.Object3D();
  const mouth = new THREE.Vector3();

  function light(echo: Echo, dir: number, from: THREE.Vector3): void {
    if (echo.kind === 'wall') {
      const [dx, dy] = STEPS[dir]!;
      answer.position.set(from.x + dx * (echo.distance - 0.01), 0.5, from.z + dy * (echo.distance - 0.01));
      answer.rotation.y = dx ? Math.PI / 2 : 0;
      answerGlow = 1.4;
    } else {
      const thing = things.find(({ item }) => item.x === echo.x && item.y === echo.y);
      if (!thing) return;
      thing.glow = echo.kind === 'curtain' ? 0.8 : echo.kind === 'post' ? 1.1 : 1.5;
      shineOn(thing);
    }
  }

  function shineOn(thing: (typeof things)[number]): void {
    const lamp = lamps[lampAt++ % 2]!;
    lamp.thing = thing;
    lamp.node.position.set(thing.node.position.x - 0.35, 1.5, thing.node.position.z + 0.55);
  }

  /** Un fronte di polvere a `r` metri dalla bocca: i grani dal posto `slot` in poi. */
  function front(slot: number, r: number, dir: number, bright: number): void {
    const [dx, dy] = STEPS[dir]!;
    for (let i = 0; i < GRAINS; i++) {
      const u = (i / (GRAINS - 1)) * 2 - 1;
      const spread = Math.min(0.46, 0.18 + r * 0.22);
      const along = r - u * u * 0.16 - scatter(i + slot) * 0.12;
      const height = HORN + (scatter(i * 3 + slot) - 0.5) * (0.24 + r * 0.06);
      dummy.position.set(
        mouth.x + dx * along - dy * u * spread,
        height,
        mouth.z + dy * along + dx * u * spread,
      );
      dummy.scale.setScalar(bright > 0 && along >= 0 ? bright * (0.6 + scatter(i) * 0.8) : 0);
      dummy.rotation.set(r * 3 + i, i, 0);
      dummy.updateMatrix();
      dust.setMatrixAt(slot + i, dummy.matrix);
    }
  }

  function send(ping: Ping): void {
    clear();
    stale = false;
    wave = { ping, at: 0, heard: 0 };
    shown = ping.echoes;
    const [dx, dy] = STEPS[ping.dir]!;
    cell(ping.x, ping.y, mouth);
    mouth.x += dx * 0.5;
    mouth.z += dy * 0.5;
    // Senza movimento: subito il picco e le cose accese, che restano.
    if (reducedMotion) for (const echo of ping.echoes) light(echo, ping.dir, mouth);
    trace(reducedMotion ? MAX_METRES : 0, false);
  }

  function clear(): void {
    for (const thing of things) thing.glow = 0;
    answerGlow = 0;
  }

  // ---- il carrellino ----
  const target = new THREE.Vector3();
  let turned = run.dir;
  let facing = run.dir;
  let angle = -turned * (Math.PI / 2);
  let shove = 0;
  cell(run.x, run.y, cart.position);
  cart.rotation.y = angle;
  let lit = 0;
  let stale = false;

  /** I punti che devono stare nell'inquadratura. */
  const subject: THREE.Vector3[] = [];
  for (const x of [-half - 0.15, half + 0.15])
    subject.push(new THREE.Vector3(x, 0, half + 0.15), new THREE.Vector3(x, 1.5, back));
  const right = new THREE.Vector3(1, 0, 0);
  for (const u of [-W / 2 - 0.15, W / 2 + 0.15]) {
    subject.push(foot.clone().addScaledVector(right, u).setY(0));
    subject.push(
      scope.position
        .clone()
        .addScaledVector(right, u)
        .addScaledVector(up, H / 2),
    );
  }

  let aspect = 0;
  const seen = new THREE.Vector3();
  /** Centra la stanza e l'oscilloscopio e stringe il campo finché ci stanno. */
  function frame(): void {
    aspect = camera.aspect;
    let spanX = 0;
    let spanY = 0;
    for (let round = 0; round < 4; round++) {
      camera.updateMatrixWorld();
      let left = Infinity;
      let high = -Infinity;
      let low = Infinity;
      let far = -Infinity;
      let depth = 0;
      for (const point of subject) {
        seen.copy(point).applyMatrix4(camera.matrixWorldInverse);
        left = Math.min(left, seen.x / -seen.z);
        far = Math.max(far, seen.x / -seen.z);
        low = Math.min(low, seen.y / -seen.z);
        high = Math.max(high, seen.y / -seen.z);
        depth -= seen.z / subject.length;
      }
      spanX = (far - left) / 2;
      spanY = (high - low) / 2;
      camera.translateX(((left + far) / 2) * depth);
      camera.translateY(((low + high) / 2) * depth);
    }
    camera.fov = (2 * Math.atan(Math.max(spanX / aspect, spanY) * 1.01) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  scene.onBeforeRender = () => {
    if (camera.aspect !== aspect) frame();
  };
  frame();
  trace(0, false);

  const anchor = new THREE.Vector3();

  return {
    view: { scene, camera, contact: 0.15 },
    subject,
    /** Il suono appena partito. */
    send,
    /** Il carrellino si sta ancora muovendo. */
    get busy() {
      return shove > 0 || turned !== facing || cart.position.distanceToSquared(target) > 1e-4;
    },
    /** Il suono non è ancora tornato tutto. */
    get listening() {
      return !!wave && wave.heard < wave.ping.echoes.length;
    },
    /** Girato o avanzato: ciò che si è letto resta sullo schermo, più tenue. */
    moved(): void {
      stale = true;
      if (reducedMotion) clear();
      // Un suono ancora in volo non si svela prima del tempo.
      trace(wave && !reducedMotion ? wave.at : MAX_METRES, true);
    },
    bump(x: number, y: number): void {
      shove = reducedMotion ? 0 : 1;
      // A terra intorno alla cosa; contro un muro, in piedi sulla sua faccia.
      const inside = x >= 0 && y >= 0 && x < n && y < n;
      cell(x, y, mark.position, inside ? 0.02 : 0.52);
      mark.rotation.set(inside ? -Math.PI / 2 : 0, 0, 0);
      if (!inside) {
        const [dx, dy] = STEPS[run.dir]!;
        mark.position.x -= dx * 0.48;
        mark.position.z -= dy * 0.48;
        mark.rotation.y = dx ? Math.PI / 2 : 0;
      }
      markFor = 1.2;
      const thing = things.find(({ item }) => item.x === x && item.y === y);
      if (!thing) return;
      thing.glow = 1.2;
      shineOn(thing);
    },
    /** Il centro del carrellino (`side` 0) o un metro avanti, a sinistra (3) o a destra (1). */
    anchor(side: 0 | 1 | 3 | 'ahead'): THREE.Vector3 {
      anchor.copy(cart.position).setY(HORN);
      if (side === 0) return anchor;
      const [dx, dy] = STEPS[side === 'ahead' ? run.dir : (run.dir + side) % 4]!;
      anchor.x += dx;
      anchor.z += dy;
      return anchor;
    },
    /** Avanti di `delta` secondi; `arrived` è chiamata a ogni eco che torna. */
    update(delta: number, arrived: (echo: Echo) => void): void {
      if (camera.aspect !== aspect) frame();
      facing = run.dir;
      cell(run.x, run.y, target);
      // Si gira e si avanza a velocità costante, per la via più corta.
      const want = -facing * (Math.PI / 2);
      const off = Math.atan2(Math.sin(want - angle), Math.cos(want - angle));
      const swing = reducedMotion ? 9 : delta * 8;
      if (Math.abs(off) <= swing) {
        angle = want;
        turned = facing;
      } else {
        angle += Math.sign(off) * swing;
        turned = -1;
      }
      cart.rotation.y = angle;
      const way = cart.position.distanceTo(target);
      const roll = reducedMotion ? 9 : delta * 3.5;
      // Il rinculo dell'urto non deve allontanare il carrellino dal suo posto.
      if (way <= roll || shove > 0) cart.position.copy(target);
      else cart.position.lerp(target, roll / way);
      if (shove > 0) {
        shove = Math.max(0, shove - delta * 3.5);
        const push = Math.sin(shove * Math.PI) * 0.12;
        const [dx, dy] = STEPS[run.dir]!;
        cart.position.x += dx * push;
        cart.position.z += dy * push;
      }

      if (wave) {
        const { ping, heard } = wave;
        const before = wave.at;
        wave.at += delta / METRE;
        const { at } = wave;
        const { echoes, dir } = ping;
        for (let i = heard; i < echoes.length; i++) {
          const echo = echoes[i]!;
          if (at < echo.distance) break;
          wave.heard = i + 1;
          arrived(echo);
        }
        const last = echoes[echoes.length - 1]!.distance;
        dust.visible = !reducedMotion && at <= last + 0.3;
        // L'andata copre un metro nella metà del tempo; il ritorno parte quando l'andata tocca.
        front(0, at * 2, dir, at * 2 <= last ? 1.2 : 0);
        for (let i = 0; i < 2; i++) {
          const echo = echoes[i];
          const out = echo ? echo.distance / 2 : Infinity;
          const r = echo ? echo.distance - (at - out) * 2 : 0;
          const on = echo && at >= out && r >= 0;
          front(GRAINS * (i + 1), r, dir, on ? 0.35 + echo.strength : 0);
          // La cosa si accende quando l'onda la tocca.
          if (echo && !reducedMotion && before <= out && at > out) light(echo, dir, mouth);
        }
        dust.instanceMatrix.needsUpdate = true;
        if (!reducedMotion) trace(at, stale);
        if (at > last + 0.6) {
          wave = null;
          dust.visible = false;
        }
      }

      // Finita la partita torna la luce e si vede la stanza com'è.
      if (run.status !== 'on') lit = reducedMotion ? 1 : Math.min(1, lit + delta * 1.6);
      scene.environmentIntensity = 0.05 + lit * 0.55;
      sky.intensity = 0.2 + lit * 0.65;
      sun.intensity = lit * 2.2;
      const fade = reducedMotion ? 0 : delta;
      for (const thing of things) {
        const shine = Math.min(1, thing.glow) * (1 - lit);
        thing.node.visible = shine > 0.02 || lit > 0;
        const { material } = thing.node;
        material.opacity = Math.max(lit, Math.min(1, thing.glow * 1.6));
        material.emissive.setRGB(0, 0.035 * shine, 0.06 * shine);
        thing.glow = Math.max(0, thing.glow - fade * 0.8);
      }
      for (const { node, thing } of lamps) node.intensity = Math.min(1, thing?.glow ?? 0) * (1 - lit) * 7;
      answer.visible = answerGlow > 0;
      answer.material.opacity = Math.min(1, answerGlow) * 0.75;
      answerGlow = Math.max(0, answerGlow - fade * 1.1);
      // Se è andata male il segno resta.
      if (run.status !== 'lost') markFor = Math.max(0, markFor - delta);
      mark.visible = markFor > 0;
      mark.material.opacity = Math.min(1, markFor * 2);
    },
    dispose(): void {
      for (const item of owned) item.dispose();
      dust.dispose();
      lampLight.dispose();
      for (const { node } of lamps) node.dispose();
      spia.dispose();
      sky.dispose();
      scene.clear();
    },
  };
}
