// Dentro il visore: due corsie di vetro su una valle di punti di luce, che respira con la musica.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStage, keepWidth, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { gloveParts } from './glove';
import { BEAT, type Block, type Hand, type Song, type Way } from './logic';

/** Metri al secondo: un blocco si vede arrivare da quattro battiti prima. */
const SPEED = 6;
const AHEAD = 4.2 * BEAT;
const SIDE = 0.74;
const HIGH = 1.2;
const SWING = 0.3;
const COLORS = ['#35d6e8', '#ff8f2e'] as const;
const TURN: Record<Way, number> = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };
const GO: Record<Way, readonly [number, number]> = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};
/** Le rotaie di punti: quante file e quanto è lunga la valle. */
const VALLEY = 46;

/** L'alba oltre le montagne. Davanti a chi guarda c'è il punto (768, 256). */
const sky = () =>
  painted(1024, 512, (c) => {
    const air = c.createLinearGradient(0, 0, 0, 512);
    air.addColorStop(0, '#04080f');
    air.addColorStop(0.28, '#0a2233');
    air.addColorStop(0.42, '#1d5160');
    air.addColorStop(0.485, '#d98b5c');
    air.addColorStop(0.5, '#ffd9a4');
    air.addColorStop(0.505, '#12262c');
    air.addColorStop(1, '#05090c');
    c.fillStyle = air;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 260; i++) {
      c.globalAlpha = 0.15 + scatter(i + 900) * 0.6;
      c.fillStyle = '#dff3ff';
      const r = 0.4 + scatter(i + 300) * 0.7;
      c.fillRect(scatter(i) * 1024, scatter(i + 600) ** 1.4 * 190, r, r);
    }
    c.globalAlpha = 1;
    const glow = (x: number, y: number, r: number, color: string) => {
      const light = c.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, color);
      light.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      c.fillStyle = light;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    glow(768, 250, 190, 'rgba(255,176,104,0.55)');
    glow(768, 250, 60, 'rgba(255,236,200,0.9)');
    // Tre catene di monti, sempre più scure verso chi guarda.
    const ridge = (base: number, tall: number, seed: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, 270);
      for (let x = 0; x <= 1024; x += 4) {
        const a = (x / 1024) * Math.PI * 2;
        const rise =
          0.5 +
          0.22 * Math.sin(a * 5 + seed) +
          0.17 * Math.sin(a * 13 + seed * 2.3) +
          0.08 * Math.sin(a * 31 + seed * 4.1) +
          0.05 * Math.sin(a * 67 + seed);
        // Davanti la valle si apre, e il sole resta scoperto.
        const open = 1 - 0.8 * Math.exp(-(((x - 768) / 70) ** 2));
        c.lineTo(x, base - tall * rise * open);
      }
      c.lineTo(1024, 270);
      c.fill();
    };
    ridge(257, 34, 1.2, '#7b6a6a');
    ridge(259, 24, 3.7, '#3b5560');
    ridge(262, 15, 5.1, '#12303a');
    c.fillStyle = '#0a1a20';
    c.fillRect(0, 258, 1024, 254);
  });

/** Una corsia: vetro scuro, i bordi accesi, e in fondo svanisce. */
const lane = (color: string) =>
  painted(128, 512, (c) => {
    c.fillStyle = 'rgba(6,16,21,0.9)';
    c.fillRect(0, 0, 128, 512);
    for (const [x, wide, alpha] of [
      [3, 5, 1],
      [0, 22, 0.25],
    ] as const)
      for (const left of [x, 128 - x - wide]) {
        c.globalAlpha = alpha;
        c.fillStyle = color;
        c.fillRect(left, 0, wide, 512);
      }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-out';
    const far = c.createLinearGradient(0, 0, 0, 512);
    far.addColorStop(0, 'rgba(0,0,0,1)');
    far.addColorStop(0.45, 'rgba(0,0,0,0.35)');
    far.addColorStop(0.8, 'rgba(0,0,0,0)');
    c.fillStyle = far;
    c.fillRect(0, 0, 128, 512);
  });

/** La cornice dei blocchi: tonda per la destra, quadra per la sinistra. */
function frame(hand: Hand, size: number, thick: number): THREE.BufferGeometry {
  if (hand) return new THREE.TorusGeometry(size, thick, 8, 48);
  const shape = new THREE.Shape();
  const s = size * 0.93;
  const r = size * 0.3;
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s).quadraticCurveTo(s, -s, s, -s + r);
  shape.lineTo(s, s - r).quadraticCurveTo(s, s, s - r, s);
  shape.lineTo(-s + r, s).quadraticCurveTo(-s, s, -s, s - r);
  shape.lineTo(-s, -s + r).quadraticCurveTo(-s, -s, -s + r, -s);
  const points = shape.getSpacedPoints(64).map(({ x, y }) => new THREE.Vector3(x, y, 0));
  points.pop();
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 72, thick, 8, true);
}

const valley = {
  vertexShader: /* glsl */ `
    uniform float uTravel; uniform float uBeat; uniform float uLife; uniform float uSize;
    varying vec3 vColor; varying float vAlpha;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec3 p = position;
      float along = mod(p.z + uTravel, ${VALLEY.toFixed(1)});
      float world = p.z - floor((p.z + uTravel) / ${VALLEY.toFixed(1)}) * ${VALLEY.toFixed(1)};
      p.z = along - ${(VALLEY - 4).toFixed(1)};
      float off = abs(p.x);
      float hill = smoothstep(1.9, 9.0, off);
      float tall = noise(vec2(p.x * 0.33, world * 0.27)) * 1.7 + noise(vec2(p.x * 0.9, world * 0.8)) * 0.45;
      float wave = sin(off * 1.5 - uBeat * 5.0) * 0.5 + 0.5;
      p.y = -0.25 + hill * (tall * 1.5 + off * 0.1) + wave * 0.1 * uLife;
      vec4 view = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * view;
      float far = smoothstep(${(VALLEY - 4).toFixed(1)}, 14.0, -p.z);
      vec3 low = vec3(0.03, 0.42, 0.5); vec3 high = vec3(1.0, 0.5, 0.2);
      vColor = mix(low, high, clamp(hill * tall * 0.62 - 0.12, 0.0, 1.0));
      float spark = step(0.965, hash(position.xz));
      vColor += vec3(0.7, 0.8, 0.8) * spark;
      float pulse = exp(-uBeat * 3.2);
      vAlpha = far * (0.3 + 0.45 * uLife + pulse * (0.15 + 0.4 * uLife) * wave);
      gl_PointSize = uSize * (1.0 + spark * 0.7 + pulse * 0.25 * uLife) / -view.z;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      float soft = smoothstep(0.5, 0.18, d);
      gl_FragColor = vec4(vColor * vAlpha * soft, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export type TempoScene = ReturnType<typeof createTempoScene>;

export function createTempoScene(context: ShellContext) {
  const stage = createStage(context, true);
  const { scene, camera, keep } = stage;
  const low = context.quality.shadowMapSize === 0;
  camera.fov = 50;
  camera.far = 90;
  camera.position.set(0, 1.72, 2.75);
  camera.lookAt(0, 1.02, -4);
  keepWidth(scene, camera, 1.5);

  const glowing = (color: THREE.ColorRepresentation) =>
    keep(
      new THREE.MeshBasicMaterial({
        color,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
  const dome = new THREE.Mesh(
    keep(new THREE.SphereGeometry(70, 48, 24)),
    keep(
      new THREE.MeshBasicMaterial({ map: keep(sky()), side: THREE.BackSide, fog: false, depthWrite: false }),
    ),
  );
  dome.position.copy(camera.position);
  scene.add(dome);
  // Il sole basso davanti: taglia di luce calda i bordi dei guanti e del vetro.
  const dawn = new THREE.DirectionalLight('#ffb070', 3);
  dawn.position.set(0, 1.9, -6);
  const fill = new THREE.DirectionalLight('#9fdcf0', 1.1);
  fill.position.set(-1.5, 4, 5);
  scene.add(dawn, fill);

  // La valle di punti.
  const across = low ? 84 : 128;
  const deep = low ? 76 : 120;
  const spots = new Float32Array(across * deep * 3);
  let n = 0;
  for (let i = 0; i < across; i++)
    for (let k = 0; k < deep; k++) {
      const side = i % 2 ? 1 : -1;
      const at = (i >> 1) / (across / 2);
      spots[n++] = side * (1.75 + at ** 1.5 * 24 + (scatter(i * 7 + k) - 0.5) * 0.12);
      spots[n++] = 0;
      spots[n++] = (k + (scatter(i + k * 13) - 0.5) * 0.3) * (VALLEY / deep);
    }
  const dust = keep(new THREE.BufferGeometry());
  dust.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  const uniforms = { uTravel: { value: 0 }, uBeat: { value: 1 }, uLife: { value: 0 }, uSize: { value: 50 } };
  const points = new THREE.Points(
    dust,
    keep(
      new THREE.ShaderMaterial({
        ...valley,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  points.frustumCulled = false;
  scene.add(points);

  // Le due corsie.
  COLORS.forEach((color, hand) => {
    const texture = keep(lane(color));
    const material = keep(new THREE.MeshBasicMaterial({ map: texture, transparent: true, fog: false }));
    const strip = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.06, 30)), material);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(hand ? SIDE : -SIDE, 0, -13.2);
    scene.add(strip);
  });

  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const mesh = new THREE.InstancedMesh(keep(geometry), material, count);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color('#ffffff'));
    scene.add(keep(mesh));
    return mesh;
  };
  const white = glowing('#ffffff');
  const beats = many(new THREE.BoxGeometry(SIDE * 2 + 1.06, 0.004, 0.035), white, 10);
  const gate = new THREE.Shape();
  gate.absarc(-2.6, 2.1, 0.9, Math.PI, Math.PI / 2, true);
  gate.absarc(2.6, 2.1, 0.9, Math.PI / 2, 0, true);
  const arc = gate.getSpacedPoints(50).map(({ x, y }) => new THREE.Vector3(x, y, 0));
  arc.unshift(new THREE.Vector3(-3.5, -0.3, 0));
  arc.push(new THREE.Vector3(3.5, -0.3, 0));
  const gates = many(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc, false, 'catmullrom', 0), 90, 0.022, 6),
    white,
    5,
  );

  // I blocchi: vetro scuro con dentro la tinta della mano, la cornice accesa, la freccia incisa.
  const profile: THREE.Vector2[] = [new THREE.Vector2(0, -0.17)];
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI;
    profile.push(new THREE.Vector2(0.2 + 0.1 * Math.max(0, Math.cos(a)) ** 0.7, 0.17 * Math.sin(a)));
  }
  profile.push(new THREE.Vector2(0, 0.17));
  const round = new THREE.LatheGeometry(profile, 40);
  round.rotateX(Math.PI / 2);
  const shapes = [new RoundedBoxGeometry(0.56, 0.56, 0.34, 5, 0.1), round];
  const glass = COLORS.map((color) =>
    keep(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color).multiplyScalar(0.34),
        emissive: color,
        emissiveIntensity: 0.16,
        roughness: 0.1,
        metalness: 0.35,
        envMapIntensity: 1.8,
      }),
    ),
  );
  const bodies = shapes.map((shape, hand) => many(shape, glass[hand]!, 14));
  const rims = ([0, 1] as const).map((hand) => many(frame(hand, hand ? 0.265 : 0.25, 0.013), white, 14));
  const arrow = new THREE.Shape();
  arrow.moveTo(0, 0.15).lineTo(0.15, 0).lineTo(0.06, 0).lineTo(0.06, -0.13);
  arrow.lineTo(-0.06, -0.13).lineTo(-0.06, 0).lineTo(-0.15, 0).lineTo(0, 0.15);
  const lit = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
  const arrows = many(new THREE.ShapeGeometry(arrow), lit, 28);
  const dots = many(new THREE.CircleGeometry(0.075, 28), lit, 28);

  // Il bersaglio di ogni mano, e l'anello che gli si chiude sopra.
  const aims = ([0, 1] as const).map((hand) => {
    const geometry = keep(frame(hand, 0.34, 0.012));
    const still = new THREE.Mesh(geometry, glowing(COLORS[hand]));
    const closing = new THREE.Mesh(geometry, glowing(COLORS[hand]));
    for (const mesh of [still, closing]) {
      mesh.position.set(hand ? SIDE : -SIDE, HIGH, 0);
      scene.add(mesh);
    }
    return { still, closing };
  });
  const waves = ([0, 1] as const).map((hand) => many(frame(hand, 0.34, 0.02), white, 4));
  const shards = many(new THREE.TetrahedronGeometry(0.06), lit, 72);

  // I guanti.
  const parts = gloveParts();
  const cloth = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 }),
  );
  const cuff = keep(new THREE.MeshStandardMaterial({ color: '#20262a', roughness: 0.4, metalness: 0.5 }));
  const skin = keep(parts.skin);
  const ring: THREE.Vector2[] = [
    [0.1, -0.25], [0.15, -0.25], [0.163, -0.235], [0.163, -0.1], [0.15, -0.085], [0.13, -0.08],
  ].map(([x, y]) => new THREE.Vector2(x, y)); // prettier-ignore
  const sleeve = keep(new THREE.LatheGeometry(ring, 40).scale(1, 1, 0.86));
  const band = new THREE.TorusGeometry(0.1655, 0.009, 6, 48)
    .rotateX(Math.PI / 2)
    .scale(1, 1, 0.86)
    .translate(0, -0.17, 0);
  const thread = keep(mergeGeometries([...parts.threads, band])!);
  const gloves = ([0, 1] as const).map((hand) => {
    const light = keep(new THREE.MeshBasicMaterial({ color: COLORS[hand], fog: false }));
    const group = new THREE.Group();
    group.add(new THREE.Mesh(skin, cloth), new THREE.Mesh(sleeve, cuff), new THREE.Mesh(thread, light));
    group.scale.set(hand ? 0.6 : -0.6, 0.6, 0.6);
    scene.add(group);
    return { group, light, swing: 1, way: null as Way | null, reach: 0 };
  });

  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const tints = COLORS.map((tint) => new THREE.Color(tint));
  const pale = new THREE.Color('#ffffff');
  const pieces = Array.from({ length: 72 }, () => ({
    at: new THREE.Vector3(),
    move: new THREE.Vector3(),
    spin: 0,
    age: 9,
    hand: 0 as Hand,
  }));
  const rings = [0, 1].map(() => Array.from({ length: 4 }, () => ({ age: 9, bright: 1 })));
  let nextPiece = 0;
  let nextRing = 0;
  let life = 0;

  const put = (mesh: THREE.InstancedMesh, tint: THREE.Color) => {
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count, tint);
    mesh.count += 1;
  };
  const moving = [beats, gates, ...bodies, ...rims, arrows, dots, ...waves, shards];

  function drawBlock(block: Block, time: number, still: boolean): void {
    const left = block.at - time;
    const gone = block.state === 'missed' ? time - block.when : 0;
    if (block.state === 'hit' || left > (still ? 1.1 : AHEAD) || left < -1.2 || gone > 0.9) return;
    const body = bodies[block.hand]!;
    if (body.count >= 14) return;
    const tint = tints[block.hand]!;
    const appear = still ? Math.min(1, (1.1 - left) * 5) : Math.min(1, (AHEAD - left) * 2.2);
    pose.position.set(
      (block.hand ? SIDE : -SIDE) + (gone ? (block.hand ? 1 : -1) * gone * 0.5 : 0),
      HIGH - gone * gone * 2.2,
      still ? Math.min(0, -left) * 0 - gone * 0.4 : -left * SPEED,
    );
    pose.rotation.set(gone * 2, 0, gone * (block.hand ? -2.4 : 2.4));
    pose.scale.setScalar(Math.max(0.001, appear * (still ? 1 - Math.max(0, gone - 0.4) * 2 : 1)));
    put(body, gone ? color.setScalar(0.35) : pale);
    pose.translateZ(0.172);
    put(rims[block.hand]!, color.copy(tint).multiplyScalar(gone ? 0.12 : 1.1));
    pose.translateZ(0.004);
    if (block.way) {
      pose.rotateZ(TURN[block.way]);
      pose.scale.multiplyScalar(1.15);
    }
    put(block.way ? arrows : dots, color.copy(pale).multiplyScalar(gone ? 0.25 : 1));
  }

  return {
    scene,
    camera,
    /** Il centro del bersaglio, per il cerchio della prova guidata. */
    aim: (hand: Hand, out: THREE.Vector3) => out.set(hand ? SIDE : -SIDE, HIGH, 0),
    flick(hand: Hand, way: Way | null): void {
      gloves[hand]!.swing = 0;
      gloves[hand]!.way = way;
    },
    burst(block: Block, perfect: boolean): void {
      const way = block.way ? GO[block.way] : ([0, 0.3] as const);
      for (let i = 0; i < (perfect ? 16 : 9); i++) {
        const piece = pieces[nextPiece++ % pieces.length]!;
        const a = scatter(nextPiece * 3) * Math.PI * 2;
        const far = 0.6 + scatter(nextPiece * 5) * 1.5;
        piece.at.set((block.hand ? SIDE : -SIDE) + Math.cos(a) * 0.16, HIGH + Math.sin(a) * 0.16, 0.1);
        piece.move.set(
          Math.cos(a) * far + way[0] * 2.2,
          Math.sin(a) * far + way[1] * 2.2,
          scatter(nextPiece * 7) * 1.4 - 0.9,
        );
        piece.age = 0;
        piece.spin = scatter(nextPiece * 11) * 9;
        piece.hand = block.hand;
      }
      Object.assign(rings[block.hand]![nextRing++ % 4]!, { age: 0, bright: perfect ? 1.5 : 0.8 });
    },
    /** `mood` da 0 a 1: quanto si è dentro la canzone. */
    draw(song: Song, time: number, elapsed: number, still: boolean, mood: number): void {
      life += (mood - life) * Math.min(1, elapsed * 2.5);
      const beat = (((time / BEAT) % 1) + 1) % 1;
      uniforms.uTravel.value = still ? 0 : time * SPEED * 0.5;
      uniforms.uBeat.value = still ? 1 : beat;
      uniforms.uLife.value = life;
      uniforms.uSize.value = context.canvas.height * 0.055;
      (dome.material as THREE.MeshBasicMaterial).color.setScalar(0.62 + life * 0.5);
      for (const mesh of moving) mesh.count = 0;

      pose.rotation.set(0, 0, 0);
      pose.scale.setScalar(1);
      if (!still) {
        const first = Math.ceil(time / BEAT - 0.2);
        for (let i = first; i < first + 7; i++) {
          const z = (time - i * BEAT) * SPEED;
          pose.position.set(0, 0.006, z);
          put(beats, color.setRGB(0.5, 0.85, 0.9).multiplyScalar((i % 4 ? 0.1 : 0.34) * (1 + z / 30)));
        }
        const bar = Math.ceil(time / BEAT / 4 - 0.12);
        for (let i = bar; i < bar + 3; i++) {
          const z = (time - i * 4 * BEAT) * SPEED;
          pose.position.set(0, 0, z);
          const near = THREE.MathUtils.smoothstep(z, -44, -16) * (1 - THREE.MathUtils.smoothstep(z, 0, 2));
          put(gates, color.setRGB(1, 0.72, 0.45).multiplyScalar(near * (0.16 + life * 0.5)));
        }
      }
      for (const block of song.blocks) drawBlock(block, time, still);

      for (const hand of [0, 1] as const) {
        const next = song.blocks.find((block) => block.hand === hand && block.state === 'coming');
        const left = next ? next.at - time : 9;
        const { still: base, closing } = aims[hand]!;
        const close = Math.max(0, Math.min(1, 1 - left / (1.5 * BEAT)));
        (base.material as THREE.MeshBasicMaterial).color
          .copy(tints[hand]!)
          .multiplyScalar(0.28 + 0.3 * close);
        closing.visible = close > 0 && left > -song.window;
        closing.scale.setScalar(1 + Math.max(0, left / (1.5 * BEAT)) * 1.5);
        (closing.material as THREE.MeshBasicMaterial).color
          .copy(tints[hand]!)
          .multiplyScalar(close * close * 1.3);

        for (const wave of rings[hand]!) {
          wave.age += elapsed;
          const part = wave.age / 0.45;
          if (part >= 1) continue;
          pose.position.set(hand ? SIDE : -SIDE, HIGH, 0.02);
          pose.rotation.set(0, 0, 0);
          pose.scale.setScalar(1 + part * 1.1);
          put(waves[hand]!, color.copy(tints[hand]!).multiplyScalar((1 - part) ** 2 * wave.bright));
        }

        const glove = gloves[hand]!;
        glove.swing = Math.min(1, glove.swing + elapsed / SWING);
        const go = glove.way ? GO[glove.way] : null;
        const push = Math.sin(Math.PI * Math.sqrt(glove.swing));
        const sweep = go ? Math.sin(Math.PI * 2 * Math.sqrt(glove.swing)) * -0.5 + push * 0.5 : 0;
        // Il verso è quello del passaggio davanti al blocco: la mano lo attraversa e torna giù.
        const out = hand ? 1 : -1;
        const sway = still ? 0 : Math.sin(time * 1.3 + hand * 2) * 0.012;
        const nod = still ? 0 : Math.exp(-beat * 5) * 0.014;
        glove.group.position.set(
          out * (SIDE + 0.05) + (go ? go[0] * sweep * 0.55 : 0) - out * push * 0.05,
          0.62 + sway - nod + push * (HIGH - 0.84) + (go ? go[1] * sweep * 0.5 : 0),
          0.62 - push * 0.42,
        );
        glove.group.rotation.set(
          -0.28 - push * 0.35 + (go ? -go[1] * sweep * 0.5 : 0),
          out * -0.16,
          out * -0.1 - (go ? go[0] * sweep * 0.7 : 0),
        );
        glove.light.color.copy(tints[hand]!).multiplyScalar(0.75 + push * 0.9 + life * 0.25);
      }

      for (const piece of pieces) {
        if (piece.age > 0.7) continue;
        piece.age += elapsed;
        piece.at.addScaledVector(piece.move, elapsed);
        piece.move.multiplyScalar(Math.max(0, 1 - elapsed * 2.4));
        pose.position.copy(piece.at);
        pose.rotation.set(piece.spin * piece.age, piece.spin, piece.spin * piece.age * 1.7);
        pose.scale.setScalar(Math.max(0.001, 1 - piece.age / 0.7));
        put(shards, color.copy(tints[piece.hand]!).lerp(pale, 0.35));
      }
      for (const mesh of moving) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    },
    dispose: stage.dispose,
  };
}
