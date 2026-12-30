// L'ambiente attorno al soggetto: una stanza-officina per i riflessi e lo sfondo sfocato, il banco con
// il tappetino, qualche attrezzo e la luce della lampada. Tutto generato in codice.
// Riflessi e curva dei toni stanno solo qui, così si sostituiscono con quelli comuni del gioco.
// Le "finestre di luce" per i riflessi seguono lo schema dello studio di elvarofficial/teardown (MIT).

import * as THREE from 'three';
import { contactShadow, createKit, type Detail } from './kit';
import { grain, grayTexture } from './textures';

export interface Studio {
  /** Da chiamare quando il soggetto cambia misura: banco e luci seguono. */
  fit(center: THREE.Vector3, radius: number): void;
  dispose(): void;
}

export interface StudioOptions {
  renderer: THREE.WebGLRenderer | undefined;
  detail: Detail;
  shadowMapSize: number;
}

/** Stanza fatta di pannelli luminosi e mobili: non si vede mai direttamente, solo riflessa e sfocata. */
function createRoom(): THREE.Scene {
  const room = new THREE.Scene();
  const panel = (w: number, h: number, at: THREE.Vector3Tuple, color: number, power = 1) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(power),
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.set(...at);
    mesh.lookAt(0, at[1] * 0.4, 0);
    room.add(mesh);
  };
  room.background = new THREE.Color(0x2b2622);
  // Soffitto, pavimento e pareti.
  panel(30, 30, [0, 11, 0], 0x4a4540);
  panel(30, 30, [0, -6, 0], 0x241c16);
  // La lampada calda a sinistra, la finestra fredda a destra, un taglio di luce in alto.
  panel(5, 5, [-6, 7, 3], 0xffd9a8, 7);
  panel(3, 9, [9, 3, -2], 0xbfd8ff, 2.6);
  panel(14, 1.2, [0, 8, -8], 0xfff4e6, 3);
  panel(4, 3, [3, 6, 8], 0xffffff, 1.4);
  // Parete di fondo: scaffali, scatole e la rastrelliera degli attrezzi, riconoscibili solo come macchie.
  panel(30, 14, [0, 1, -12], 0x3a332e);
  for (const [x, y, w, h, color] of [
    [-6, 3.4, 8, 0.35, 0x8a6a48],
    [-6, 0.9, 8, 0.35, 0x8a6a48],
    [6.5, 2.6, 7, 3.6, 0x6d5138],
  ] as const) {
    panel(w, h, [x, y, -11.8], color);
  }
  const boxes = [0xd2603a, 0x2f7f8f, 0xc9a24a, 0x5d6b7a, 0x88a35a, 0xb9b4ab];
  for (let i = 0; i < 14; i++) {
    const shelf = i % 2 ? 4.2 : 1.7;
    panel(
      0.6 + (i % 3) * 0.35,
      1 + (i % 4) * 0.2,
      [-9.4 + (i >> 1) * 1.15, shelf, -11.6],
      boxes[i % 6]!,
      0.9,
    );
  }
  for (let i = 0; i < 9; i++) {
    panel(0.22, 1.2 + (i % 3) * 0.5, [3.8 + i * 0.65, 2.7, -11.6], i % 3 ? 0xc8ced6 : 0xd2603a, 1.1);
  }
  panel(1.6, 1.1, [1.2, 2.2, -11.5], 0x7fe0ff, 1.6);
  return room;
}

/** Legno del piano: venature lunghe. */
function woodTexture(): THREE.DataTexture {
  const texture = grayTexture(256, (u, v) => {
    const wave = Math.sin((v * 22 + Math.sin(u * Math.PI * 2) * 0.6) * Math.PI);
    const fibre = Math.sin((v * 140 + Math.sin(u * Math.PI * 4) * 2) * Math.PI);
    return 0.82 + wave * 0.11 + fibre * 0.05;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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
  kit.cylinder(0.25, 0.04, 0x2b3242, [spool[0], 0.02, spool[2]], 'gloss');
  kit.cylinder(0.25, 0.04, 0x2b3242, [spool[0], 0.3, spool[2]], 'gloss');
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
  kit.box([0.7, 0.03, 0.46], 0x2f5f6f, [1.45, 0.015, -1.25], 'gloss');
  for (const x of [1.11, 1.79]) kit.box([0.03, 0.12, 0.46], 0x2f5f6f, [x, 0.06, -1.25], 'gloss');
  for (const z of [-1.47, -1.03]) kit.box([0.68, 0.12, 0.03], 0x2f5f6f, [1.45, 0.06, z], 'gloss');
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
  const woodGrain = woodTexture();
  woodGrain.repeat.set(3, 3);
  const wood = new THREE.Mesh(
    new THREE.CircleGeometry(7, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x9a6b45,
      map: woodGrain,
      roughness: 0.55,
      transparent: true,
      alphaMap: fade(),
    }),
  );
  wood.position.y = -0.06;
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
      color: 0x3f6f78,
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
  const { renderer, detail, shadowMapSize } = options;
  const high = detail === 'high';

  const key = new THREE.DirectionalLight(0xffe3bd, 2.4);
  key.castShadow = shadowMapSize > 0;
  key.shadow.mapSize.setScalar(shadowMapSize || 1);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight(0x9cc4ff, 0.9);
  const fill = new THREE.HemisphereLight(0xdfeaff, 0x40302a, renderer ? 0.5 : 2);
  scene.add(key, key.target, rim, rim.target, fill);

  const bench = createBenchTop(detail);
  scene.add(bench);

  // Riflessi, sfondo e curva dei toni: valgono finché l'esperienza è aperta.
  let target: THREE.WebGLRenderTarget | null = null;
  const before = renderer && { mapping: renderer.toneMapping, exposure: renderer.toneMappingExposure };
  if (renderer) {
    const room = createRoom();
    const generator = new THREE.PMREMGenerator(renderer);
    target = generator.fromScene(room, high ? 0.015 : 0.03, 0.1, 40, { size: high ? 256 : 128 });
    generator.dispose();
    room.traverse((node) => {
      const mesh = node as Partial<THREE.Mesh>;
      mesh.geometry?.dispose();
      for (const material of [mesh.material ?? []].flat()) material.dispose();
    });
    scene.environment = target.texture;
    scene.background = target.texture;
    scene.backgroundBlurriness = 0.22;
    scene.backgroundIntensity = 0.75;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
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
      scene.environment = null;
      scene.background = null;
      target?.dispose();
      if (renderer && before) {
        renderer.toneMapping = before.mapping;
        renderer.toneMappingExposure = before.exposure;
      }
    },
  };
}
