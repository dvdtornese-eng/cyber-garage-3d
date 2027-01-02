// La scrivania della carta vista dall'alto: sottomano verde, lampada, le strisce vere (spessore, bordo
// sfilacciato, ombra) e il distruggidocumenti che alla fine le riduce in coriandoli.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { TextKey } from '../../contracts';
import { seeded } from '../shell/random';
import { createStage, painted } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { offset, outline, type Edge, type Piece, type Sheet, type XY } from './logic';
import { paintPaper, type Atlas } from './paper';

/** Spessore della carta e distanza fra un foglio e quello sopra. */
const THICK = 0.022;
const STEP = 0.026;
const FLOOR = 0.026;
const TILT = (76 * Math.PI) / 180;
const DISTANCE = 7;
/** Dove sta la fessura del distruggidocumenti, e quanti secondi dura il lavoro. */
const SLOT = -0.1;
export const SHRED = 2.4;
const BITS = 320;

/** Un nastro lungo i lati dati: verso dentro è la sfilacciatura, verso fuori il segno di chi è scelto. */
function ribbon(edges: Edge[], from: number, to: number, ragged: number, up: number, out: number[] = []) {
  const random = seeded(edges.length + 11);
  for (const { points } of edges)
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      const long = Math.hypot(bx - ax, by - ay);
      // Verso dentro, per un contorno in senso orario.
      const nx = -(by - ay) / long;
      const ny = (bx - ax) / long;
      const near = to + random() * ragged;
      const far = to + random() * ragged;
      const a = [ax + nx * from, up, ay + ny * from];
      const b = [bx + nx * from, up, by + ny * from];
      const c = [bx + nx * far, up, by + ny * far];
      const d = [ax + nx * near, up, ay + ny * near];
      // Sopra si vede dall'alto, sotto (up < 0) dal basso.
      if (up > 0) out.push(...a, ...c, ...b, ...a, ...d, ...c);
      else out.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  return out;
}

/** Il pezzo intero: le due facce, i fianchi e la sfilacciatura sui lati `torn`, ancora liberi. */
function piecePaper(sheet: Sheet, piece: Piece, atlas: Atlas, torn: Edge[]): THREE.BufferGeometry {
  const points = outline(sheet, piece).flatMap((edge) => edge.points.slice(0, -1));
  const { cols, rows } = sheet.rules;
  const cx = (piece.col + 0.5 - cols / 2) * sheet.w;
  const cy = (piece.row + 0.5 - rows / 2) * sheet.h;
  const page = piece.foreign ? 2 : 0;
  const position: number[] = [];
  const uv: number[] = [];
  /** Un vertice: il retro si tesse allo specchio; `bare` è un punto della carta nuda. */
  const put = ([x, y]: XY, up: number, back: number, bare?: number) => {
    position.push(x, up, y);
    uv.push(
      ...(bare === undefined
        ? atlas.uv(page + back, back ? -(x + cx) : x + cx, y + cy)
        : atlas.uv(0, bare, -10)),
    );
  };
  const flat = points.map(([x, y]) => new THREE.Vector2(x, y));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const [a, b, c] = [points[i!]!, points[j!]!, points[k!]!];
    // Giro giusto visto da sopra; sotto al contrario.
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
    for (const p of up ? [a, b, c] : [a, c, b]) put(p, THICK, 0);
    for (const p of up ? [a, c, b] : [a, b, c]) put(p, 0, 1);
  }
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    for (const [p, up] of [
      [a, THICK],
      [b, THICK],
      [b, 0],
      [a, THICK],
      [b, 0],
      [a, 0],
    ] as const)
      put(p, up, 0, -sheet.w);
  });
  const fray = ribbon(torn, 0, 0.012, 0.022, -0.001, ribbon(torn, 0, 0.012, 0.022, THICK + 0.001));
  for (let i = 0; i < fray.length; i += 3) put([fray[i]!, fray[i + 2]!], fray[i + 1]!, 0, sheet.w);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

export function createSheetView(
  sheet: Sheet,
  setup: Pick<ShellContext, 'environment' | 'quality'> & { t(key: TextKey): string },
  reducedMotion: boolean,
) {
  const stage = createStage(setup);
  const { table, height: tall } = sheet;
  /** Quanto del piano si deve vedere, in larghezza e in altezza. */
  const seenWide = 2 * table.x + 0.3;
  const seenTall = 2 * table.y + 0.15;
  const { scene, camera, keep, mesh, standard } = stage;
  scene.environmentIntensity = 0.45;
  camera.position.set(0, Math.sin(TILT) * DISTANCE, Math.cos(TILT) * DISTANCE);
  camera.lookAt(0, 0, 0);
  let aspect = 0;
  scene.onBeforeRender = () => {
    if (camera.aspect === aspect) return;
    aspect = camera.aspect;
    camera.fov = (2 * Math.atan(Math.max(seenTall, seenWide / aspect) / 2 / DISTANCE) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  };
  camera.aspect = 16 / 9;
  camera.fov = (2 * Math.atan(seenTall / 2 / DISTANCE) * 180) / Math.PI;
  camera.updateProjectionMatrix();

  scene.traverse((node) => {
    if (node instanceof THREE.DirectionalLight && node.castShadow) {
      node.position.set(-3, 4, -1.6);
      node.intensity = 1.8;
      Object.assign(node.shadow.camera, { left: -5.5, right: 5.5, top: 3.5, bottom: -3.5 });
    }
    // Il tavolo di legno dei giochi, allargato fino ai bordi dello schermo.
    if (node instanceof THREE.Mesh) {
      node.scale.set(3.3, 1, 3.4);
      const map = (node.material as THREE.MeshStandardMaterial).map!;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(3, 3);
    }
  });

  // Il sottomano verde, con la cucitura e la chiazza di luce della lampada.
  const leather = keep(
    painted(1024, 512, (c) => {
      c.fillStyle = '#1f4535';
      c.fillRect(0, 0, 1024, 512);
      const random = seeded(5);
      for (let i = 0; i < 9000; i++) {
        c.fillStyle = i % 2 ? 'rgba(0,0,0,0.14)' : 'rgba(160,220,180,0.06)';
        c.fillRect(random() * 1024, random() * 512, 3, 3);
      }
      const light = c.createRadialGradient(120, 40, 20, 120, 40, 900);
      light.addColorStop(0, 'rgba(255,214,150,0.28)');
      light.addColorStop(1, 'rgba(0,0,0,0.3)');
      c.fillStyle = light;
      c.fillRect(0, 0, 1024, 512);
      c.strokeStyle = 'rgba(232,214,168,0.5)';
      c.lineWidth = 3;
      c.setLineDash([12, 9]);
      c.strokeRect(14, 14, 996, 484);
    }),
  );
  mesh(
    new RoundedBoxGeometry(2 * table.x + 0.5, 0.03, 2 * table.y + 0.45, 2, 0.014),
    new THREE.MeshStandardMaterial({ map: leather, roughness: 0.75 }),
    [0, -0.01, 0],
  ).castShadow = false;

  // Il contorno del foglio da ricomporre, tratteggiato sul sottomano, con gli angoli marcati.
  const span = { x: sheet.rules.cols * sheet.w + 0.1, y: sheet.height + 0.1 };
  const px = 160;
  const guide = keep(
    painted(Math.round(span.x * px), Math.round(span.y * px), (c) => {
      const w = c.canvas.width;
      const h = c.canvas.height;
      c.fillStyle = 'rgba(244,232,196,0.07)';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(250,238,200,0.8)';
      c.lineWidth = 5;
      c.setLineDash([22, 14]);
      c.strokeRect(3, 3, w - 6, h - 6);
      c.setLineDash([]);
      c.lineWidth = 12;
      const arm = 40;
      for (const [x, y, dx, dy] of [
        [6, 6, 1, 1],
        [w - 6, 6, -1, 1],
        [6, h - 6, 1, -1],
        [w - 6, h - 6, -1, -1],
      ] as const) {
        c.beginPath();
        c.moveTo(x + dx * arm, y);
        c.lineTo(x, y);
        c.lineTo(x, y + dy * arm);
        c.stroke();
      }
    }),
  );
  const place = mesh(
    new THREE.PlaneGeometry(span.x, span.y).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: guide, transparent: true, depthWrite: false, toneMapped: false }),
    [0, 0.008, 0],
  );
  place.castShadow = place.receiveShadow = false;

  // La lampada, sul fianco sinistro: si vede anche quando il piano riempie lo schermo.
  const left = -table.x;
  const right = table.x;
  const back = 0.35 - table.y;
  const brass = standard('#a8864a', 0.45, 0.8);
  const iron = standard('#30343b', 0.45, 0.7);
  mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.09, 24), iron, [left - 0.56, 0.05, -0.35]);
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 10), brass, [left - 0.56, 0.55, -0.35]);
  const arm = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 10), brass, [left - 0.47, 1.05, -0.64]);
  arm.rotation.x = -1.22;
  const shade = mesh(
    new THREE.CylinderGeometry(0.1, 0.33, 0.3, 24, 1, true),
    keep(
      new THREE.MeshStandardMaterial({
        color: '#3f8a68',
        emissive: '#123826',
        roughness: 0.35,
        side: THREE.DoubleSide,
      }),
    ),
    [left - 0.38, 1.02, -0.93],
  );
  const glow = mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: '#a8834a' }), [
    left - 0.38,
    0.9,
    -0.93,
  ]);
  arm.castShadow = shade.castShadow = glow.castShadow = false;
  const bulb = new THREE.PointLight('#ffc27a', 2.4, 7);
  bulb.position.set(left + 0.2, 1.7, -0.4);
  scene.add(bulb);

  // La tazza del caffè e una matita.
  const china = standard('#e4ded2', 0.25);
  mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 28), china, [right + 0.5, 0.21, back]);
  mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 20), china, [right + 0.76, 0.23, back]);
  mesh(new THREE.CircleGeometry(0.205, 28), standard('#3b2315', 0.2), [right + 0.5, 0.422, back]).rotation.x =
    -Math.PI / 2;
  const pencil = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), standard('#e0a030', 0.5), [
    right + 0.45,
    0.04,
    0.85 * (table.y / 1.7),
  ]);
  pencil.rotation.set(Math.PI / 2, 0, 0.2);

  // La carta.
  const atlas = paintPaper(sheet, setup.t);
  const texture = keep(new THREE.CanvasTexture(atlas.canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  /** Ciò che passa la fessura sparisce. */
  const cut = { value: -99 };
  const paper = keep(
    new THREE.MeshStandardMaterial({
      map: texture,
      color: new THREE.Color().setScalar(0.4),
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: 0.52,
      roughness: 0.95,
      toneMapped: false,
    }),
  );
  paper.onBeforeCompile = (shader) => {
    shader.uniforms.uCut = cut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vDeep;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvDeep = (modelMatrix * vec4(transformed, 1.0)).z;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCut;\nvarying float vDeep;')
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vDeep < uCut) discard;',
      );
  };
  const chosen = keep(
    new THREE.MeshBasicMaterial({ color: '#ffb52e', side: THREE.DoubleSide, toneMapped: false }),
  );

  const parts = sheet.pieces.map(() => {
    const body = new THREE.Mesh(new THREE.BufferGeometry(), paper);
    body.rotation.order = 'YXZ';
    body.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.BufferGeometry(), chosen);
    body.add(ring);
    scene.add(body);
    return { body, ring, key: '', x: 0, z: 0, turn: 0, face: 0, up: 0 };
  });

  // Le ombre morbide, una per pezzo, in un disegno solo.
  const blur = keep(
    painted(96, 160, (c) => {
      c.shadowColor = 'rgba(0,0,0,1)';
      c.shadowBlur = 14;
      c.shadowOffsetX = 200;
      c.fillRect(-184, 16, 64, 128);
    }),
  );
  const shadows = new THREE.InstancedMesh(
    keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false })),
    parts.length,
  );
  keep(shadows);
  scene.add(shadows);

  // Il distruggidocumenti a taglio incrociato: compare solo alla fine.
  const shredder = new THREE.Group();
  shredder.visible = false;
  scene.add(shredder);
  const width = sheet.rules.cols * sheet.w + 0.7;
  /** Di quanto il foglio scende prima di salire nella fessura. */
  const drop = SLOT + tall / 2 + 0.05;
  const spray = tall > 1.4 ? 0.65 : 0.45;
  mesh(new RoundedBoxGeometry(width, 0.34, 0.56, 3, 0.07), iron, [0, 0.34, SLOT - 0.25], shredder);
  mesh(
    new THREE.BoxGeometry(width - 0.5, 0.02, 0.06),
    standard('#050506', 0.9),
    [0, 0.52, SLOT - 0.08],
    shredder,
  );
  mesh(new THREE.BoxGeometry(width - 0.2, 0.03, 0.04), brass, [0, 0.52, SLOT - 0.4], shredder);
  mesh(
    new THREE.SphereGeometry(0.04, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#b8ff3a' }),
    [width / 2 - 0.2, 0.52, SLOT - 0.24],
    shredder,
  );

  for (const detail of shredder.children.slice(1)) detail.castShadow = false;

  const random = seeded(sheet.doc + 31);
  const bits = new THREE.InstancedMesh(
    keep(new THREE.PlaneGeometry(0.05, 0.085).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false })),
    BITS,
  );
  keep(bits);
  bits.visible = false;
  scene.add(bits);
  const colors = ['#eee7d3', '#e4dcc6', '#f6f1e4', '#8e95b8', '#d8cfb8', '#c08a80'].map(
    (hex) => new THREE.Color(hex),
  );
  /** Per ogni coriandolo: x, distanza dalla fessura, giro, quando cade. */
  const fall = Array.from({ length: BITS }, (_, i) => {
    bits.setColorAt(i, colors[Math.floor(random() * colors.length)]!);
    return [(random() - 0.5) * (width - 0.4), random(), random() * 6.3, 0.25 + random() * 0.7];
  });

  const dummy = new THREE.Object3D();
  const point = new THREE.Vector3();
  const ray = new THREE.Vector3();
  let shred = -1;
  let first = true;

  const height = (group: number) => FLOOR + sheet.order.indexOf(group) * STEP;

  function scatterBits(time: number): void {
    for (let i = 0; i < BITS; i++) {
      const [x, far, spin, when] = fall[i]!;
      const s = Math.max(0, Math.min(1, (time - when! * SHRED * 0.8) / 0.45));
      dummy.position.set(
        x!,
        s ? 0.3 * (1 - s * s) + 0.03 + (i % 7) * 0.004 : -1,
        SLOT - 0.4 - far! * spray * s,
      );
      dummy.rotation.set((1 - s) * spin!, spin! * (1 + s), 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bits.setMatrixAt(i, dummy.matrix);
    }
    bits.instanceMatrix.needsUpdate = true;
  }

  /** Muove ogni pezzo verso il suo posto; `held` è il gruppo tenuto col dito. */
  function draw(delta: number, held: number): void {
    const ease = first || reducedMotion ? 1 : 1 - Math.exp(-delta * 16);
    first = false;
    let slide = 0;
    if (shred >= 0) {
      shred = reducedMotion ? SHRED : Math.min(SHRED, shred + delta);
      const up = Math.min(1, shred / 0.5);
      const down = Math.max(0, (shred - 0.5) / (SHRED - 0.6));
      slide = drop * up - Math.min(1, down) * (drop - SLOT + tall / 2 + 0.1);
      scatterBits(shred);
    }
    for (let i = 0; i < parts.length; i++) {
      const piece = sheet.pieces[i]!;
      const part = parts[i]!;
      const grip = piece.group === held;
      const quick = grip ? 1 : ease;
      part.x += (piece.x - part.x) * quick;
      part.z += (piece.y - part.z) * quick;
      part.turn += (piece.rot * Math.PI - part.turn) * ease;
      part.face += (piece.face * Math.PI - part.face) * ease;
      part.up += (height(piece.group) + (grip ? 0.09 : 0) - part.up) * ease;
      // Voltando, il pezzo si alza per non passare dentro il piano.
      const lift = (THICK * (1 - Math.cos(part.face))) / 2 + (Math.sin(part.face) * sheet.w) / 2;
      const z = part.z + (piece.foreign ? 0 : slide);
      part.body.position.set(part.x, part.up + lift, z);
      part.body.rotation.set(0, part.turn, part.face);
      part.body.visible = piece.foreign || shred < SHRED;
      const away = 0.05 + (part.up - FLOOR) * 0.25 + (grip ? 0.05 : 0);
      dummy.position.set(part.x + away, part.up - 0.003, z + away);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sheet.w * (0.35 + 1.1 * Math.abs(Math.cos(part.face))), 1, sheet.h * 1.17);
      if (shred >= 0) dummy.scale.setScalar(0);
      dummy.updateMatrix();
      shadows.setMatrixAt(i, dummy.matrix);
    }
    shadows.instanceMatrix.needsUpdate = true;
  }

  /** Dopo ogni mossa: sfilacciature solo dove non c'è attaccato niente, e il segno su ciò che è scelto. */
  function sync(selected: number): void {
    sheet.pieces.forEach((piece, i) => {
      const part = parts[i]!;
      const joined = (edge: Edge) =>
        sheet.pieces.some((other) => {
          if (other === piece || other.group !== piece.group) return false;
          const [dx, dy] = offset(piece, other);
          const [ex, ey] = offset(piece, { ...piece, col: piece.col + edge.dc, row: piece.row + edge.dr });
          return dx === ex && dy === ey;
        });
      const open = outline(sheet, piece).filter((edge) => !joined(edge));
      const key = `${open.map((e) => `${e.dc}${e.dr}`).join()}:${piece.group === selected}`;
      if (key === part.key) return;
      part.key = key;
      part.body.geometry.dispose();
      part.body.geometry = piecePaper(
        sheet,
        piece,
        atlas,
        open.filter((edge) => edge.torn),
      );
      part.ring.geometry.dispose();
      part.ring.geometry = new THREE.BufferGeometry();
      if (piece.group === selected)
        part.ring.geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(ribbon(open, -0.035, 0, 0, THICK / 2), 3),
        );
      part.ring.visible = piece.group === selected;
    });
  }

  sync(-1);
  draw(0, -1);
  first = true;

  return {
    scene,
    camera,
    contact: 0,
    /** Gli angoli del piano: non devono mai finire sotto le barre. */
    subject: [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => new THREE.Vector3(i * (table.x - 0.05), 0.05, j * table.y)),
    ),
    at: (x: number, y: number) => point.set(x, FLOOR + 0.1, y),
    /** Il punto del piano sotto un punto dello schermo (da -1 a 1). */
    pick(x: number, y: number): XY {
      camera.updateMatrixWorld();
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position);
      ray.multiplyScalar((0.05 - camera.position.y) / ray.y).add(camera.position);
      return [ray.x, ray.z];
    },
    sync,
    draw,
    shred(): void {
      shred = 0;
      cut.value = SLOT - 0.05;
      shredder.visible = bits.visible = true;
      place.visible = false;
      scatterBits(0);
    },
    dispose(): void {
      for (const part of parts) {
        part.body.geometry.dispose();
        part.ring.geometry.dispose();
      }
      stage.dispose();
    },
  };
}
