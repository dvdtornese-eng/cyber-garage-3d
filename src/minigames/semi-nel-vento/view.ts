// Sotto l'albero largo del boschetto, nella piazza vera: il cesto sull'erba, i semi e le foglie secche che
// scendono dalla chioma, i bruscoli che dicono da che parte tira il vento.

import {
  AdditiveBlending,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { layout } from '../../content/areas/campus';
import { isPhone } from '../../rendering/device';
import { seeThrough } from '../../rendering/see-through';
import { withSurfaces } from '../../rendering/surfaces';
import { canvasTexture, merge, paint, random } from '../../world/campus/kit';
import { clearPeople, dimPiazza, piazzaStage, setAside } from '../../world/campus/stage';
import { AIR, HALF, MOUTH, TOP, type Game, type Item } from './logic';

/** Quanto davanti al tronco cadono le cose, e dove sta l'obiettivo rispetto a lì. */
const AHEAD = 1.9;
const AWAY = 5.2;
const RAIN = 40;
const MOTES = 40;
/** Quanto resta per terra ciò che è sfuggito, e quanto dura il seme che salta fuori. */
const LIE = 1.2;
const POP = 0.7;

/** Dove stanno nel cesto i semi presi: a mucchio, fin sopra il bordo. */
const HEAP: readonly (readonly [number, number, number])[] = [
  [-0.14, 0.34, 0.08],
  [0.04, 0.33, 0.13],
  [0.15, 0.34, 0],
  [-0.04, 0.35, -0.06],
  [-0.16, 0.35, -0.07],
  [0.08, 0.37, -0.1],
  [-0.07, 0.41, 0.06],
  [0.07, 0.42, 0.03],
  [0, 0.47, -0.01],
];

/** Vimini intrecciati: parete dentro e fuori, i giri orizzontali, i montanti, il bordo e due prese. */
function basketShape(): BufferGeometry {
  const straw = '#c99752';
  const dark = '#7d5326';
  const radius = (y: number) => 0.2 + (y / MOUTH) * 0.09;
  const parts: BufferGeometry[] = [];
  // Un solo giro del profilo: su di fuori, giù di dentro, così si vedono tutte e due le pareti.
  const wall = [
    [radius(0) - 0.008, 0.01],
    [radius(MOUTH) - 0.008, MOUTH - 0.01],
    [radius(MOUTH) - 0.03, MOUTH - 0.01],
    [radius(0) - 0.03, 0.03],
    [0, 0.03],
  ].map(([r, y]) => new Vector2(r, y));
  parts.push(paint(new LatheGeometry(wall, 28), dark, 'wood'));
  for (let i = 0; i < 7; i++) {
    const y = 0.035 + i * 0.046;
    const ring = new TorusGeometry(radius(y), 0.017, 6, 36).rotateX(Math.PI / 2);
    parts.push(paint(ring, i % 2 ? straw : '#b5813f', 'wood').translate(0, y, 0));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const stave = new CylinderGeometry(0.011, 0.011, MOUTH, 5);
    stave.rotateZ(-Math.atan2(radius(MOUTH) - radius(0), MOUTH));
    stave.translate(radius(MOUTH / 2) + 0.012, MOUTH / 2, 0).rotateY(a);
    parts.push(paint(stave, '#dbb06a', 'wood'));
  }
  const rim = new TorusGeometry(radius(MOUTH), 0.032, 8, 40).rotateX(Math.PI / 2);
  parts.push(paint(rim, '#e0b873', 'wood').translate(0, MOUTH, 0));
  for (const side of [-1, 1]) {
    const handle = new TorusGeometry(0.08, 0.018, 6, 14, Math.PI);
    handle.rotateY(Math.PI / 2).translate(side * (radius(MOUTH) + 0.02), MOUTH - 0.03, 0);
    parts.push(paint(handle, dark, 'wood'));
  }
  return merge(parts);
}

/** Un seme tondo col suo cappuccio, grosso quanto basta per vederlo. */
function nut(size = 1.3): BufferGeometry[] {
  const body = new SphereGeometry(0.085 * size, 16, 12).scale(1, 1.15, 1);
  const cap = new SphereGeometry(0.09 * size, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.33);
  cap.scale(1, 1.15, 1).translate(0, 0.006 * size, 0);
  const stalk = new CylinderGeometry(0.008 * size, 0.012 * size, 0.05 * size, 6);
  stalk.translate(0, 0.12 * size, 0);
  return [paint(body, '#f4b92c'), paint(cap, '#7a4a18'), paint(stalk, '#5d3b14')];
}

/** Il seme con le ali: due lame sottili, un poco piegate, da un nocciolo. */
function wings(): BufferGeometry {
  const blade = new Shape();
  blade.moveTo(0, 0);
  blade.quadraticCurveTo(0.1, 0.1, 0.25, 0.07);
  blade.quadraticCurveTo(0.27, -0.01, 0.16, -0.035);
  blade.quadraticCurveTo(0.07, -0.04, 0, 0);
  const parts = nut(0.9);
  for (const side of [-1, 1]) {
    const wing = new ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: false, curveSegments: 8 });
    const at = wing.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) + at.getX(i) ** 2 * 0.6);
    wing.computeVertexNormals();
    wing.scale(1.25, 1.25, 1).rotateZ(0.5);
    if (side < 0) wing.rotateY(Math.PI);
    parts.push(paint(wing, '#d9d35a').translate(side * 0.035, 0.02, 0));
  }
  return merge(parts);
}

/** Una foglia secca: lamina accartocciata con la sua nervatura e il picciolo. */
function dryLeaf(): BufferGeometry {
  const outline = new Shape();
  outline.moveTo(-0.16, 0);
  for (const [cx, cy, x, y] of [
    [-0.14, 0.1, -0.07, 0.08],
    [-0.03, 0.15, 0.02, 0.085],
    [0.1, 0.1, 0.17, 0],
    [0.09, -0.1, 0.02, -0.085],
    [-0.04, -0.14, -0.08, -0.07],
    [-0.14, -0.08, -0.16, 0],
  ] as const)
    outline.quadraticCurveTo(cx, cy, x, y);
  const curl = (x: number, y: number) => y * y * 3.4 - x * x * 1.6;
  const bend = (geometry: BufferGeometry) => {
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) + curl(at.getX(i), at.getY(i)));
    geometry.computeVertexNormals();
    return geometry;
  };
  const blade = bend(new ExtrudeGeometry(outline, { depth: 0.007, bevelEnabled: false, curveSegments: 6 }));
  const parts = [paint(blade, '#c4692b', 'bark')];
  for (const [length, angle, x] of [
    [0.34, 0, -0.02],
    [0.1, 0.8, -0.03],
    [0.1, -0.8, -0.03],
    [0.08, 0.8, 0.04],
    [0.08, -0.8, 0.04],
  ] as const) {
    const vein = new CylinderGeometry(0.004, 0.007, length, 5, 6).rotateZ(-Math.PI / 2);
    // I nervi di lato partono dalla nervatura di mezzo.
    if (angle) vein.translate(length / 2, 0, 0).rotateZ(angle);
    parts.push(paint(bend(vein.translate(x, 0, 0.012)), '#6e3414', 'bark'));
  }
  return merge(parts).scale(1.3, 1.3, 1.3);
}

export function createSeedsView(
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  reducedMotion: boolean,
) {
  const [tx, tz] = layout.secrets.bigTree;
  const middle = tx + AHEAD;
  const camera = new PerspectiveCamera(34, 16 / 9, 0.1, 200);
  camera.position.set(middle + AWAY, 1.45, tz);
  camera.lookAt(middle, 1.28, tz);
  camera.updateMatrixWorld();

  const piazza = piazzaStage({ camera, ...setup });
  const scene = piazza.scene;
  const relight = dimPiazza(scene, 0.85);
  // Chi è vicino si fa da parte, e così chi gioca: sul prato resta solo il cesto.
  const crowd = clearPeople(scene, (x, z) => Math.hypot(x - middle, z - tz) < 6);
  const player = scene.getObjectByName('player');
  const shown = player?.visible ?? false;
  /** Il foro che lascia vedere chi gioca dietro gli ostacoli qui bucherebbe il tronco. */
  const thinning = seeThrough.value.w;
  function tidy(): void {
    if (player) player.visible = false;
    seeThrough.value.w = 0;
    crowd.update();
  }
  tidy();
  // Ciò che sta fra l'obiettivo e il prato davanti al tronco si fa da parte.
  const [bx, bz] = layout.secrets.seedBasket;
  const aside = setAside(scene, [
    // Il cesto lasciato al piede dell'albero: ora è quello che si muove.
    [bx, bz, 0.55],
    [middle + 0.4, tz, 1.5],
    [middle + 2.8, tz, 2.4],
    [middle + AWAY, tz, 2],
  ]);
  aside(true);

  // Tutto ciò che è del gioco: x a destra di chi guarda, z verso di lui.
  const stage = new Group();
  stage.position.set(middle, 0, tz);
  stage.rotation.y = Math.PI / 2;
  scene.add(stage);
  stage.updateMatrixWorld(true);

  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T): T => (owned.push(item), item);
  const coloured = (roughness: number, glow = '#000000') =>
    keep(
      withSurfaces(new MeshStandardMaterial({ vertexColors: true, roughness, emissive: glow })),
    ) as Material;

  const basket = new Group();
  stage.add(basket);
  const wicker = new Mesh(keep(basketShape()), coloured(0.7, '#2a1806'));
  wicker.castShadow = wicker.receiveShadow = true;
  basket.add(wicker);

  // Due punte ai lati del cesto: da qui si sposta. Spariscono appena lo si muove.
  const arrows = new Mesh(
    keep(
      merge(
        [-1, 1].map((side) =>
          paint(new ConeGeometry(0.085, 0.15, 14), '#b8ff3a')
            .rotateZ((-side * Math.PI) / 2)
            .translate(side * 0.52, 0.19, 0.05),
        ),
      ),
    ),
    coloured(0.4, '#5f9c14'),
  );
  basket.add(arrows);

  const swarm = (geometry: BufferGeometry, material: Material, count: number) => {
    const mesh = new InstancedMesh(keep(geometry), material, count);
    mesh.frustumCulled = false;
    mesh.count = 0;
    owned.push(mesh);
    stage.add(mesh);
    return mesh;
  };
  const seedSkin = coloured(0.35, '#6b4300');
  // Sul telefono ciò che scende è un poco più grosso: lo schermo è piccolo.
  const big = isPhone() ? 1.3 : 1;
  const grown = (geometry: BufferGeometry) => geometry.scale(big, big, big);
  const seeds = swarm(grown(merge(nut())), seedSkin, RAIN + HEAP.length);
  const winged = swarm(grown(wings()), seedSkin, RAIN);
  const leaves = swarm(grown(dryLeaf()), coloured(0.8, '#3a1805'), RAIN);
  seeds.castShadow = winged.castShadow = leaves.castShadow = true;

  // Un alone caldo dietro ai semi: sono quelli da prendere.
  const aura = keep(
    canvasTexture(64, 64, (ctx) => {
      const light = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
      light.addColorStop(0, 'rgba(255,225,120,0.75)');
      light.addColorStop(0.5, 'rgba(255,190,60,0.25)');
      light.addColorStop(1, 'rgba(255,170,40,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 64, 64);
    }),
  );
  const halos = swarm(
    new PlaneGeometry(0.6 * big, 0.6 * big),
    keep(
      new MeshBasicMaterial({
        map: aura,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        fog: false,
      }),
    ),
    RAIN,
  );

  // I bruscoli portati dal vento.
  const motes = swarm(
    new OctahedronGeometry(0.01),
    keep(new MeshBasicMaterial({ color: '#f1ddb0', transparent: true, opacity: 0.6 })),
    MOTES,
  );
  const rand = random(8117);
  const dust = Array.from({ length: MOTES }, () => ({
    x: rand() * 5,
    y: 0.25 + rand() * 2.4,
    z: rand() * 0.9 - 0.55,
  }));

  const dummy = new Object3D();
  function put(mesh: InstancedMesh, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count++, dummy.matrix);
  }

  let clock = 0;
  let blown = 0;
  /** Il seme che salta fuori per colpa di una foglia: da quando. */
  let popped = -Infinity;
  let popSide = 1;

  function falling(game: Game, item: Item, now: number): void {
    // Passata l'altezza della bocca: dentro sparisce, fuori va a terra e resta un attimo.
    if (item.state === 'wait') return;
    const after = now - item.land;
    if (item.state === 'in' && !(item.kind === 'leaf' && after < 0.45)) return;
    if (after > LIE) return;
    const floor = 0.06;
    let x = game.x(item, Math.min(now, item.land + (MOUTH - floor) / AIR[item.kind].fall));
    let y = Math.max(floor, game.y(item, now));
    if (item.state === 'in') {
      x = game.basket;
      y = MOUTH + 0.08;
    }
    const age = reducedMotion ? 0 : now - item.born;
    const flat = y <= floor;
    if (item.kind === 'leaf') {
      put(
        leaves,
        x,
        y,
        0.03,
        flat ? -1.35 : Math.sin(age * 1.7 + item.phase) * 0.45,
        Math.sin(age * 1.3 + item.phase) * 0.6,
        item.phase + (reducedMotion ? 0 : Math.sin(age * 2.6 + item.phase) * 0.7),
      );
    } else if (item.kind === 'winged') {
      put(winged, x, y, 0, flat ? -1.4 : 0.25, age * 5 + item.phase * (reducedMotion ? 0 : 1), 0);
    } else put(seeds, x, y, 0, 0, age, Math.sin(age * 2 + item.phase) * 0.3);
    if (item.kind !== 'leaf' && !flat) put(halos, x, y, -0.1);
  }

  function draw(game: Game, delta: number): void {
    clock += delta;
    basket.position.x = game.basket;
    if (Math.abs(game.basket) > 0.2) arrows.visible = false;
    piazza.fountain(reducedMotion ? 0 : clock);
    tidy();
    seeds.count = winged.count = leaves.count = halos.count = motes.count = 0;
    for (const item of game.items) falling(game, item, game.time);
    HEAP.slice(0, game.count).forEach(([x, y, z], i) => put(seeds, game.basket + x, y, z, z * 3, i, x * 3));
    const out = (clock - popped) / POP;
    if (out < 1)
      put(
        seeds,
        game.basket + popSide * out * 0.75,
        Math.max(0.06, MOUTH + 0.1 + out * 1.8 - out * out * 2.4),
        0.15,
        out * 7,
        0,
        out * 5,
      );
    const wind = game.wind(game.time);
    blown += wind * delta * 2.4;
    if (wind !== 0)
      for (const mote of dust) {
        const x = ((((mote.x + blown) % 5) + 5) % 5) - 2.5;
        dummy.scale.set(1 + Math.abs(wind) * 11, 1, 1);
        put(motes, x, mote.y + Math.sin(x * 3 + mote.x) * 0.05, mote.z);
      }
    dummy.scale.setScalar(1);
    for (const mesh of [seeds, winged, leaves, halos, motes]) mesh.instanceMatrix.needsUpdate = true;
  }

  const subject = [-1, 1].flatMap((side) => [
    stage.localToWorld(new Vector3(side * (HALF + 0.75), 0, 0)),
    stage.localToWorld(new Vector3(side * (HALF + 0.75), TOP, 0)),
  ]);
  const point = new Vector3();
  const other = new Vector3();

  return {
    scene,
    camera,
    contact: 0.5,
    subject,
    draw,
    /** La bocca del cesto, nel mondo. */
    mouth(x: number): [number, number, number] {
      stage.localToWorld(point.set(x, MOUTH, 0));
      return [point.x, point.y, point.z];
    },
    /** Un punto del cesto o di ciò che scende, per il cerchio della prova. */
    spot(x: number, y: number): Vector3 {
      return stage.localToWorld(point.set(x, y, 0));
    },
    /** Dal pixel dello schermo alla posizione lungo il prato. */
    across(clientX: number, canvas: HTMLElement): number {
      const screen = canvas.getBoundingClientRect();
      camera.updateMatrixWorld();
      const left = stage.localToWorld(point.set(-1, MOUTH, 0)).project(camera).x;
      const right = stage.localToWorld(other.set(1, MOUTH, 0)).project(camera).x;
      const at = ((clientX - screen.left) / screen.width) * 2 - 1;
      return ((at - left) / (right - left)) * 2 - 1;
    },
    /** Una foglia nel cesto: un seme salta fuori. */
    pop(side: number): void {
      popped = clock;
      popSide = side;
    },
    dispose(): void {
      stage.removeFromParent();
      for (const item of owned) item.dispose();
      aside(false);
      crowd.restore();
      if (player) player.visible = shown;
      seeThrough.value.w = thinning;
      relight();
      piazza.release();
    },
  };
}
