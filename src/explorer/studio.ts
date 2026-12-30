// L'ambiente attorno al soggetto: l'officina sfocata sullo sfondo, il banco con il tappetino, qualche
// attrezzo e la luce della lampada. Riflessi e curva dei toni sono quelli comuni del gioco.

import * as THREE from 'three';
import type { GameContext } from '../contracts';
import { surfaced, withSurfaces } from '../rendering/surfaces';
import { contactShadow, createKit, type Detail } from './kit';
import { grain, grayTexture } from './textures';

export interface Studio {
  /** Da chiamare quando il soggetto cambia misura: banco e luci seguono. */
  fit(center: THREE.Vector3, radius: number): void;
  dispose(): void;
}

export interface StudioOptions {
  /** `game.environment`; senza (nelle prove) restano solo le luci. */
  environment?: GameContext['environment'] | undefined;
  detail: Detail;
  shadowMapSize: number;
}

/** Il tappetino ha la quadrettatura stampata. */
function matTexture(): THREE.DataTexture {
  const texture = grayTexture(256, (u, v) => {
    const line = (value: number, count: number, width: number) => {
      const at = (value * count) % 1;
      return at < width || at > 1 - width;
    };
    if (line(u, 4, 0.012) || line(v, 4, 0.012)) return 1;
    if (line(u, 20, 0.02) || line(v, 20, 0.02)) return 0.88;
    return 0.74;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Sfuma ai bordi: il piano del tavolo sparisce nello sfondo senza un taglio netto. */
function fade(): THREE.DataTexture {
  return grayTexture(64, (u, v) => (1 - Math.hypot(u - 0.5, v - 0.5) * 2) * 2.2);
}

/** Attrezzi appoggiati ai lati, fuori dall'area di lavoro. Misure in "raggi del soggetto". */
function createProps(detail: Detail): THREE.Group {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // Cacciavite.
  const screwdriver = createKit(1, detail);
  screwdriver.lathe(
    [
      [0, 0],
      [0.075, 0.02],
      [0.09, 0.1],
      [0.08, 0.5],
      [0.05, 0.56],
      [0, 0.56],
    ],
    0xd2603a,
    [0, 0, 0],
    'gloss',
  );
  screwdriver.cylinder(0.025, 0.6, 0xd5dbe2, [0, 0.86, 0], 'metal', 12);
  screwdriver.box([0.05, 0.08, 0.014], 0x9aa3ad, [0, 1.19, 0], 'metal');
  const tool = screwdriver.build('cacciavite');
  tool.rotation.set(Math.PI / 2, 0, 0.35);
  tool.position.set(1.78, 0.095, -0.55);
  group.add(tool);
  // Pinzette.
  for (const side of [-1, 1]) {
    kit.tube(
      [
        [-1.8, 0.03, 0.75],
        [-1.8 + side * 0.09, 0.05, 0.25],
        [-1.8 + side * 0.012, 0.02, -0.3],
      ],
      0.018,
      0xc3cad2,
      'brushed',
    );
  }
  // Rocchetto di stagno con il capo srotolato.
  const spool: [number, number, number] = [-1.55, 0.17, -1.05];
  kit.cylinder(0.25, 0.04, 0x26231e, [spool[0], 0.02, spool[2]], 'gloss');
  kit.cylinder(0.25, 0.04, 0x26231e, [spool[0], 0.3, spool[2]], 'gloss');
  kit.cylinder(0.19, 0.24, 0xbfc6cf, [spool[0], 0.16, spool[2]], 'solder');
  kit.cylinder(0.06, 0.05, 0x11151d, [spool[0], 0.33, spool[2]]);
  kit.tube(
    [
      [-1.36, 0.14, -1.05],
      [-1.16, 0.012, -0.9],
      [-1.22, 0.012, -0.62],
    ],
    0.011,
    0xd7dde4,
    'solder',
  );
  // Vaschetta con le viti.
  kit.box([0.7, 0.03, 0.46], 0xe08a14, [1.45, 0.015, -1.25], 'gloss');
  for (const x of [1.11, 1.79]) kit.box([0.03, 0.12, 0.46], 0xe08a14, [x, 0.06, -1.25], 'gloss');
  for (const z of [-1.47, -1.03]) kit.box([0.68, 0.12, 0.03], 0xe08a14, [1.45, 0.06, z], 'gloss');
  for (let i = 0; i < 14; i++) {
    const x = 1.2 + ((i * 7) % 11) * 0.046;
    const z = -1.4 + ((i * 5) % 9) * 0.037;
    kit.cylinder(0.026, 0.022, 0xcfd5dc, [x, 0.042, z], 'metal', 10);
    kit.cylinder(0.011, 0.06, 0xaab2bc, [x + 0.02, 0.04, z + 0.015], 'metal', 8);
  }
  group.add(kit.build('attrezzi'));
  group.add(shadowAt(0.8, 0.8, -1.55, -1.05), shadowAt(0.95, 0.7, 1.45, -1.25));
  return group;
}

function shadowAt(width: number, depth: number, x: number, z: number): THREE.Mesh {
  const mesh = contactShadow(width, depth, 0.003, 0.5);
  mesh.position.x = x;
  mesh.position.z = z;
  return mesh;
}

/** Il banco da lavoro, in "raggi del soggetto": il piano del tappetino è a y = 0. */
function createBenchTop(detail: Detail): THREE.Group {
  const group = new THREE.Group();
  group.name = 'banco-da-lavoro';
  const top = new THREE.CircleGeometry(7, 48).toNonIndexed();
  // La dissolvenza al bordo usa le coordinate del cerchio; le venature quelle delle superfici comuni.
  top.setAttribute('uv1', top.getAttribute('uv').clone());
  const edge = fade();
  edge.channel = 1;
  surfaced(top, 'wood').rotateX(-Math.PI / 2);
  const tint = new THREE.Color(0xa87448);
  const count = top.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
  top.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const wood = new THREE.Mesh(
    top,
    withSurfaces(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.6,
        transparent: true,
        depthWrite: false,
        alphaMap: edge,
      }),
    ),
  );
  wood.position.y = -0.06;
  wood.renderOrder = -2;
  wood.receiveShadow = true;

  const shape = new THREE.Shape();
  const [w, d, r] = [1.62, 1.28, 0.14];
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  const slab = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.01,
    bevelSegments: 2,
  }).rotateX(-Math.PI / 2);
  slab.translate(0, -0.052, 0);
  const squares = matTexture();
  squares.wrapS = squares.wrapT = THREE.RepeatWrapping;
  squares.repeat.set(0.62, 0.62);
  const rubber = detail === 'high' ? grain(9) : null;
  rubber?.repeat.set(5, 5);
  const mat = new THREE.Mesh(
    slab,
    new THREE.MeshStandardMaterial({
      color: 0x55524a,
      map: squares,
      roughness: 0.82,
      ...(rubber ? { bumpMap: rubber, bumpScale: 0.004, roughnessMap: rubber } : {}),
    }),
  );
  mat.receiveShadow = true;
  group.add(wood, mat, createProps(detail));
  // Il mouse non tocca il banco.
  group.traverse((node) => (node.raycast = () => {}));
  return group;
}

export function createStudio(scene: THREE.Scene, options: StudioOptions): Studio {
  const { environment, detail, shadowMapSize } = options;

  const key = new THREE.DirectionalLight(0xffdcae, 1.6);
  key.castShadow = shadowMapSize > 0;
  key.shadow.mapSize.setScalar(shadowMapSize || 1);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight(0xffb45e, 0.7);
  // Con i riflessi la luce diffusa arriva già da loro.
  const fill = new THREE.HemisphereLight(0xfff1dd, 0x40302a, environment ? 0.15 : 2);
  scene.add(key, key.target, rim, rim.target, fill);

  const bench = createBenchTop(detail);
  scene.add(bench);

  if (environment) {
    scene.environment = environment('studio');
    // Più forte di così le plastiche chiare superano il bianco e fanno alone.
    scene.environmentIntensity = 0.62;
    scene.background = environment('workshop');
    scene.backgroundBlurriness = 0.2;
    scene.backgroundIntensity = 0.55;
  }

  let size = 0;
  return {
    fit(center, radius) {
      // Il banco cambia misura solo quando cambia il soggetto, non quando si apre in vista esplosa.
      if (size === 0 || radius / size > 1.7 || radius / size < 0.6) {
        size = radius;
        bench.scale.setScalar(size);
        bench.position.set(center.x, -0.002 * size, center.z);
      }
      key.position.set(center.x - radius * 2, radius * 3.6, center.z + radius * 1.4);
      key.target.position.set(center.x, 0, center.z);
      rim.position.set(center.x + radius * 2.5, radius * 2, center.z - radius * 2.5);
      rim.target.position.set(center.x, 0, center.z);
      const reach = radius * 1.7;
      Object.assign(key.shadow.camera, {
        left: -reach,
        right: reach,
        top: reach,
        bottom: -reach,
        near: radius * 0.5,
        far: radius * 9,
      });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.normalBias = radius * 0.006;
    },
    dispose() {
      // Gli ambienti appartengono al gioco: si staccano e basta.
      scene.environment = null;
      scene.background = null;
    },
  };
}
