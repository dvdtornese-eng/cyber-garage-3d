// La radio da vicino: mobile di legno, tela dell'altoparlante, schermo tondo, quadrante, manopola d'ottone.
// Tutto fatto in codice: la disegna il motore del gioco, qui si prepara e si butta la scena.

import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { random } from '../../world/campus/kit';
import {
  hidden,
  SCALE,
  stationAt,
  tolerance,
  wave,
  type RadioLevel,
  type RadioState,
  type Station,
} from './logic';

const ORANGE = '#ff9a2e';
const LIME = '#a8f030';
/** Centro della manopola sul mobile. */
const KNOB = new Vector3(0.9, -0.27, 0.46);
const SCOPE = new Vector3(0.1, 0.07, 0.4);

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { element, texture, paint: element.getContext('2d')! };
}

/** Venature del legno: righe lunghe, mai dritte, con qualche nodo. */
function woodTexture(base: string, dark: string): Texture {
  const { texture, paint } = canvas(512, 512);
  const rand = random(19);
  paint.fillStyle = base;
  paint.fillRect(0, 0, 512, 512);
  paint.strokeStyle = dark;
  for (let i = 0; i < 90; i++) {
    const y = rand() * 512;
    paint.globalAlpha = 0.15 + rand() * 0.35;
    paint.lineWidth = 1 + rand() * 3;
    paint.beginPath();
    paint.moveTo(0, y);
    paint.bezierCurveTo(160, y + rand() * 24 - 12, 340, y + rand() * 24 - 12, 512, y);
    paint.stroke();
  }
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Tela dell'altoparlante: trama fitta con fili d'oro. */
function clothTexture(): Texture {
  const { texture, paint } = canvas(256, 256);
  paint.fillStyle = '#8a744f';
  paint.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    paint.fillStyle = i % 16 === 0 ? '#c9ab6b' : '#6d5a3c';
    paint.fillRect(i, 0, 2, 256);
    paint.fillStyle = 'rgba(40,30,18,0.45)';
    paint.fillRect(0, i, 256, 2);
  }
  return texture;
}

/** Cielo della sera dietro la radio, con due lampioni fuori fuoco. */
function duskTexture(): Texture {
  const { texture, paint } = canvas(512, 288);
  const sky = paint.createLinearGradient(0, 0, 0, 288);
  sky.addColorStop(0, '#232a4a');
  sky.addColorStop(0.55, '#7a5566');
  sky.addColorStop(0.75, '#c98a63');
  sky.addColorStop(1, '#2c2a28');
  paint.fillStyle = sky;
  paint.fillRect(0, 0, 512, 288);
  for (const [x, y, r] of [
    [60, 150, 46],
    [455, 130, 38],
    [390, 185, 22],
    [128, 190, 18],
  ] as const) {
    const light = paint.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, 'rgba(255,200,120,0.85)');
    light.addColorStop(1, 'rgba(255,200,120,0)');
    paint.fillStyle = light;
    paint.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return texture;
}

export interface RadioView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Quanto è grande l’ombra di contatto in qualità alta: la scena è piccola. */
  readonly contact: number;
  /** Centro della manopola in punti della finestra: per girarla col mouse. */
  /** La manopola o lo schermo tondo, nella scena: per la prova guidata. */
  at(part: 'knob' | 'scope'): Vector3;
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  knob(): { x: number; y: number };
  draw(level: RadioLevel, state: RadioState, relaxed: boolean, tuned: boolean): void;
  dispose(): void;
}

export function createRadioView(screenCanvas: HTMLCanvasElement, reflections: Texture): RadioView {
  const scene = new Scene();
  scene.environment = reflections;
  scene.environmentIntensity = 0.7;

  const camera = new PerspectiveCamera(30, 16 / 9, 0.1, 30);
  camera.position.set(0.5, 0.75, 5);
  camera.lookAt(0, 0.05, 0);

  const sun = new DirectionalLight('#ffd0a0', 2.4);
  sun.position.set(-2.4, 3, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 2.5, bottom: -2.5, near: 0.5, far: 10 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new HemisphereLight('#9fb8ff', '#6d5040', 0.7));

  const materials: Material[] = [];
  const textures: Texture[] = [];
  const keep = <T extends Texture>(texture: T): T => (textures.push(texture), texture);
  const surface = <T extends Material>(material: T): T => (materials.push(material), material);
  const wood = surface(
    new MeshStandardMaterial({ map: keep(woodTexture('#8a522b', '#3d1f0d')), roughness: 0.42 }),
  );
  const slats = surface(
    new MeshStandardMaterial({ map: keep(woodTexture('#a9825a', '#5e4128')), roughness: 0.7 }),
  );
  const brass = surface(new MeshStandardMaterial({ color: '#d9ac52', metalness: 1, roughness: 0.28 }));
  const dark = surface(new MeshStandardMaterial({ color: '#1a1410', roughness: 0.6 }));
  const cloth = surface(new MeshStandardMaterial({ map: keep(clothTexture()), roughness: 0.95 }));

  scene.background = keep(duskTexture());

  const radio = new Group();
  scene.add(radio);
  const add = (geometry: ConstructorParameters<typeof Mesh>[0], material: Material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    radio.add(mesh);
    return mesh;
  };

  // La panchina sotto: tre doghe.
  for (const z of [-0.5, 0.06, 0.62]) add(new RoundedBoxGeometry(5, 0.1, 0.5, 2, 0.03), slats, 0, -0.86, z);
  // Mobile, frontale incassato, piedini, maniglia e antenna.
  add(new RoundedBoxGeometry(2.6, 1.46, 0.72, 4, 0.16), wood, 0, -0.03, 0);
  add(new RoundedBoxGeometry(2.38, 1.24, 0.04, 2, 0.02), dark, 0, -0.03, 0.355);
  for (const x of [-1, 1]) add(new CylinderGeometry(0.09, 0.07, 0.1, 12), dark, x * 1.05, -0.77, 0.15);
  add(new TorusGeometry(0.46, 0.035, 8, 24, Math.PI), brass, 0, 0.68, 0);
  const antenna = add(new CylinderGeometry(0.012, 0.018, 1.2, 8), brass, 1.28, 1.15, -0.2);
  antenna.rotation.z = -0.5;

  // Altoparlante con la tela e le stecche d'ottone.
  add(new PlaneGeometry(0.72, 1.06), cloth, -0.75, -0.05, 0.38);
  for (let i = -2; i <= 2; i++) add(new BoxGeometry(0.74, 0.014, 0.02), brass, -0.75, -0.05 + i * 0.2, 0.395);

  // Schermo tondo.
  const scope = canvas(384, 384);
  keep(scope.texture);
  add(
    new CircleGeometry(0.44, 40),
    surface(new MeshBasicMaterial({ map: scope.texture, toneMapped: false })),
    0.1,
    0.07,
    0.385,
  ).castShadow = false;
  add(new TorusGeometry(0.46, 0.035, 10, 48), brass, 0.1, 0.07, 0.39);

  // Quadrante con la scala e la lancetta.
  const scale = canvas(384, 160);
  keep(scale.texture);
  {
    const { paint } = scale;
    paint.fillStyle = '#f4dfae';
    paint.fillRect(0, 0, 384, 160);
    paint.fillStyle = '#3a2a14';
    paint.font = '700 34px "Archivo Narrow", "Barlow", sans-serif';
    paint.textAlign = 'center';
    for (let i = 0; i <= 20; i++) {
      const x = 30 + (i / 20) * 324;
      paint.fillRect(x - 2, 70, 4, i % 5 === 0 ? 46 : 24);
      if (i % 5 === 0) paint.fillText(String(i * 5), x, 52);
    }
  }
  add(
    new PlaneGeometry(0.54, 0.23),
    surface(new MeshBasicMaterial({ map: scale.texture, color: '#d9d0c0' })),
    0.9,
    0.4,
    0.382,
  ).castShadow = false;
  add(new BoxGeometry(0.58, 0.03, 0.03), brass, 0.9, 0.53, 0.39);
  add(new BoxGeometry(0.58, 0.03, 0.03), brass, 0.9, 0.27, 0.39);
  const needle = add(
    new BoxGeometry(0.012, 0.2, 0.012),
    surface(new MeshBasicMaterial({ color: '#d8322a' })),
    0,
    0.4,
    0.4,
  );

  // Manopola zigrinata, con la tacca.
  const knob = new Group();
  knob.position.copy(KNOB);
  radio.add(knob);
  const profile = [
    [0, -0.09],
    [0.23, -0.09],
    [0.25, -0.06],
    [0.25, 0.07],
    [0.21, 0.1],
    [0, 0.11],
  ].map(([r, y]) => new Vector2(r, y));
  const body = new LatheGeometry(profile, 48);
  const position = body.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const r = Math.hypot(x, z);
    // Un giro sì e uno no rientra: la zigrinatura.
    if (r > 0.22 && Math.round((Math.atan2(z, x) / (Math.PI * 2)) * 48) % 2) {
      position.setXYZ(i, x * 0.94, position.getY(i), z * 0.94);
    }
  }
  body.computeVertexNormals();
  const cap = new Mesh(body.rotateX(Math.PI / 2), brass);
  const mark = new Mesh(new BoxGeometry(0.035, 0.12, 0.02), dark);
  mark.position.set(0, 0.13, 0.115);
  cap.castShadow = true;
  knob.add(cap, mark);

  // La spia.
  const lampMaterial = surface(
    new MeshStandardMaterial({ color: '#3a4a20', emissive: LIME, emissiveIntensity: 0, roughness: 0.2 }),
  );
  add(new SphereGeometry(0.055, 16, 10), lampMaterial, 0.9, 0.12, 0.39);
  add(new TorusGeometry(0.065, 0.016, 6, 20), brass, 0.9, 0.12, 0.385);

  function trace(
    paint: CanvasRenderingContext2D,
    at: number,
    shape: Station['shape'],
    density: number,
    color: string,
    width: number,
    dash: number[],
  ): void {
    paint.strokeStyle = color;
    paint.lineWidth = width;
    paint.setLineDash(dash);
    paint.shadowColor = color;
    paint.shadowBlur = 8;
    paint.beginPath();
    for (let i = 0; i <= 160; i++) {
      const x = i / 160;
      const y = 192 - wave(at, x, shape, density) * 96;
      if (i) paint.lineTo(24 + x * 336, y);
      else paint.moveTo(24 + x * 336, y);
    }
    paint.stroke();
    paint.setLineDash([]);
    paint.shadowBlur = 0;
  }

  function screen(level: RadioLevel, state: RadioState, relaxed: boolean, tuned: boolean): void {
    const { paint } = scope;
    const target = level.stations[Math.min(state.found, level.stations.length - 1)]!;
    paint.fillStyle = '#04140c';
    paint.fillRect(0, 0, 384, 384);
    paint.strokeStyle = 'rgba(140,230,140,0.14)';
    paint.lineWidth = 2;
    for (let i = 1; i < 8; i++) {
      paint.beginPath();
      paint.moveTo(i * 48, 0);
      paint.lineTo(i * 48, 384);
      paint.moveTo(0, i * 48);
      paint.lineTo(384, i * 48);
      paint.stroke();
    }
    const at = stationAt(target, state.elapsed);
    const covered = hidden(target, state.elapsed, relaxed);
    if (covered) {
      const rand = random(1 + Math.floor(state.elapsed * 14));
      paint.fillStyle = 'rgba(255,154,46,0.6)';
      for (let i = 0; i < 520; i++) paint.fillRect(rand() * 384, 90 + rand() * 204, 5, 3);
    } else {
      if (target.decoy) trace(paint, target.decoy.at, target.decoy.shape, level.density, ORANGE, 6, [18, 12]);
      // Senza fretta la riga non sparisce: si assottiglia quando il fruscio la coprirebbe.
      const thin = relaxed && target.hidden && state.elapsed % 3 >= 2;
      trace(paint, at, target.shape, level.density, ORANGE, thin ? 3 : 10, [18, 12]);
    }
    // Quando combaciano, la nostra si posa esattamente sopra: diventano una riga sola.
    const near = tuned && Math.abs(state.dial - at) <= tolerance(level, relaxed);
    trace(paint, near ? at : state.dial, target.shape, level.density, LIME, 6, []);
    scope.texture.needsUpdate = true;
  }

  // Il cartoncino con la forma da cercare, appoggiato davanti.
  const card = canvas(128, 96);
  keep(card.texture);
  const cardMesh = add(
    new BoxGeometry(0.42, 0.32, 0.015),
    surface(new MeshStandardMaterial({ map: card.texture, roughness: 0.8 })),
    -1.25,
    -0.64,
    0.72,
  );
  cardMesh.rotation.set(-0.35, 0.25, 0);
  let drawn: Station['shape'];
  function cardboard(shape: Station['shape']): void {
    cardMesh.visible = shape !== undefined;
    if (!shape || shape === drawn) return;
    drawn = shape;
    const { paint } = card;
    paint.fillStyle = '#f2e6c8';
    paint.fillRect(0, 0, 128, 96);
    paint.strokeStyle = '#3a2a14';
    paint.lineWidth = 6;
    paint.lineJoin = 'round';
    paint.beginPath();
    for (let i = 0; i <= 100; i++) {
      const y = 48 - wave(25, i / 100, shape, 0) * 26;
      if (i) paint.lineTo(14 + i, y);
      else paint.moveTo(14 + i, y);
    }
    paint.stroke();
    card.texture.needsUpdate = true;
  }

  /** Con un riquadro stretto si allontana: la radio ci sta tutta. */
  function frame(): void {
    const fov = Math.max(34, (2 * Math.atan(1.95 / 5 / camera.aspect) * 180) / Math.PI);
    if (Math.abs(fov - camera.fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  return {
    scene,
    camera,
    contact: 0.25,
    subject: [-1.3, 1.3].flatMap((x) => [-0.8, 0.75].map((y) => new Vector3(x, y, 0.38))),
    at: (part) => (part === 'knob' ? KNOB : SCOPE),
    knob() {
      camera.updateMatrixWorld();
      const point = KNOB.clone().project(camera);
      const box = screenCanvas.getBoundingClientRect();
      return { x: box.left + ((point.x + 1) / 2) * box.width, y: box.top + ((1 - point.y) / 2) * box.height };
    },
    draw(level, state, relaxed, tuned) {
      frame();
      needle.position.x = 0.9 + (state.dial / SCALE - 0.5) * 0.455;
      knob.rotation.z = -(state.dial / SCALE) * Math.PI * 4;
      lampMaterial.emissiveIntensity = tuned ? 3 : 0;
      cardboard(level.stations[Math.min(state.found, level.stations.length - 1)]!.shape);
      screen(level, state, relaxed, tuned);
    },
    dispose() {
      radio.traverse((node) => {
        if (node instanceof Mesh) node.geometry.dispose();
      });
      mark.material.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      sun.dispose();
    },
  };
}
