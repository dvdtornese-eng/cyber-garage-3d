// Il quadro elettrico aperto, da vicino: metallo forato, prese con ghiera, cavi veri e spinotti.

import * as THREE from 'three';
import type { ShellContext } from '../shell/types';
import { BOARD, type Cable, type Point } from './logic';

const CABLE = 0.012;
const PLUG_Z = 0.075;
const BOW = 0.13;
const ORANGE = 0xf57c00;
const LIME = 0xb6ff3a;

function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) draw(c, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const badge = (sign: string, back: string, ink: string) =>
  canvasTexture(64, (c) => {
    c.fillStyle = back;
    c.beginPath();
    c.arc(32, 32, 29, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#14110d';
    c.stroke();
    c.fillStyle = ink;
    c.font = '700 40px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(sign, 32, 35);
  });

const label = (text: string) =>
  canvasTexture(64, (c) => {
    c.fillStyle = '#fff6e2';
    c.beginPath();
    c.arc(32, 32, 27, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#14110d';
    c.font = '700 36px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 32, 35);
  });

/** Di quanto il quadro sta sotto il centro dell'inquadratura, in metri. */
const RAISE = 0.07;

export function createBoardScene(
  context: Pick<ShellContext, 'environment' | 'quality'>,
  sockets: readonly Point[],
  cables: readonly Cable[],
  plugCount: number,
) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14110e);
  scene.environment = context.environment('workshop');
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 20);

  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T): T => (owned.push(item), item);
  const standard = (color: number, roughness: number, metalness: number) =>
    keep(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const mesh = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: readonly [number, number, number],
    parent: THREE.Object3D = scene,
  ) => {
    const node = new THREE.Mesh(keep(geometry), material);
    node.position.set(...at);
    node.castShadow = node.receiveShadow = true;
    parent.add(node);
    return node;
  };

  // Fondo forato.
  const holes = keep(
    canvasTexture(128, (c, size) => {
      c.fillStyle = '#a6a89f';
      c.fillRect(0, 0, size, size);
      c.fillStyle = '#5b5d57';
      for (const x of [32, 96])
        for (const y of [32, 96]) {
          c.beginPath();
          c.arc(x, y, 11, 0, Math.PI * 2);
          c.fill();
        }
    }),
  );
  holes.wrapS = holes.wrapT = THREE.RepeatWrapping;
  holes.repeat.set(13, 8);
  const back = keep(new THREE.MeshStandardMaterial({ map: holes, roughness: 0.5, metalness: 0.55 }));
  const width = BOARD.width + 0.16;
  const height = BOARD.height + 0.16;
  mesh(new THREE.BoxGeometry(width, height, 0.04), back, [0, 0, -0.02]);
  // Cassetta e sportello socchiuso.
  const paint = standard(0x77796f, 0.45, 0.5);
  for (const y of [-1, 1])
    mesh(new THREE.BoxGeometry(width + 0.1, 0.05, 0.13), paint, [0, (y * (height + 0.05)) / 2, 0.02]);
  for (const x of [-1, 1])
    mesh(new THREE.BoxGeometry(0.05, height, 0.13), paint, [(x * (width + 0.05)) / 2, 0, 0.02]);
  const door = new THREE.Group();
  door.position.set(-(width + 0.1) / 2, 0, 0.09);
  door.rotation.y = -2.15;
  mesh(new THREE.BoxGeometry(width * 0.7, height + 0.1, 0.025), paint, [width * 0.35, 0, 0], door);
  mesh(new THREE.BoxGeometry(0.02, 0.14, 0.03), standard(0x222018, 0.4, 0.4), [width * 0.64, 0, -0.03], door);
  scene.add(door);
  const screw = standard(0xd8d5cb, 0.3, 0.9);
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 20), screw, [
        x * (width / 2 - 0.035),
        y * (height / 2 - 0.035),
        0.006,
      ]).rotation.x = Math.PI / 2;

  // Il muro di mattoni di Elettronica, con una mensola e una matassa: il quadro sta in una stanza vera.
  const bricks = keep(
    canvasTexture(256, (c, size) => {
      // Mattoni del laboratorio: spenti, ognuno con la sua grana.
      c.fillStyle = '#8b8078';
      c.fillRect(0, 0, size, size);
      for (let row = 0; row < 8; row++)
        for (let col = -1; col < 4; col++) {
          const shade = (((row * 7 + col * 13) % 5) + 5) % 5;
          c.fillStyle = ['#8a6455', '#937060', '#7d5a4c', '#9b7866', '#856052'][shade]!;
          c.fillRect(col * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
        }
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = i % 2 ? 'rgba(45,30,24,0.28)' : 'rgba(225,205,190,0.18)';
        c.fillRect((i * 97.13) % size, (i * 57.77 + i * i * 0.013) % size, 1.5, 1.5);
      }
    }),
  );
  bricks.wrapS = bricks.wrapT = THREE.RepeatWrapping;
  bricks.repeat.set(10, 7);
  const wall = keep(new THREE.MeshStandardMaterial({ map: bricks, color: 0xb9ada4, roughness: 0.92 }));
  mesh(new THREE.PlaneGeometry(6, 4), wall, [0, 0, -0.08]).castShadow = false;
  const plank = standard(0x8a5c38, 0.55, 0);
  mesh(new THREE.BoxGeometry(0.5, 0.035, 0.2), plank, [1.2, 0.12, 0.02]);
  // Due scatole di cartone, col nastro e l'etichetta.
  const carton = keep(
    new THREE.MeshStandardMaterial({
      map: keep(
        canvasTexture(128, (c, size) => {
          c.fillStyle = '#b28a5e';
          c.fillRect(0, 0, size, size);
          c.fillStyle = '#d9c7a0';
          c.fillRect(0, 0, size, 26);
          c.fillStyle = '#8d6b47';
          c.fillRect(0, 26, size, 2);
          c.fillStyle = '#efe8d8';
          c.fillRect(24, 56, 80, 44);
          c.fillStyle = '#3a2f24';
          for (const y of [66, 78, 90]) c.fillRect(32, y, y === 90 ? 36 : 64, 5);
        }),
      ),
      roughness: 0.9,
    }),
  );
  mesh(new THREE.BoxGeometry(0.17, 0.13, 0.15), carton, [1.07, 0.2, 0.02]);
  mesh(new THREE.BoxGeometry(0.13, 0.09, 0.14), carton, [1.27, 0.18, 0.02]).rotation.y = -0.12;
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 20), standard(0xcfc7b4, 0.35, 0.6), [1.4, 0.2, 0.03]);
  const coil = standard(0x24201c, 0.6, 0.2);
  for (const [dy, r] of [
    [0, 0.14],
    [-0.015, 0.125],
    [0.012, 0.112],
  ] as const)
    mesh(new THREE.TorusGeometry(r, 0.012, 8, 40), coil, [1.16, -0.25 + dy, -0.04]);
  mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.07, 12),
    standard(0xd8d5cb, 0.3, 0.9),
    [1.16, -0.11, -0.04],
  ).rotation.x = Math.PI / 2;

  // Prese con ghiera.
  const brass = standard(0xc9a05a, 0.32, 0.9);
  const dark = standard(0x17140f, 0.6, 0.2);
  const ring = keep(new THREE.TorusGeometry(0.038, 0.01, 14, 36));
  const well = keep(new THREE.CylinderGeometry(0.036, 0.04, 0.026, 30));
  for (const s of sockets) {
    mesh(ring, brass, [s.x, s.y, 0.016]);
    mesh(well, dark, [s.x, s.y, 0.006]).rotation.x = Math.PI / 2;
  }

  // Spinotti.
  const shell = standard(0x2a2621, 0.4, 0.15);
  const collar = standard(0xfa9f0b, 0.35, 0.25);
  const body = keep(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 30));
  const grip = keep(new THREE.TorusGeometry(0.033, 0.006, 10, 30));
  const disc = keep(new THREE.CircleGeometry(0.023, 24));
  const plugs = Array.from({ length: plugCount }, (_, i) => {
    const group = new THREE.Group();
    mesh(body, shell, [0, 0, 0], group).rotation.x = Math.PI / 2;
    mesh(grip, collar, [0, 0, 0.012], group);
    mesh(grip, collar, [0, 0, -0.012], group);
    const face = new THREE.Mesh(
      disc,
      keep(
        new THREE.MeshBasicMaterial({
          map: keep(label(String(i + 1))),
          transparent: true,
          toneMapped: false,
        }),
      ),
    );
    face.position.z = 0.066;
    mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.03, 24), shell, [0, 0, 0.05], group).rotation.x =
      Math.PI / 2;
    group.add(face);
    scene.add(group);
    return group;
  });

  // Cavi: guaina, filo di luce lime se libero, segno a metà.
  const sheathFree = standard(0x2f3a42, 0.75, 0);
  const sheathBad = keep(
    new THREE.MeshStandardMaterial({
      color: ORANGE,
      roughness: 0.7,
      emissive: 0x6a2c00,
      emissiveIntensity: 0.6,
    }),
  );
  const glow = keep(new THREE.MeshBasicMaterial({ color: LIME, toneMapped: false }));
  const signs = [keep(badge('✓', '#b6ff3a', '#14210a')), keep(badge('✕', '#ff9a2e', '#3a1600'))];
  const spriteMaterials = signs.map((map) =>
    keep(new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false })),
  );
  const wires = cables.map(() => {
    const sheath = new THREE.Mesh(new THREE.BufferGeometry(), sheathFree);
    sheath.castShadow = true;
    const light = new THREE.Mesh(new THREE.BufferGeometry(), glow);
    const sign = new THREE.Sprite(spriteMaterials[0]);
    sign.scale.setScalar(0.046);
    sign.renderOrder = 4;
    scene.add(sheath, light, sign);
    return { sheath, light, sign };
  });

  /** Con uno spinotto in mano, un anello su ogni presa libera. */
  const free = keep(new THREE.TorusGeometry(0.054, 0.007, 10, 36));
  const freePaint = keep(
    new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false, depthTest: false }),
  );
  const rings = sockets.map((s) => {
    const ring = new THREE.Mesh(free, freePaint);
    ring.position.set(s.x, s.y, 0.03);
    ring.renderOrder = 3;
    ring.visible = false;
    scene.add(ring);
    return ring;
  });
  /** Anello che dice dove si è, e anello dell'aiuto. */
  const cursor = mesh(
    new THREE.TorusGeometry(0.058, 0.006, 10, 44),
    keep(new THREE.MeshBasicMaterial({ color: LIME, toneMapped: false, depthTest: false })),
    [0, 0, 0.16],
  );
  cursor.renderOrder = 5;
  cursor.castShadow = false;
  const help = mesh(
    new THREE.TorusGeometry(0.07, 0.008, 10, 44),
    keep(new THREE.MeshBasicMaterial({ color: 0xffd83d, toneMapped: false, depthTest: false })),
    [0, 0, 0.17],
  );
  help.renderOrder = 5;
  help.castShadow = false;
  help.visible = false;

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2a241c, 0.8));
  const sun = new THREE.DirectionalLight(0xffdcae, 2.2);
  sun.position.set(0.7, 1.1, 1.4);
  sun.castShadow = context.quality.shadows;
  sun.shadow.mapSize.setScalar(context.quality.shadowMapSize);
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1, bottom: -1, near: 0.2, far: 4 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  // La lama di luce calda dentro il quadro.
  const strip = mesh(
    new THREE.BoxGeometry(BOARD.width * 0.7, 0.015, 0.02),
    keep(new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false })),
    [0, height / 2 - 0.01, 0.07],
  );
  strip.castShadow = false;
  const warm = new THREE.PointLight(0xffb45a, 0.16, 2);
  warm.position.set(0, height / 2 - 0.08, 0.34);
  scene.add(warm);

  const at = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  /** Il cavo segue i due spinotti; va ricostruito solo quando si spostano. */
  function wire(i: number, bad: boolean): void {
    const [a, b] = cables[i]!;
    const { sheath, light, sign } = wires[i]!;
    from.copy(plugs[a]!.position);
    to.copy(plugs[b]!.position);
    // Ogni cavo passa a una sua altezza: non si compenetrano.
    const lift = BOW + (i % 5) * 0.012;
    const points = [
      from.clone().setZ(from.z - 0.01),
      from
        .clone()
        .lerp(to, 0.08)
        .setZ(lift * 0.85),
      from.clone().lerp(to, 0.5).setZ(lift),
      from
        .clone()
        .lerp(to, 0.92)
        .setZ(lift * 0.85),
      to.clone().setZ(to.z - 0.01),
    ];
    const curve = new THREE.CatmullRomCurve3(points);
    sheath.geometry.dispose();
    sheath.geometry = new THREE.TubeGeometry(curve, 44, CABLE, 10);
    sheath.material = bad ? sheathBad : sheathFree;
    light.geometry.dispose();
    for (const p of points) p.z += CABLE;
    light.geometry = new THREE.TubeGeometry(curve, 44, 0.0028, 6);
    light.visible = !bad;
    curve.getPoint(0.5, at);
    sign.position.copy(at).setZ(at.z + 0.02);
    sign.material = spriteMaterials[bad ? 1 : 0]!;
  }

  return {
    scene,
    camera,
    cursor,
    help,
    /** Mette uno spinotto in un punto del quadro; `lifted` mentre è in mano. */
    place(plug: number, x: number, y: number, lifted = false): void {
      plugs[plug]!.position.set(x, y, PLUG_Z + (lifted ? 0.07 : 0));
    },
    wire,
    /** Accende l'anello di una presa libera. */
    open(socket: number, on: boolean): void {
      rings[socket]!.visible = on;
    },
    /** La grandezza degli anelli delle prese libere: pulsano. */
    pulse(size: number): void {
      for (const ring of rings) ring.scale.setScalar(size);
    },
    /** Inquadra tutto il quadro con le proporzioni dello schermo. `close`: col dito, senza margini per le scritte. */
    frame(close = false): void {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      if (close) {
        // Le prese devono restare larghe quanto un dito.
        const near = Math.max(
          (BOARD.height + 0.04) / 2 / half,
          (BOARD.width + 0.2) / 2 / (half * camera.aspect),
        );
        camera.position.set(0, -near * 0.08, near);
        camera.lookAt(0, 0, 0.05);
        return;
      }
      const distance = Math.max(
        (BOARD.height + 0.72) / 2 / half,
        (BOARD.width + 0.42) / 2 / (half * camera.aspect),
      );
      // Si guarda un po' sopra il quadro: così scende e gli spinotti in alto non finiscono sotto la barra.
      camera.position.set(0.05, RAISE - distance * 0.1, distance);
      camera.lookAt(0, RAISE, 0.05);
    },
    dispose(): void {
      for (const { sheath, light } of wires) {
        sheath.geometry.dispose();
        light.geometry.dispose();
      }
      for (const item of owned) item.dispose();
      sun.dispose();
    },
  };
}
