import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ phone: false }));
vi.mock('../../src/rendering/device', () => ({ isPhone: () => device.phone }));

const triangles = (geometry: THREE.BufferGeometry) =>
  (geometry.index ?? geometry.getAttribute('position')).count / 3;

/** Carica i moduli da capo: i disegni del terreno restano in memoria dalla prima volta. */
async function load(phone: boolean) {
  device.phone = phone;
  vi.resetModules();
  const [kit, furniture, ground, fountain, slim] = await Promise.all([
    import('../../src/world/campus/kit'),
    import('../../src/world/campus/furniture-kit'),
    import('../../src/world/campus/ground'),
    import('../../src/world/campus/features-fountain'),
    import('../../src/world/campus/phone'),
  ]);
  return { ...kit, ...furniture, ...ground, ...fountain, ...slim };
}

/** Terreno e fontana: triangoli e byte dei disegni del terreno. */
async function square(phone: boolean) {
  const { Batch, buildGround, buildFountain } = await load(phone);
  const world = new THREE.Group();
  const solid = new Batch();
  const glow = new Batch();
  buildGround(world, solid);
  buildFountain(world, solid, solid, glow);
  const material = new THREE.MeshBasicMaterial();
  world.add(solid.mesh(material), glow.mesh(material));
  let count = 0;
  const pictures = new Set<THREE.DataTexture>();
  world.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const copies = node instanceof THREE.InstancedMesh ? node.count : 1;
    count += triangles(node.geometry as THREE.BufferGeometry) * copies;
    for (const value of Object.values(node.material as object))
      if (value instanceof THREE.DataTexture) pictures.add(value);
  });
  const bytes = [...pictures].reduce((sum, { image }) => sum + image.data!.byteLength, 0);
  return { count, bytes };
}

describe('la piazza sul telefono', () => {
  it('al computer le forme restano quelle di sempre', async () => {
    const { rbox, soft, cyl } = await load(false);
    expect(triangles(rbox(1, 1, 1, 0.012))).toBe(44);
    expect(triangles(soft(1, 1, 1, 0.1))).toBeGreaterThan(44);
    expect(cyl(1, 1, 1).getAttribute('position').count).toBeGreaterThan(40);
  });

  it('sul telefono gli smussi piccoli spariscono e gli imbottiti pesano meno', async () => {
    const { rbox, soft } = await load(true);
    expect(triangles(rbox(1, 1, 1, 0.012))).toBe(12);
    expect(triangles(soft(1, 1, 1, 0.1))).toBe(44);
  });

  it.each([
    [false, 2],
    [true, 1],
  ])('la minuteria si salta solo sul telefono (telefono: %s)', async (phone, pieces) => {
    const { Parts, bolt, rbox } = await load(phone);
    const parts = new Parts();
    parts.add(bolt(0.012), '#ffffff');
    parts.add(rbox(1, 1, 1, 0), '#ffffff');
    const mesh = parts.mesh(new THREE.MeshBasicMaterial(), false);
    const both = (8 + 12) * 3;
    expect(mesh.geometry.getAttribute('position').count).toBe(pieces === 2 ? both : 12 * 3);
  });

  it('terreno e fontana hanno molti meno triangoli e disegni quattro volte più piccoli', async () => {
    const desktop = await square(false);
    const phone = await square(true);
    expect(phone.count).toBeLessThan(desktop.count * 0.75);
    expect(phone.bytes).toBe(desktop.bytes / 4);
  }, 60_000);
});

describe('i disegni su tela sul telefono', () => {
  class Canvas {
    constructor(
      public width = 0,
      public height = 0,
    ) {}
    getContext() {
      return { drawImage: () => {}, setTransform: () => {} };
    }
  }
  class Offscreen extends Canvas {}

  beforeEach(() => {
    vi.stubGlobal('HTMLCanvasElement', Canvas);
    vi.stubGlobal('OffscreenCanvas', Offscreen);
  });
  afterEach(() => vi.unstubAllGlobals());

  const sizes = async (phone: boolean) => {
    const { slimTextures } = await load(phone);
    const scene = new THREE.Scene();
    const textures = [
      [2048, 1536, 1024],
      [1024, 256, undefined],
      [64, 64, undefined],
    ].map(([width, height, side]) => {
      const texture = new THREE.CanvasTexture(new Canvas(width, height) as unknown as HTMLCanvasElement);
      if (side) texture.userData.phoneSide = side;
      scene.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture })));
      return texture;
    });
    slimTextures(scene);
    return textures.map((texture) => {
      const image = texture.image as unknown as Canvas;
      return [image.width, image.height, image instanceof Offscreen];
    });
  };

  it('vanno in memoria già piccoli, su una tela che nessuno restringe dopo', async () => {
    expect(await sizes(true)).toEqual([
      [1024, 768, true],
      [512, 128, true],
      [64, 64, false],
    ]);
  });

  it('al computer non si toccano', async () => {
    expect(await sizes(false)).toEqual([
      [2048, 1536, false],
      [1024, 256, false],
      [64, 64, false],
    ]);
  });
});
