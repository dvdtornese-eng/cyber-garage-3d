// La fontana vera, di sera e dal basso: la stessa pietra e la stessa acqua della piazza, con i getti che
// salgono uno alla volta verso un anello di luce.

import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  QuadraticBezierCurve3,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { layout } from '../../content/areas/campus';
import { withSurfaces } from '../../rendering/surfaces';
import { buildFountain, jetGeometry, nozzleAt, waterMaterial } from '../../world/campus/features-fountain';
import { plazaFloor } from '../../world/campus/ground';
import { Batch, C, canvasTexture, random } from '../../world/campus/kit';
import { NOZZLES, type Chart, type JetsState } from './logic';

/** Da che parte stanno gli ugelli del gioco, in radianti dal lato di chi guarda: sinistra e destra, a coppie. */
const ANGLES = [-0.95, 0.95, -1.75, 1.75];
const LOW = 1.85;
const HIGH = 2.6;
/** Quanto sta lontano chi guarda, dal centro della vasca. */
const AWAY = 9.5;
const SEGMENTS = 24;
/** Indici di un tratto del tubo (5 facce). */
const PER_SEGMENT = 5 * 6;
const DROPS = 40;

const CYAN = '#6fe0ff';
const LIME = '#a8f030';
const ORANGE = '#ff9a2e';

/** Cielo della sera con le sagome dei palazzi, le finestre accese e le chiome. */
function eveningTexture(): CanvasTexture {
  return canvasTexture(1024, 576, (paint) => {
    const rand = random(41);
    const sky = paint.createLinearGradient(0, 0, 0, 430);
    sky.addColorStop(0, '#111938');
    sky.addColorStop(0.6, '#43406a');
    sky.addColorStop(0.85, '#b9706a');
    sky.addColorStop(1, '#e8a86c');
    paint.fillStyle = sky;
    paint.fillRect(0, 0, 1024, 576);
    // Due file di palazzi: dietro più chiari, davanti più scuri.
    for (const [base, color, lit] of [
      [330, '#2b2b48', 0.25],
      [375, '#191c2e', 0.4],
    ] as const)
      for (let x = -20; x < 1044;) {
        const width = 60 + rand() * 90;
        const top = base - 40 - rand() * 90;
        paint.fillStyle = color;
        paint.fillRect(x, top, width - 4, 576 - top);
        for (let wy = top + 12; wy < 420; wy += 18)
          for (let wx = x + 8; wx < x + width - 16; wx += 15) {
            if (rand() > lit) continue;
            paint.fillStyle = rand() < 0.75 ? '#ffc97a' : '#7fd8ff';
            paint.globalAlpha = 0.55;
            paint.fillRect(wx, wy, 6, 8);
            paint.globalAlpha = 1;
          }
        x += width;
      }
    // Chiome scure a mucchi.
    paint.fillStyle = '#0f1a1c';
    for (let i = 0; i < 260; i++) {
      const x = rand() * 1024;
      paint.beginPath();
      paint.arc(x, 420 + rand() * 40 - Math.abs(Math.sin(x / 90)) * 34, 10 + rand() * 22, 0, Math.PI * 2);
      paint.fill();
    }
    paint.fillStyle = '#121a1e';
    paint.fillRect(0, 440, 1024, 136);
    // Fuori fuoco, come visto da qui: si rimpicciolisce e si ringrandisce (ctx.filter costa troppo).
    const small = document.createElement('canvas');
    small.width = 256;
    small.height = 144;
    small.getContext('2d')!.drawImage(paint.canvas, 0, 0, 256, 144);
    paint.imageSmoothingQuality = 'high';
    paint.drawImage(small, 0, 0, 1024, 576);
    // E qualche luce vicina alla strada, sfocata anche lei.
    for (let i = 0; i < 26; i++) {
      const [x, y, r] = [rand() * 1024, 330 + rand() * 90, 5 + rand() * 13];
      const glow = paint.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, rand() < 0.8 ? 'rgba(255,196,120,0.75)' : 'rgba(120,220,255,0.7)');
      glow.addColorStop(1, 'rgba(255,196,120,0)');
      paint.fillStyle = glow;
      paint.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}

function haloTexture(): CanvasTexture {
  return canvasTexture(128, 128, (paint) => {
    const light = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, 'rgba(255,255,255,0.9)');
    light.addColorStop(0.35, 'rgba(255,255,255,0.28)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = light;
    paint.fillRect(0, 0, 128, 128);
  });
}

interface Flight {
  readonly water: Mesh<BufferGeometry>;
  readonly curve: QuadraticBezierCurve3;
}

export interface JetsView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  draw(state: JetsState): void;
  dispose(): void;
}

export function createJetsView(chart: Chart, reflections: Texture, reducedMotion: boolean): JetsView {
  const scene = new Scene();
  scene.environment = reflections;
  scene.environmentIntensity = 0.3;

  const textures: Texture[] = [];
  const materials: Material[] = [];
  const keep = <T extends Texture>(texture: T): T => (textures.push(texture), texture);
  const surface = <T extends Material>(material: T): T => (materials.push(material), material);

  scene.background = keep(eveningTexture());
  const tall = chart.jets.some((jet) => jet.high);
  const camera = new PerspectiveCamera(36, 16 / 9, 0.1, 40);
  const [fx, fz] = layout.fountain;
  camera.position.set(fx, 1.75, fz + AWAY);
  camera.lookAt(fx, tall ? 1.6 : 1.15, fz);
  const halfHeight = tall ? 2.75 : 2.15;

  const sun = new DirectionalLight('#ffc08a', 2);
  sun.position.set(fx - 3.5, 4, fz + 3);
  sun.target.position.set(fx, 0, fz);
  scene.add(sun, sun.target, new HemisphereLight('#8da6ff', '#4a3a30', 0.9));

  // La fontana della piazza, al suo posto, sulle sue lastre.
  const solid = new Batch();
  const glass = new Batch();
  const glow = new Batch();
  scene.add(plazaFloor(36, fx, fz - 10, '#a3928c'));
  const water = buildFountain(scene, solid, glass, glow, false);
  // Due lampioni dietro la vasca: danno profondità alla sera.
  for (const side of [-1, 1]) {
    const [x, z] = [fx + side * 4.6, fz - 5];
    solid.cylinder(0.05, 0.08, 3, C.dark, x, 1.5, z, 8);
    glow.cylinder(0.16, 0.12, 0.2, '#ffd39a', x, 3.1, z, 10);
  }
  scene.add(
    solid.mesh(withSurfaces(new MeshStandardMaterial({ vertexColors: true })), 'receive'),
    glass.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.15 }), 'none'),
    glow.mesh(new MeshBasicMaterial({ vertexColors: true }), 'none'),
  );

  const halo = keep(haloTexture());
  const light = (color: string, size: number) => {
    const sprite = new Sprite(
      surface(
        new SpriteMaterial({
          map: halo,
          color,
          blending: AdditiveBlending,
          depthWrite: false,
          transparent: true,
          fog: false,
        }),
      ),
    );
    sprite.scale.setScalar(size);
    stage.add(sprite);
    return sprite;
  };
  // Tutto ciò che è del gioco sta attorno al centro della vasca.
  const stage = new Group();
  stage.position.set(fx, 0, fz);
  scene.add(stage);
  for (const side of [-1, 1]) {
    const lamp = light('#ffb45a', 1.6);
    lamp.position.set(side * 4.6, 3.1, -5);
    lamp.material.opacity = 0.7;
  }

  // Anelli di luce sospesi.
  const ringShape = new TorusGeometry(0.3, 0.025, 10, 48);
  const rings = (tall ? [LOW, HIGH] : [LOW]).map((height) => {
    const material = surface(new MeshBasicMaterial({ color: CYAN, toneMapped: false }));
    const mesh = new Mesh(ringShape, material);
    mesh.position.set(0, height, 0);
    stage.add(mesh);
    const aura = light(CYAN, 0.9);
    aura.position.set(0, height, -0.05);
    aura.material.opacity = 0.5;
    return { mesh, material, aura, flashed: -1, good: false };
  });

  // Le luci alla base dei quattro ugelli.
  const lampShape = new CircleGeometry(0.07, 20).rotateX(-Math.PI / 2);
  const lamps = ANGLES.slice(0, NOZZLES).map((angle) => {
    const material = surface(new MeshBasicMaterial({ color: '#1c3a46', toneMapped: false }));
    const mesh = new Mesh(lampShape, material);
    mesh.position.copy(nozzleAt(angle, 2.62, 0.6));
    stage.add(mesh);
    const aura = light(CYAN, 0.7);
    aura.position.copy(mesh.position);
    return { material, aura };
  });

  // Un tubo d'acqua per ogni getto della partita, e una goccia in testa.
  const stream = waterMaterial();
  materials.push(stream);
  const flights: Flight[] = chart.jets.map((jet) => {
    const angle = ANGLES[jet.nozzle]!;
    const height = jet.high ? HIGH : LOW;
    const curve = new QuadraticBezierCurve3(
      nozzleAt(angle),
      nozzleAt(angle, 1.35, height + 0.75),
      new Vector3(0, height, 0),
    );
    const mesh = new Mesh(jetGeometry(curve, SEGMENTS), stream);
    mesh.visible = false;
    mesh.frustumCulled = false;
    stage.add(mesh);
    return { water: mesh, curve };
  });

  const dropShape = new SphereGeometry(1, 10, 8);
  const bright = surface(new MeshBasicMaterial({ color: '#e8fbff', toneMapped: false }));
  const dim = surface(new MeshBasicMaterial({ color: '#3f7f98', toneMapped: false }));
  // Mai più di quattro getti in volo insieme: sei teste bastano.
  const heads = Array.from({ length: 6 }, () => {
    const mesh = new Mesh(dropShape, bright);
    mesh.visible = false;
    stage.add(mesh);
    const aura = light(CYAN, 0.55);
    aura.visible = false;
    return { mesh, aura };
  });

  // La corona di gocce quando il getto è preso: due, per i getti ravvicinati.
  const crowns = Array.from({ length: 2 }, () => {
    const mesh = new InstancedMesh(dropShape, bright, DROPS);
    mesh.visible = false;
    mesh.frustumCulled = false;
    stage.add(mesh);
    return { mesh, jet: -1 };
  });
  const speed = (() => {
    const rand = random(5);
    return Array.from({ length: DROPS }, () => [0.75 + rand() * 0.5, rand() - 0.5, 0.035 + rand() * 0.03]);
  })();
  const dummy = new Object3D();
  let nextCrown = 0;
  const seen = chart.jets.map(() => false);
  const point = new Vector3();

  function burst(crown: (typeof crowns)[number], age: number, height: number): void {
    for (let i = 0; i < DROPS; i++) {
      const angle = (i / DROPS) * Math.PI * 2;
      const [push, depth, size] = speed[i]! as [number, number, number];
      // Col movimento ridotto la corona compare ferma.
      const t = reducedMotion ? 0.28 : age;
      const reach = 0.24 + t * push * 1.15;
      dummy.position.set(
        Math.cos(angle) * reach,
        height + Math.sin(angle) * reach * 0.8 - t * t * 1.9,
        depth * t * 1.4,
      );
      dummy.scale.setScalar(size * Math.max(0.15, 1 - age));
      dummy.updateMatrix();
      crown.mesh.setMatrixAt(i, dummy.matrix);
    }
    crown.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Con un riquadro stretto si allarga il campo: anelli e ugelli ci stanno tutti. */
  function frame(): void {
    const distance = camera.position.z;
    const half = Math.max(halfHeight / distance, 3.3 / (distance - 2.85) / camera.aspect);
    const fov = (2 * Math.atan(half) * 180) / Math.PI;
    if (Math.abs(fov - camera.fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  return {
    scene,
    camera,
    contact: 0.5,
    draw(state) {
      frame();
      const now = state.elapsed;
      water(reducedMotion ? 0 : now);
      (stream.uniforms.uTime as { value: number }).value = reducedMotion ? 0 : now;

      let used = 0;
      for (const lamp of lamps) {
        lamp.material.color.set('#1c3a46');
        lamp.aura.visible = false;
      }
      for (let i = 0; i < chart.jets.length; i++) {
        const jet = chart.jets[i]!;
        const flight = flights[i]!;
        const verdict = state.verdict[i];
        const along = (now - jet.leave) / (jet.at - jet.leave);
        // Dopo l'arrivo l'acqua si stacca dall'ugello e finisce la sua corsa.
        const drained = (now - jet.at) / (chart.beat * 0.6);
        flight.water.visible = along > 0 && drained < 1;
        if (!flight.water.visible) continue;
        const to = Math.ceil(Math.min(1, along) * SEGMENTS);
        const from = Math.floor(Math.max(0, drained) * SEGMENTS);
        flight.water.geometry.setDrawRange(from * PER_SEGMENT, Math.max(0, to - from) * PER_SEGMENT);

        if (!jet.fake && along < 0.3) {
          const lamp = lamps[jet.nozzle]!;
          lamp.material.color.set(CYAN);
          lamp.aura.visible = true;
        }
        const flying = along <= 1 || (verdict === null && now <= jet.at + chart.window);
        if (!flying || verdict === 'hit' || used >= heads.length) continue;
        const head = heads[used++]!;
        flight.curve.getPointAt(Math.min(1, along), point);
        head.mesh.visible = true;
        head.mesh.position.copy(point);
        head.mesh.material = jet.fake ? dim : bright;
        head.mesh.scale.setScalar(jet.fake ? 0.07 : 0.1);
        head.aura.visible = !jet.fake;
        head.aura.position.copy(point);
      }
      for (let i = used; i < heads.length; i++) heads[i]!.mesh.visible = heads[i]!.aura.visible = false;

      // Che cosa è appena successo: corona sui presi, anello colorato.
      for (let i = 0; i < chart.jets.length; i++) {
        const verdict = state.verdict[i];
        if (verdict === null || verdict === 'let-be' || seen[i]) continue;
        seen[i] = true;
        const ring = rings[chart.jets[i]!.high ? 1 : 0]!;
        ring.flashed = state.judgedAt[i]!;
        ring.good = verdict === 'hit';
        if (verdict !== 'hit') continue;
        const crown = crowns[nextCrown]!;
        nextCrown = (nextCrown + 1) % crowns.length;
        crown.jet = i;
      }
      for (const crown of crowns) {
        const age = crown.jet < 0 ? 1 : (now - state.judgedAt[crown.jet]!) / 0.75;
        crown.mesh.visible = age < 1;
        if (age < 1) burst(crown, Math.max(0, age), chart.jets[crown.jet]!.high ? HIGH : LOW);
      }
      for (const ring of rings) {
        const flash = ring.flashed < 0 ? 0 : Math.max(0, 1 - (now - ring.flashed) / 0.35);
        const color = flash > 0 ? (ring.good ? LIME : ORANGE) : CYAN;
        ring.material.color.set(color);
        ring.aura.material.color.set(color);
        ring.aura.material.opacity = 0.45 + flash * 0.5;
        if (!reducedMotion) ring.mesh.scale.setScalar(1 + (ring.good ? flash * 0.18 : 0));
      }
    },
    dispose() {
      const shapes = new Set<BufferGeometry>();
      scene.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        shapes.add(node.geometry);
        const used = node.material as Material;
        if (!materials.includes(used)) materials.push(used);
      });
      for (const shape of shapes) shape.dispose();
      for (const crown of crowns) crown.mesh.dispose();
      for (const material of materials) material.dispose();
      bright.dispose();
      dim.dispose();
      for (const texture of textures) texture.dispose();
      sun.dispose();
    },
  };
}
