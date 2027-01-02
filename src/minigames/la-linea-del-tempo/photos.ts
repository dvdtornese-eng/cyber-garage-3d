// Le fotografie: il gioco le scatta davvero. Un angolo di tavolo con la tazza di Elio, un portapenne che fa da
// meridiana, la caffettiera e la cosa di quel momento, ripresi una volta sola in tante piccole immagini.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { painted, scatter } from '../shell/stage';
import type { Piece } from './logic';

/** Dove stanno le cose sul tavolo ripreso. */
const AT = {
  mug: [0.66, 0, 0.94],
  thing: [-0.72, 0, 0.86],
  pot: [-0.06, 0, 1.1],
  pens: [0, 0, -0.42],
} as const;
/** La tazza: raggio e altezza. */
const MUG = { r: 0.43, h: 1.24 };
/** Dove guarda la macchina fotografica (x, y, z) e da quanto lontano. */
const FRAME = [0, 0, -0.22, 5.65] as const;
/** Larghezza e altezza della foto, in pixel. */
export const SHOT = { w: 288, h: 336 };

type Keep = <T extends { dispose(): void }>(item: T) => T;

export function createPhotos(environment: THREE.Texture, keep: Keep) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(30, SHOT.w / SHOT.h, 0.1, 30);
  const sky = new THREE.HemisphereLight('#eef2ff', '#7a5636', 1);
  const sun = new THREE.DirectionalLight('#ffe0b0', 2);
  scene.add(sky, sun);

  const paint = (color: string, roughness = 0.5, metalness = 0, opacity = 1) =>
    keep(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        opacity,
        transparent: opacity < 1,
        depthWrite: opacity === 1,
      }),
    );
  const add = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const tube = (top: number, bottom: number, h: number, sides = 24, open = false) =>
    new THREE.CylinderGeometry(top, bottom, h, sides, 1, open);
  const ring = (r: number, thick: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, thick, 8, 28, arc);
  const block = (x: number, y: number, z: number, round = 0.02) => new RoundedBoxGeometry(x, y, z, 2, round);
  const group = (at: readonly [number, number, number]) => {
    const node = new THREE.Group();
    node.position.set(...at);
    scene.add(node);
    return node;
  };

  // Il piano: rovere chiaro, perché le ombre si leggano.
  const oak = keep(
    painted(512, 512, (c) => {
      c.fillStyle = '#c9a477';
      c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 130; i++) {
        const y = scatter(i) * 512;
        c.strokeStyle = i % 3 ? 'rgba(122,82,46,0.22)' : 'rgba(238,212,170,0.35)';
        c.lineWidth = 1 + scatter(i + 9) * 3;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(170, y + scatter(i + 3) * 18 - 9, 340, y - scatter(i + 5) * 14, 512, y);
        c.stroke();
      }
    }),
  );
  const ground = add(
    scene,
    new THREE.PlaneGeometry(9, 9),
    keep(new THREE.MeshStandardMaterial({ map: oak, roughness: 0.62 })),
  );
  ground.rotation.x = -Math.PI / 2;

  // Le ombre sono dipinte: uguali in ogni qualità, e quella del portapenne gira come una lancetta.
  const soft = (draw: (c: CanvasRenderingContext2D) => void, h = 128) =>
    keep(
      new THREE.MeshBasicMaterial({
        map: keep(
          painted(128, h, (c) => {
            // Si disegna fuori dalla tela: resta solo la sfumatura.
            c.shadowColor = 'rgba(40,20,6,0.92)';
            c.shadowBlur = 7;
            c.shadowOffsetX = 128;
            c.translate(-128, 0);
            c.fillStyle = c.strokeStyle = '#28140a';
            draw(c);
          }),
        ),
        transparent: true,
        depthWrite: false,
      }),
    );
  const long = soft((c) => {
    // Il bicchiere e, sopra, le matite strette in un fascio: larga e piena come una lancetta.
    c.beginPath();
    for (const [x, y] of [
      [28, 252],
      [34, 150],
      [44, 140],
      [46, 44],
      [64, 8],
      [82, 44],
      [84, 140],
      [94, 150],
      [100, 252],
    ] as const)
      c.lineTo(x, y);
    c.fill();
  }, 256);
  const blob = soft((c) => {
    c.beginPath();
    c.arc(64, 64, 46, 0, Math.PI * 2);
    c.fill();
  });
  const flat = (material: THREE.Material, w: number, h: number, from = 0, y = 0.006) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    geometry.translate(0, from * h, 0);
    geometry.rotateX(-Math.PI / 2);
    return add(scene, geometry, material, 0, y, 0);
  };
  const penShadow = flat(long, 1.2, 1.75, 0.5, 0.012);
  penShadow.position.set(...AT.pens);
  penShadow.position.y = 0.012;
  const under = [
    [AT.mug, 1.25],
    [AT.thing, 1.05],
    [AT.pot, 0.85],
    [AT.pens, 0.7],
  ].map(([at, size]) => {
    const node = flat(blob, size as number, size as number);
    return { node, at: at as readonly [number, number, number] };
  });

  // La tazza di vetro, con le tacche: il caffè si vede di lato.
  const mug = group(AT.mug);
  const glass = paint('#dceff2', 0.04, 0.1, 0.13);
  const rim = paint('#f4fbfc', 0.1, 0.2, 0.85);
  add(mug, tube(MUG.r, MUG.r * 0.94, MUG.h, 32, true), glass, 0, MUG.h / 2);
  add(mug, ring(MUG.r, 0.028), rim, 0, MUG.h).rotation.x = Math.PI / 2;
  add(mug, ring(MUG.r * 0.94, 0.028), rim, 0, 0.03).rotation.x = Math.PI / 2;
  add(
    mug,
    ring(0.28, 0.05, Math.PI * 1.15),
    paint('#e6f5f7', 0.08, 0.2, 0.7),
    MUG.r - 0.02,
    0.68,
  ).rotation.z = -Math.PI * 0.57;
  for (let i = 1; i < 5; i++)
    add(
      mug,
      new THREE.BoxGeometry(i % 2 ? 0.09 : 0.15, 0.016, 0.01),
      rim,
      -0.2,
      (MUG.h * i) / 5,
      MUG.r * 0.9,
    );
  // Il caffè non prende luce: resta scuro in ogni foto, e il suo livello salta agli occhi.
  const dark = keep(new THREE.MeshBasicMaterial({ color: '#2a1004' }));
  const coffee = add(mug, tube(MUG.r * 0.93, MUG.r * 0.9, 1, 32, true), dark);
  const froth = keep(new THREE.MeshBasicMaterial({ color: '#7a3f17' }));
  const crema = add(mug, new THREE.CircleGeometry(MUG.r * 0.92, 32), froth);
  crema.rotation.x = -Math.PI / 2;

  // Il portapenne.
  const pens = group(AT.pens);
  pens.scale.setScalar(1.3);
  add(pens, tube(0.24, 0.22, 0.5, 20, true), paint('#1f6a6a', 0.35, 0.5), 0, 0.25).material.side =
    THREE.DoubleSide;
  add(pens, ring(0.24, 0.02), paint('#d9b063', 0.3, 0.9), 0, 0.5).rotation.x = Math.PI / 2;
  ['#d8402f', '#f0b62c', '#2f66c4'].forEach((color, i) => {
    const pencil = new THREE.Group();
    add(pencil, tube(0.035, 0.035, 0.46, 6), paint(color, 0.4), 0, 0.23);
    add(pencil, new THREE.ConeGeometry(0.035, 0.1, 6), paint('#e8c9a0'), 0, 0.51);
    pencil.position.set((i - 1) * 0.09, 0.08, i === 1 ? -0.05 : 0.04);
    pencil.rotation.z = (1 - i) * 0.2;
    pens.add(pencil);
  });

  // La caffettiera: c'è solo nelle foto fatte dal rabbocco in poi.
  const pot = group(AT.pot);
  pot.scale.setScalar(0.85);
  const steel = paint('#c4c9cf', 0.25, 0.95);
  const black = paint('#17171a', 0.35);
  add(pot, tube(0.17, 0.26, 0.34, 8), steel, 0, 0.17);
  add(pot, tube(0.19, 0.19, 0.06, 8), black, 0, 0.37);
  add(pot, tube(0.25, 0.17, 0.32, 8), steel, 0, 0.56);
  add(pot, tube(0.04, 0.24, 0.08, 8), steel, 0, 0.76);
  add(pot, new THREE.SphereGeometry(0.05, 10, 8), black, 0, 0.83);
  add(pot, block(0.07, 0.34, 0.08), black, -0.31, 0.55);
  add(pot, block(0.14, 0.06, 0.08), black, -0.26, 0.7);

  // Le nove cose.
  const things = Array.from({ length: 9 }, () => group(AT.thing));
  for (const node of things) node.scale.setScalar(1.15);
  const [keys, book, apple, scissors, specs, post, lens, battery, die] = things as [
    THREE.Group,
    THREE.Group,
    THREE.Group,
    THREE.Group,
    THREE.Group,
    THREE.Group,
    THREE.Group,
    THREE.Group,
    THREE.Group,
  ];
  const lie = (mesh: THREE.Mesh) => ((mesh.rotation.x = -Math.PI / 2), mesh);
  const brass = paint('#d6a83c', 0.28, 0.9);
  lie(add(keys, ring(0.15, 0.028), steel, -0.18, 0.05, -0.14));
  for (const [turn, material] of [
    [0.5, brass],
    [-0.35, steel],
  ] as const) {
    const one = new THREE.Group();
    lie(add(one, ring(0.09, 0.04), material, 0, 0.05, 0.08));
    add(one, block(0.07, 0.05, 0.38), material, 0, 0.05, 0.34);
    add(one, block(0.11, 0.05, 0.07), material, 0.07, 0.05, 0.48);
    one.position.set(-0.14, 0, -0.08);
    one.rotation.y = turn + 0.35;
    keys.add(one);
  }
  const red = paint('#a83226', 0.55);
  add(book, block(0.66, 0.05, 0.82), red, 0, 0.03);
  add(book, block(0.6, 0.12, 0.76), paint('#f1e8d0', 0.8), 0.02, 0.11);
  add(book, block(0.66, 0.05, 0.82), red, 0, 0.2);
  add(book, block(0.07, 0.22, 0.82), red, -0.31, 0.115);
  add(book, block(0.34, 0.012, 0.16), brass, 0.03, 0.232, -0.14);
  book.rotation.y = 0.25;
  add(apple, new THREE.SphereGeometry(0.3, 24, 18), paint('#c9202a', 0.25), 0, 0.28).scale.y = 0.92;
  add(apple, tube(0.018, 0.025, 0.18, 6), paint('#5a3a1c'), 0.02, 0.6).rotation.z = -0.25;
  add(apple, new THREE.SphereGeometry(0.11, 10, 6), paint('#4f8a2b', 0.4), 0.13, 0.6).scale.set(
    1,
    0.18,
    0.55,
  );
  const orange = paint('#ef7b16', 0.4);
  for (const side of [-1, 1]) {
    lie(add(scissors, ring(0.13, 0.045), orange, side * 0.2, 0.06, 0.28));
    add(scissors, block(0.075, 0.035, 0.74), steel, side * 0.01, 0.06, -0.08).rotation.y = side * 0.3;
  }
  add(scissors, tube(0.04, 0.04, 0.1, 10), brass, 0, 0.07, -0.04);
  for (const side of [-1, 1]) {
    add(specs, ring(0.17, 0.035), black, side * 0.22, 0.19);
    add(specs, new THREE.CircleGeometry(0.16, 20), glass, side * 0.22, 0.19);
    add(specs, block(0.035, 0.035, 0.48), black, side * 0.4, 0.24, -0.24);
  }
  add(specs, block(0.12, 0.035, 0.035), black, 0, 0.25);
  add(post, block(0.78, 0.05, 0.52), paint('#f4efe2', 0.7), 0, 0.04);
  for (const side of [-1, 1])
    add(post, block(0.47, 0.01, 0.018, 0.004), paint('#8d8470'), side * 0.19, 0.07, -0.11).rotation.y =
      side * 0.62;
  add(post, block(0.13, 0.015, 0.14), red, 0.28, 0.072, -0.14);
  add(post, block(0.34, 0.01, 0.025, 0.004), paint('#4a5a78'), 0, 0.07, 0.12);
  post.rotation.y = -0.15;
  lie(add(lens, ring(0.23, 0.045), brass, -0.08, 0.08, -0.1));
  lie(add(lens, new THREE.CircleGeometry(0.22, 24), paint('#bfe3f0', 0.03, 0.3, 0.45), -0.08, 0.08, -0.1));
  const grip = add(lens, tube(0.055, 0.065, 0.42, 12), paint('#6b3f1f', 0.4), 0.2, 0.08, 0.22);
  grip.rotation.set(Math.PI / 2, 0, -Math.PI / 4, 'ZXY');
  grip.rotation.set(0, Math.PI / 4, 0);
  grip.geometry.rotateX(Math.PI / 2);
  const cell = new THREE.Group();
  add(cell, tube(0.17, 0.17, 0.44, 20), paint('#2c8b45', 0.35, 0.3), 0, -0.08);
  add(cell, tube(0.172, 0.172, 0.2, 20), black, 0, 0.23);
  add(cell, tube(0.06, 0.06, 0.08, 12), steel, 0, 0.36);
  cell.rotation.z = Math.PI / 2 - 0.15;
  cell.position.y = 0.19;
  battery.add(cell);
  add(die, block(0.46, 0.46, 0.46, 0.08), paint('#f7f4ec', 0.3), 0, 0.23);
  const dot = (x: number, y: number, z: number) =>
    add(die, new THREE.SphereGeometry(0.045, 8, 6), black, x, y, z);
  for (const [x, z] of [
    [-1, -1],
    [0, 0],
    [1, 1],
  ] as const)
    dot(x * 0.12, 0.455, z * 0.12);
  dot(-0.1, 0.33, 0.228);
  dot(0.1, 0.13, 0.228);
  die.rotation.y = 0.45;

  const setting = [ground, mug, pens, pot, penShadow, ...under.map((u) => u.node)];
  const aim = new THREE.Vector3();
  const look = (x: number, y: number, z: number, distance: number) => {
    const high = THREE.MathUtils.degToRad(48);
    camera.position.set(x, y + Math.sin(high) * distance, z + Math.cos(high) * distance);
    camera.lookAt(aim.set(x, y, z));
    camera.updateMatrixWorld();
  };

  function target(width: number, height: number): THREE.WebGLRenderTarget {
    const made = keep(new THREE.WebGLRenderTarget(width, height, { samples: 4 }));
    made.texture.colorSpace = THREE.SRGBColorSpace;
    made.texture.generateMipmaps = true;
    made.texture.minFilter = THREE.LinearMipmapLinearFilter;
    return made;
  }

  /** Mette in scena il momento di un pezzo. */
  function compose(piece: Piece): void {
    for (const node of setting) node.visible = true;
    things.forEach((node, i) => (node.visible = i === piece.thing));
    const height = Math.max(0.06, piece.coffee * (MUG.h - 0.1));
    coffee.scale.y = height;
    coffee.position.y = 0.05 + height / 2;
    crema.position.y = 0.052 + height;
    pot.visible = under[2]!.node.visible = piece.pot;
    const lit = piece.sun !== null;
    const a = piece.sun ?? 0;
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    penShadow.visible = lit;
    penShadow.rotation.y = -a;
    for (const { node, at } of under) {
      const reach = lit ? 0.14 : 0;
      node.position.set(at[0] + dx * reach, 0.006, at[2] + dz * reach);
    }
    // Il sole sta dalla parte opposta all'ombra; coperto, la luce viene da ogni parte.
    sun.position.set(lit ? -dx * 3 : 0, lit ? 2.6 : 4, lit ? -dz * 3 : 1);
    sun.intensity = lit ? 2.3 : 0.5;
    sky.intensity = lit ? 0.9 : 1.7;
    look(...FRAME);
  }

  /** Solo la cosa, senza tavolo: il disegnino dei foglietti. */
  function alone(thing: number): void {
    for (const node of setting) node.visible = false;
    things.forEach((node, i) => (node.visible = i === thing));
    sun.position.set(-1, 3, 2);
    sun.intensity = 2;
    sky.intensity = 1.4;
    look(AT.thing[0], 0.2, AT.thing[2], 2.25);
  }

  const clear = new THREE.Color();
  return {
    target,
    /** Dove cade un punto della scena nella foto, da -1 a 1. */
    where(part: 'mug' | 'pens'): THREE.Vector3 {
      look(...FRAME);
      const at = part === 'mug' ? new THREE.Vector3(AT.mug[0], 0.6, AT.mug[2]) : new THREE.Vector3(0, 0, -1);
      return at.project(camera);
    },
    /** Scatta tutto: le foto dei pezzi e i disegnini delle cose. Si chiama mentre il motore sta disegnando. */
    shoot(
      renderer: THREE.WebGLRenderer,
      photos: readonly { piece: Piece; into: THREE.WebGLRenderTarget }[],
      icons: readonly { thing: number; into: THREE.WebGLRenderTarget }[],
    ): void {
      const before = renderer.getRenderTarget();
      const auto = renderer.autoClear;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      for (const { piece, into } of photos) {
        compose(piece);
        renderer.setRenderTarget(into);
        renderer.render(scene, camera);
      }
      camera.aspect = 1;
      camera.updateProjectionMatrix();
      for (const { thing, into } of icons) {
        alone(thing);
        renderer.setRenderTarget(into);
        renderer.render(scene, camera);
      }
      camera.aspect = SHOT.w / SHOT.h;
      camera.updateProjectionMatrix();
      renderer.setRenderTarget(before);
      renderer.setClearColor(clear, alpha);
      renderer.autoClear = auto;
    },
  };
}
