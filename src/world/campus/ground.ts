import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DataTexture,
  DoubleSide,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Vector2,
  type Group,
  type Texture,
} from 'three';
import { layout } from '../../content/areas/campus';
import { isPhone } from '../../rendering/device';
import { withSurfaces, type SurfaceKind } from '../../rendering/surfaces';
import { Batch, merge, paint, random } from './kit';
import { onPhone } from './phone';

/** Quote: ogni strato ha la sua, almeno 4 mm di distanza, così niente sfarfallii. */
const Y = {
  grass: -0.02,
  plaza: 0,
  inlay: 0.005,
  path: 0.008,
  avenue: 0.012,
  iron: 0.017,
  stone: 0.022,
  lip: 0.027,
};

/** Metà larghezza del viale; subito fuori corrono i due profili con la linea LED. */
const AVENUE = 2.675;
const LED_X = AVENUE + 0.045;
const AVENUE_Z = [-19.3, 24] as const;
/** La canalina attraversa la piazza da un muretto all'altro, fermandosi alla pedana. */
const DRAIN = { z: 8.6, from: -8.9, to: 17 };

/** Vialetti curvi: centro, raggio, angolo di partenza e ampiezza. */
const PATHS = [
  [32, -2, 11, Math.PI * 0.55, Math.PI * 0.9],
  [14, 27, 11, Math.PI * 0.02, Math.PI * 0.55],
  [-33, 4, 10, -Math.PI * 0.42, Math.PI * 0.84],
  [-12, 31, 11, Math.PI * 0.4, Math.PI * 0.55],
] as const;
const PATH_HALF = 0.8;

type Point3 = [number, number, number];
type Quad = [Point3, Point3, Point3, Point3];
/** Aggiunge un pezzo alla mesh di pietra, legno e metallo. */
type Piece = (geometry: BufferGeometry, color: string, kind: SurfaceKind) => void;

/**
 * `near` solo per ciò che si vede dalle finestre: lì vanno erba alta, cordoli e ferri, che da lontano non si
 * distinguono, e in più c'è il cortile dietro il Garage.
 */
export function buildGround(world: Group, _solid: Batch, near?: Group): void {
  const maps = textures();
  const built: BufferGeometry[] = [];
  const led: BufferGeometry[] = [];
  const piece: Piece = (geometry, color, kind) => built.push(paint(geometry, color, kind));

  lawn(world, maps);
  paving(world, maps, near !== undefined);
  stoneRings(piece);
  kerbs(piece);
  pathEdges(piece);
  deck(piece);
  drain(piece);
  manholeRound(piece, -3.9, 11.2, Y.plaza);
  manholeSquare(piece, 1.3, 5.2, Y.avenue);
  ledLines(piece, led);
  tufts(near ?? world);

  const details = new Mesh(
    merge(built),
    withSurfaces(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })),
  );
  details.receiveShadow = true;
  // Oltre 1 è luce: nella qualità alta lascia un alone ciano.
  // Il rosso resta quasi a zero, così il ciano non sbianca.
  const light = new Color().setRGB(0.015, 1.15, 1.9);
  // Senza mappa dei toni resta ciano anche quando si disegna direttamente.
  (near ?? world).add(details);
  world.add(new Mesh(merge(led), new MeshBasicMaterial({ color: light, toneMapped: false })));
}

/** Un quadrato di piazza con le stesse lastre, per chi la mostra fuori dal campus (il gioco dei getti). */
export function plazaFloor(size: number, x: number, z: number, tone: string): Mesh {
  const maps = textures();
  const geometry = strip(size, size, x, Y.plaza, z);
  const p = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / PLAZA_M, -p.getZ(i) / PLAZA_M);
  const mesh = new Mesh(tinted(geometry, tone), pavingMaterial(maps.plaza, maps.wear));
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------------------------------------------------------------- geometrie */

const slab = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) =>
  new BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);

const strip = (w: number, d: number, x: number, y: number, z: number) =>
  new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);

/** Quadrilateri visti in senso antiorario: facce piatte, senza indici. */
function faces(quads: Quad[]): BufferGeometry {
  const position = new Float32Array(quads.length * 18);
  quads.forEach(([a, b, c, d], i) => position.set([...a, ...b, ...c, ...a, ...c, ...d], i * 18));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(quads.length * 12), 2));
  return geometry;
}

/** Punto di un arco visto dall'alto (stessi angoli di un anello steso a terra). */
const at = (cx: number, cz: number, r: number, a: number, y: number): Point3 => [
  cx + Math.cos(a) * r,
  y,
  cz - Math.sin(a) * r,
];

/** Fascia curva fra due raggi: piana, inclinata (smusso) o verticale (fianco). */
function band(
  cx: number,
  cz: number,
  inner: [r: number, y: number],
  outer: [r: number, y: number],
  from: number,
  length: number,
  steps: number,
): BufferGeometry {
  return faces(
    Array.from({ length: steps }, (_, i): Quad => {
      const a = from + (length * i) / steps;
      const b = from + (length * (i + 1)) / steps;
      return [
        at(cx, cz, inner[0], a, inner[1]),
        at(cx, cz, outer[0], a, outer[1]),
        at(cx, cz, outer[0], b, outer[1]),
        at(cx, cz, inner[0], b, inner[1]),
      ];
    }),
  );
}

/** Concio curvo di pietra: faccia superiore e due smussi; le teste stanno nelle fughe e non si fanno. */
function arcStone(
  cx: number,
  cz: number,
  r0: number,
  r1: number,
  from: number,
  length: number,
  top: number,
): BufferGeometry[] {
  // Sul telefono la sola faccia di sopra: gli smussi non si distinguono.
  if (isPhone()) return [band(cx, cz, [r0, top], [r1, top], from, length, 2)];
  const c = 0.022;
  const low = top - 0.016;
  return [
    band(cx, cz, [r0 + c, top], [r1 - c, top], from, length, 2),
    band(cx, cz, [r0, low], [r0 + c, top], from, length, 2),
    band(cx, cz, [r1 - c, top], [r1, low], from, length, 2),
  ];
}

/** Blocco diritto con spigoli smussati, senza faccia di sotto (né fianchi, se è alto quanto lo smusso). */
export function block(w: number, d: number, bottom: number, top: number, c = 0.015): BufferGeometry {
  // Sul telefono lo smusso sparisce: restano la cima e i fianchi.
  if (isPhone()) c = 0;
  const ring = (dx: number, dz: number, y: number): Quad => [
    [-dx, y, dz],
    [dx, y, dz],
    [dx, y, -dz],
    [-dx, y, -dz],
  ];
  const base = ring(w / 2, d / 2, bottom);
  const edge = ring(w / 2, d / 2, top - c);
  const cap = ring(w / 2 - c, d / 2 - c, top);
  const quads: Quad[] = [cap];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (top - c - bottom > 1e-6) quads.push([base[i]!, base[j]!, edge[j]!, edge[i]!]);
    if (c > 0) quads.push([edge[i]!, edge[j]!, cap[j]!, cap[i]!]);
  }
  return faces(quads);
}

/** Vero se il punto cade su uno dei vialetti. */
function onPath(x: number, z: number, margin: number): boolean {
  const turn = Math.PI * 2;
  return PATHS.some(([cx, cz, r, from, length]) => {
    if (Math.abs(Math.hypot(x - cx, z - cz) - r) > PATH_HALF + margin) return false;
    return (((Math.atan2(cz - z, x - cx) - from) % turn) + turn) % turn <= length;
  });
}

/* ------------------------------------------------------------------- lastre */

/** Le lastre di piazza, viale, vialetti e la soglia scura davanti all'ingresso. */
function paving(world: Group, maps: Maps, court: boolean): void {
  /** Coordinate delle lastre prese dal mondo: i pezzi combaciano fra loro. */
  const flat = (
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    tone = '#ffffff',
    [left, width, long] = [0, PLAZA_M, PLAZA_M],
  ) => {
    const geometry = strip(w, d, x, y, z);
    const p = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - left!) / width!, -p.getZ(i) / long!);
    return tinted(geometry, tone);
  };
  const parts = [
    flat(37.4, 45, -1.5, Y.plaza, 1.5),
    flat(28, 3, 0, Y.plaza, -22.5),
    flat(13.4, 3, 0, Y.inlay, -16, '#a7a29c'),
  ];
  if (court) parts.push(flat(25.5, 7.6, 7, Y.inlay, -25.4, '#c9c3bd'));
  // Vialetti: le lastre seguono la curva.
  const steps = 32;
  const wide = (PATH_HALF * 2) / PLAZA_M;
  for (const [cx, cz, r, from, length] of PATHS) {
    const geometry = band(cx, cz, [r - PATH_HALF, Y.path], [r + PATH_HALF, Y.path], from, length, steps);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < steps; i++) {
      const a = (length * r * i) / steps / PLAZA_M;
      const b = (length * r * (i + 1)) / steps / PLAZA_M;
      [
        [a, 0],
        [a, wide],
        [b, wide],
        [a, 0],
        [b, wide],
        [b, 0],
      ].forEach(([u, v], k) => uv.setXY(i * 6 + k, u!, v!));
    }
    parts.push(tinted(geometry, '#fff1da'));
  }

  const [north, south] = AVENUE_Z;
  const avenueSlab = flat(AVENUE * 2, south - north, 0, Y.avenue, (north + south) / 2, '#ffffff', [
    -AVENUE,
    AVENUE * 2,
    AVENUE_M,
  ]);
  const plaza = new Mesh(merge(parts), pavingMaterial(maps.plaza, maps.wear));
  const avenue = new Mesh(avenueSlab, pavingMaterial(maps.avenue, maps.wear));
  plaza.receiveShadow = avenue.receiveShadow = true;
  world.add(plaza, avenue);
}

function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  if (out !== geometry) geometry.dispose();
  const { r, g, b } = new Color(color);
  const count = out.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  return out.setAttribute('color', new BufferAttribute(colors, 3));
}

/** Dà allo shader la posizione a terra (`vGround`) e la mappa dell'usura. */
function onGround(material: MeshStandardMaterial, wear: Texture, key: string, fragment: [string, string][]) {
  // Come proprietà del materiale, la libera anche `disposeTree`.
  Object.assign(material, { wearMap: wear });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wearMap = { value: wear };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;',
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec2 vGround;\nuniform sampler2D wearMap;',
    );
    for (const [chunk, code] of fragment)
      shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, code);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/**
 * Il canale alfa del disegno è la ruvidità. La mappa dell'usura, grande quanto la piazza, lucida dove si
 * passa, sporca dove ci si ferma e cambia il tono su larga scala: così la ripetizione non si vede.
 */
function pavingMaterial({ map, normal }: Surface, wear: Texture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map,
    normalMap: normal,
    normalScale: new Vector2(1.3, 1.3),
    vertexColors: true,
  });
  return onGround(material, wear, 'ground-paving', [
    [
      'color_fragment',
      /* glsl */ `#include <color_fragment>
      vec4 wear = texture2D(wearMap, (vGround + 32.0) / 64.0);
      float broad = texture2D(wearMap, vGround.yx / 27.0 + 0.31).b;
      diffuseColor.rgb *= 0.78 + 0.44 * mix(wear.b, broad, 0.45);
      diffuseColor.rgb *= 1.0 - 0.42 * wear.g;
      diffuseColor.rgb *= 1.0 - 0.08 * wear.r;`,
    ],
    [
      'roughnessmap_fragment',
      'float roughnessFactor = clamp(diffuseColor.a * mix(1.0, 0.4, wear.r) + 0.12 * wear.g, 0.22, 1.0);',
    ],
    [
      'emissivemap_fragment',
      /* glsl */ `#include <emissivemap_fragment>
      // Il riverbero delle linee LED sulla pietra accanto.
      float spill = exp(-abs(abs(vGround.x) - ${LED_X.toFixed(3)}) * 9.0)
        * step(${AVENUE_Z[0].toFixed(1)}, vGround.y) * step(vGround.y, ${AVENUE_Z[1].toFixed(1)});
      totalEmissiveRadiance += vec3(0.04, 0.5, 0.75) * spill * 0.3;`,
    ],
  ]);
}

/* -------------------------------------------------------------------- prati */

function lawn(world: Group, maps: Maps): void {
  const geometry = strip(260, 260, 0, Y.grass, 0);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (260 / GRASS_M), uv.getY(i) * (260 / GRASS_M));
  const material = new MeshStandardMaterial({
    map: maps.grass.map,
    normalMap: maps.grass.normal,
    roughness: 0.95,
  });
  const mesh = new Mesh(
    geometry,
    onGround(material, maps.wear, 'ground-lawn', [
      [
        'color_fragment',
        /* glsl */ `#include <color_fragment>
        float dry = texture2D(wearMap, vGround / 19.0).b;
        float wide = texture2D(wearMap, vGround.yx / 47.0 + 0.6).b;
        diffuseColor.rgb *= mix(vec3(0.72, 0.9, 0.8), vec3(1.4, 1.2, 0.72), smoothstep(0.3, 0.72, dry));
        diffuseColor.rgb *= 0.75 + 0.5 * wide;
        // Le strisce lasciate dal tosaerba.
        diffuseColor.rgb *= 1.0 + 0.07 * sign(sin(vGround.x * 2.6 + vGround.y * 0.5));`,
      ],
    ]),
  );
  mesh.receiveShadow = true;
  world.add(mesh);
}

/** Ciuffi d'erba: fitti lungo i cordoli, radi nel prato. */
function tufts(world: Group): void {
  const rand = random(41);
  const position: number[] = [];
  const color: number[] = [];
  const base = new Color('#3f5a24');
  const tip = new Color('#93ad4c');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rand();
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const lean = 0.02 + rand() * 0.045;
    position.push(dx * 0.015 - dz * 0.014, 0, dz * 0.015 + dx * 0.014);
    position.push(dx * 0.015 + dz * 0.014, 0, dz * 0.015 - dx * 0.014);
    position.push(dx * lean, 0.6 + rand() * 0.4, dz * lean);
    color.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  // Tutte le lame guardano in su: prendono la luce come il prato.
  const up = new Float32Array(position.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;',
    );
  };
  material.customProgramCacheKey = () => 'ground-tufts';

  const spots: [number, number][] = [];
  const add = (x: number, z: number) => {
    if (!onPath(x, z, 0.1)) spots.push([x, z]);
  };
  // Lungo i tre cordoli che si vedono.
  for (let i = 0; i < 160; i++) {
    add(17.36 + rand() ** 2 * 0.5, -21 + rand() * 45);
    add(-20.36 - rand() ** 2 * 0.5, -21 + rand() * 45);
    add(-20.2 + rand() * 37.4, 24.16 + rand() ** 2 * 0.5);
  }
  // A mazzetti nel prato.
  for (let i = 0; i < 90; i++) {
    const side = i % 3;
    const x = side === 0 ? 18 + rand() * 11 : side === 1 ? -21 - rand() * 9 : -22 + rand() * 40;
    const z = side === 2 ? 25 + rand() * 5 : -24 + rand() * 52;
    for (let k = 0; k < 4; k++) add(x + rand() * 0.5 - 0.25, z + rand() * 0.5 - 0.25);
  }
  // Sul telefono un ciuffo su tre, un poco più largo.
  const kept = onPhone(
    spots,
    spots.filter((_, i) => i % 3 === 0),
  );
  const mesh = new InstancedMesh(geometry, material, kept.length);
  const dummy = new Object3D();
  kept.forEach(([x, z], i) => {
    dummy.position.set(x, Y.grass, z);
    dummy.rotation.y = rand() * 6.3;
    const s = 0.7 + rand() * 0.7;
    dummy.scale.set(s * onPhone(1.3, 1.8), 0.075 * s, s * onPhone(1.3, 1.8));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.receiveShadow = true;
  world.add(mesh);
}

/* ------------------------------------------------------------- pietra e ferro */

/** Attorno a globo e fontana: due corsi di conci con le fughe scure. */
function stoneRings(piece: Piece): void {
  const rand = random(17);
  const tones = ['#b3a897', '#a89d8d', '#bdb2a0'];
  for (const [[x, z], inner, outer] of [
    [layout.globe, 3.1, 4.6],
    [layout.fountain, 3.3, 4.8],
  ] as const) {
    piece(band(x, z, [inner, Y.inlay], [outer, Y.inlay], 0, Math.PI * 2, 56), '#3f3a34', 'stone');
    const mid = outer - 0.45;
    for (const [r0, r1, length, border] of [
      [inner, mid - 0.012, 0.62, false],
      [mid, outer, 0.95, true],
    ] as const) {
      const count = Math.round((Math.PI * (r0 + r1)) / length);
      const step = (Math.PI * 2) / count;
      for (let i = 0; i < count; i++) {
        const tone = border ? '#857b6f' : tones[Math.floor(rand() * 3)]!;
        const from = i * step + (border ? step / 2 : 0);
        for (const part of arcStone(x, z, r0, r1, from, step - 0.012 / r0, Y.stone))
          piece(part, tone, 'stone');
      }
    }
  }
}

/** Cordoli di pietra fra lastricato e prato, interrotti dove passa un vialetto. */
function kerbs(piece: Piece): void {
  const rand = random(23);
  for (const [x0, z0, x1, z1] of [
    [17.27, -21, 17.27, 24],
    [-20.27, -21, -20.27, 24],
    [-20.34, 24.07, 17.34, 24.07],
    [-20.2, -21.07, -14, -21.07],
    [14, -21.07, 17.2, -21.07],
  ] as const) {
    const run = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.round(run / 1.1);
    const alongX = z0 === z1;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      if (onPath(x, z, 0.3)) continue;
      const long = run / count - 0.008;
      const stone = block(alongX ? long : 0.14, alongX ? 0.14 : long, Y.grass, 0.032 + rand() * 0.004);
      piece(stone.translate(x, 0, z), rand() > 0.5 ? '#cfc7b8' : '#c4bcae', 'concrete');
    }
  }
}

/** Lamine di corten che contengono i vialetti. */
function pathEdges(piece: Piece): void {
  for (const [cx, cz, r, from, length] of PATHS)
    for (const edge of [r - PATH_HALF - 0.02, r + PATH_HALF + 0.02]) {
      const [a, b] = [edge - 0.022, edge + 0.022];
      for (const part of [
        band(cx, cz, [a, Y.stone], [b, Y.stone], from, length, onPhone(24, 16)),
        band(cx, cz, [b, Y.stone], [b, Y.grass], from, length, onPhone(24, 16)),
        band(cx, cz, [a, Y.grass], [a, Y.stone], from, length, onPhone(24, 16)),
      ])
        piece(part, '#7a4a32', 'stone');
    }
}

/** Zona relax: pedana di tavole di legno in una cornice d'acciaio. */
function deck(piece: Piece): void {
  const rand = random(31);
  const [x, z] = layout.lounge.center;
  const [w, d] = layout.lounge.size;
  piece(strip(w, d, x, Y.inlay, z), '#2c241d', 'bark');
  const boards = 54;
  const tones = ['#b9824f', '#a97646', '#c49260'];
  for (let i = 0; i < boards; i++) {
    const bz = z - d / 2 + ((i + 0.5) * d) / boards;
    // Ogni fila ha la giunta in un punto diverso.
    const cut = w * (0.25 + rand() * 0.5);
    for (const [from, long] of [
      [0, cut],
      [cut, w - cut],
    ] as const) {
      // I fianchi stanno nelle fughe di pochi millimetri: non si disegnano.
      const board = block(long - 0.006, d / boards - 0.008, Y.stone - 0.004, Y.stone, 0.004);
      piece(board.translate(x - w / 2 + from + long / 2, 0, bz), tones[Math.floor(rand() * 3)]!, 'wood');
    }
  }
  for (const side of [-1, 1]) {
    piece(slab(w + 0.1, 0.03, 0.05, x, 0.012, z + side * (d / 2 + 0.025)), '#4a4d52', 'metal');
    piece(slab(0.05, 0.03, d, x + side * (w / 2 + 0.025), 0.012, z), '#4a4d52', 'metal');
  }
}

/** Canalina di scolo: fondo nero, due telai e la griglia a barrette. */
function drain(piece: Piece): void {
  const { z, from, to } = DRAIN;
  const long = to - from;
  const mid = (from + to) / 2;
  piece(strip(long, 0.22, mid, Y.iron, z), '#0c0b0a', 'paint');
  for (const side of [-1, 1])
    piece(slab(long, 0.022, 0.035, mid, Y.iron + 0.001, z + side * 0.125), '#a29a8e', 'metal');
  const count = Math.floor(long / onPhone(0.055, 0.11));
  for (let i = 0; i < count; i++) {
    // Ogni metro un elemento si stacca dal vicino.
    const tone = i % onPhone(18, 9) === 0 ? '#554e45' : '#a29a8e';
    piece(
      strip(onPhone(0.026, 0.05), 0.215, from + (i + 0.5) * (long / count), Y.iron + 0.008, z),
      tone,
      'metal',
    );
  }
}

/** Chiusino tondo in ghisa: telaio, coperchio, cerchi e bugne in rilievo. */
function manholeRound(piece: Piece, x: number, z: number, ground: number): void {
  const flat = (geometry: BufferGeometry, y: number) =>
    geometry.rotateX(-Math.PI / 2).translate(x, ground + y, z);
  piece(flat(new RingGeometry(0.35, 0.42, 32), 0.008), '#6c6258', 'paint');
  piece(flat(new RingGeometry(0.33, 0.35, 32), 0.004), '#111111', 'paint');
  piece(flat(new CircleGeometry(0.33, 32), 0.006), '#3b342d', 'paint');
  for (const r of [0.11, 0.285]) piece(flat(new RingGeometry(r, r + 0.022, 28), 0.01), '#6c6258', 'paint');
  for (const [r, count] of [
    [0.055, 6],
    [0.17, 14],
    [0.23, 20],
  ] as const)
    // Le bugne, alte un centimetro, sul telefono non si fanno.
    for (let i = 0; i < onPhone(count, 0); i++) {
      const a = (i / count) * Math.PI * 2;
      const stud = new ConeGeometry(0.022, 0.012, 4, 1, true);
      piece(stud.translate(x + Math.cos(a) * r, ground + 0.012, z + Math.sin(a) * r), '#81766a', 'paint');
    }
}

/** Pozzetto quadrato delle reti dati: lamiera bugnata a rombi e due asole. */
function manholeSquare(piece: Piece, x: number, z: number, ground: number): void {
  piece(slab(0.72, 0.012, 0.72, x, ground, z), '#6c6258', 'paint');
  piece(slab(0.62, 0.012, 0.62, x, ground + 0.002, z), '#111111', 'paint');
  piece(block(0.59, 0.59, ground, ground + 0.011, 0.004).translate(x, 0, z), '#40382f', 'paint');
  for (let i = -3; i <= 3; i++)
    for (let k = -3; k <= 3; k++) {
      if (Math.abs(i) === 3 && Math.abs(k) < 2) continue;
      if (isPhone() && (i + k) % 2) continue;
      const turn = (i + k) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
      const rib = strip(0.055, 0.012, 0, 0, 0)
        .rotateY(turn)
        .translate(x + i * 0.075, ground + 0.016, z + k * 0.075);
      piece(rib, '#81766a', 'paint');
    }
  for (const side of [-1, 1])
    piece(slab(0.035, 0.004, 0.1, x + side * 0.235, ground + 0.012, z), '#111111', 'paint');
}

/** Due linee LED da 3 cm incassate in un profilo di alluminio, a barre di 2 m. */
function ledLines(piece: Piece, led: BufferGeometry[]): void {
  const runs = [
    [AVENUE_Z[0], DRAIN.z - 0.16],
    [DRAIN.z + 0.16, AVENUE_Z[1]],
  ] as const;
  for (const x of [-LED_X, LED_X])
    for (const [from, to] of runs) {
      const count = Math.ceil((to - from) / 2);
      const long = (to - from) / count;
      for (let i = 0; i < count; i++) {
        const z = from + (i + 0.5) * long;
        for (const side of [-1, 1])
          piece(slab(0.028, Y.lip, long - 0.008, x + side * 0.031, Y.lip / 2, z), '#a9adb3', 'metal');
        piece(strip(0.036, long - 0.008, x, Y.stone - 0.006, z), '#2b4a57', 'paint');
        led.push(strip(0.03, long - 0.06, x, Y.stone, z));
      }
      // Tappi alle due estremità.
      for (const z of [from, to])
        piece(slab(0.095, Y.lip + 0.003, 0.03, x, Y.lip / 2, z), '#55595f', 'metal');
    }
}

/* ------------------------------------------------------------------ disegni */

const SIZE = 1024;
/** Metri coperti da un disegno: piazza, lunghezza del viale, prato. */
const PLAZA_M = 12;
const AVENUE_M = 10.6;
const GRASS_M = 3.2;

interface Surface {
  map: DataTexture;
  normal: DataTexture;
}
interface Maps {
  plaza: Surface;
  avenue: Surface;
  grass: Surface;
  wear: DataTexture;
}

let cache: Maps | null = null;

/** I disegni si calcolano una volta sola; tornando in piazza si ricaricano e basta. */
const textures = (): Maps =>
  (cache ??= { plaza: plazaSlabs(), avenue: avenueSlabs(), grass: grassBlades(), wear: wearMap() });

/** Dimezza un disegno mediando quattro punti alla volta. */
function halve(data: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array((w / 2) * (h / 2) * 4);
  for (let y = 0; y < h / 2; y++)
    for (let x = 0; x < w / 2; x++)
      for (let k = 0; k < 4; k++) {
        const from = (y * 2 * w + x * 2) * 4 + k;
        out[(y * (w / 2) + x) * 4 + k] =
          (data[from]! + data[from + 4]! + data[from + w * 4]! + data[from + w * 4 + 4]! + 2) >> 2;
      }
  return out;
}

function texture(data: Uint8Array, w: number, h: number, color = false): DataTexture {
  // Sul telefono i disegni del terreno vanno in memoria grafica a metà lato, un quarto del peso.
  if (isPhone()) [data, w, h] = [halve(data, w, h), w / 2, h / 2];
  const out = new DataTexture(data, w, h);
  out.wrapS = out.wrapT = RepeatWrapping;
  out.magFilter = LinearFilter;
  out.minFilter = LinearMipmapLinearFilter;
  out.generateMipmaps = true;
  out.anisotropy = onPhone(8, 4);
  if (color) out.colorSpace = SRGBColorSpace;
  out.needsUpdate = true;
  return out;
}

/** Rumore morbido che si ripete senza cuciture: `u` e `v` vanno da 0 a 1. */
function noise(seed: number, cells: number): (u: number, v: number) => number {
  const rand = random(seed);
  const grid = Float32Array.from({ length: cells * cells }, rand);
  const get = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
  return (u, v) => {
    const x = (u - Math.floor(u)) * cells;
    const y = (v - Math.floor(v)) * cells;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const fx = (x - i) ** 2 * (3 - 2 * (x - i));
    const fy = (y - j) ** 2 * (3 - 2 * (y - j));
    const a = get(i, j) + (get(i + 1, j) - get(i, j)) * fx;
    const b = get(i, j + 1) + (get(i + 1, j + 1) - get(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const hash = (a: number, b: number, c: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Normali dal rilievo (in metri), più l'inclinazione di ogni singola lastra. */
function normals(height: Float32Array, tilt: Float32Array | null, w: number, h: number, step: number) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = height[y * w + ((x + 1) % w)]! - height[y * w + ((x + w - 1) % w)]!;
      const dy = height[((y + 1) % h) * w + x]! - height[((y + h - 1) % h) * w + x]!;
      const nx = -dx / (2 * step) + (tilt ? tilt[i * 2]! : 0);
      const ny = -dy / (2 * step) + (tilt ? tilt[i * 2 + 1]! : 0);
      const k = 127.5 / Math.hypot(nx, ny, 1);
      data[i * 4] = 127.5 + nx * k;
      data[i * 4 + 1] = 127.5 + ny * k;
      data[i * 4 + 2] = 127.5 + k;
      data[i * 4 + 3] = 255;
    }
  return texture(data, w, h);
}

interface Cell {
  /** Metri dal bordo della lastra. */
  edge: number;
  id: number;
  row: number;
  color: readonly [number, number, number];
  rough: number;
}

/** Disegna un lastricato: colore con la ruvidità nell'alfa, e rilievo di fughe e smussi. */
function laid(w: number, h: number, metres: number, cell: (x: number, y: number) => Cell): Surface {
  const scale = w / metres;
  const data = new Uint8Array(w * h * 4);
  const height = new Float32Array(w * h);
  const tilt = new Float32Array(w * h * 2);
  const cloud = noise(5, 24);
  const mottle = noise(9, 96);
  const grain = noise(13, 384);
  const rand = random(19);
  const joint = [66, 60, 52];
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const i = py * w + px;
      const [u, v] = [px / w, py / h];
      const c = cell((px + 0.5) / scale, (py + 0.5) / scale);
      const g = grain(u, v);
      const m = mottle(u, v);
      // Bordi un po' sbrecciati.
      const edge = c.edge - (g - 0.5) * 0.006;
      const gap = clamp((0.0085 - edge) * scale + 0.5);
      const shade =
        (1 + (hash(c.id, c.row, 1) - 0.5) * 0.09) *
        (1 + (cloud(u, v) - 0.5) * 0.16 + (m - 0.5) * 0.14 + (g - 0.5) * 0.12);
      const speck = rand();
      const fleck = speck > 0.975 ? 1.16 : speck < 0.03 ? 0.8 : 1;
      for (let k = 0; k < 3; k++)
        data[i * 4 + k] = Math.min(255, c.color[k]! * shade * fleck * (1 - gap) + joint[k]! * gap);
      data[i * 4 + 3] = 255 * clamp(c.rough + (m - 0.5) * 0.3 + gap * 0.3);
      const bevel = clamp((edge - 0.006) / 0.022);
      height[i] = bevel * 0.006 + (g - 0.5) * 0.0012 + (m - 0.5) * 0.002;
      tilt[i * 2] = (hash(c.id, c.row, 2) - 0.5) * 0.05 * (1 - gap);
      tilt[i * 2 + 1] = (hash(c.id, c.row, 3) - 0.5) * 0.05 * (1 - gap);
    }
  return { map: texture(data, w, h, true), normal: normals(height, tilt, w, h, 1 / scale) };
}

/** Piazza: lastre da 60 × 40 cm a giunti sfalsati, tre toni vicini. */
function plazaSlabs(): Surface {
  const tones = [
    [180, 169, 151],
    [166, 157, 142],
    [191, 180, 161],
  ] as const;
  return laid(SIZE, SIZE, PLAZA_M, (x, y) => {
    const row = Math.floor(y / 0.4);
    const shifted = x + (row % 2) * 0.3;
    const column = Math.floor(shifted / 0.6);
    const id = column % Math.round(PLAZA_M / 0.6);
    const [fx, fy] = [shifted - column * 0.6, y - row * 0.4];
    return {
      edge: Math.min(fx, 0.6 - fx, fy, 0.4 - fy),
      id,
      row,
      color: tones[Math.floor(hash(id, row, 0) * 3)]!,
      rough: 0.84,
    };
  });
}

/**
 * Viale: lastre di granito chiaro da 60 × 40 cm, una correre di cubetti lungo i bordi e ogni 5,3 m
 * una fascia di pietra liscia.
 */
function avenueSlabs(): Surface {
  const tones = [
    [174, 166, 153],
    [160, 153, 142],
    [187, 178, 163],
  ] as const;
  const width = AVENUE * 2;
  const every = AVENUE_M / 2;
  const sett = AVENUE_M / 80;
  return laid(SIZE / 2, SIZE, width, (x, y) => {
    const along = y % every;
    const side = Math.min(x, width - x);
    if (side < 0.22) {
      const row = Math.floor(y / sett);
      const f = y - row * sett;
      return {
        edge: Math.min(side, 0.22 - side, f, sett - f),
        id: x < 1 ? 91 : 92,
        row,
        color: [98, 93, 87],
        rough: 0.86,
      };
    }
    if (along < 0.3) {
      const column = Math.floor((x - 0.22) / 0.8);
      const fx = x - 0.22 - column * 0.8;
      return {
        edge: Math.min(fx, 0.8 - fx, along, 0.3 - along, side - 0.22),
        id: column + 40,
        row: Math.floor(y / every),
        color: [92, 90, 90],
        rough: 0.55,
      };
    }
    const rows = Math.round((every - 0.3) / 0.4);
    const tall = (every - 0.3) / rows;
    const row = Math.floor((along - 0.3) / tall);
    const all = row + Math.floor(y / every) * rows;
    const shifted = x + (all % 2) * 0.3;
    const column = Math.floor(shifted / 0.6);
    const [fx, fy] = [shifted - column * 0.6, along - 0.3 - row * tall];
    return {
      edge: Math.min(fx, 0.6 - fx, fy, tall - fy, side - 0.22),
      id: column,
      row: all,
      color: tones[Math.floor(hash(column, all, 0) * 3)]!,
      rough: 0.8,
    };
  });
}

/** Prato: zolle, fili d'erba, qualche trifoglio e fili secchi. */
function grassBlades(): Surface {
  const size = SIZE / 2;
  const data = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const clump = noise(3, 14);
  const fine = noise(4, 64);
  const dot = (x: number, y: number, rgb: readonly number[], h: number) => {
    const i = ((y + size) % size) * size + ((x + size) % size);
    data.set([rgb[0]!, rgb[1]!, rgb[2]!, 255], i * 4);
    height[i] = h;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = 0.55 + clump(x / size, y / size) * 0.6 + fine(x / size, y / size) * 0.3;
      dot(x, y, [66 * t, 90 * t, 38 * t], 0);
    }
  const rand = random(57);
  const blades = [
    [82, 112, 44],
    [103, 133, 52],
    [124, 148, 62],
    [66, 96, 40],
    [152, 144, 84],
  ] as const;
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * Math.PI * 2;
    const long = 5 + rand() * 9;
    const pick = rand() > 0.96 ? 4 : Math.floor(rand() * 4);
    for (let k = 0; k < long; k++) {
      const t = 0.75 + (k / long) * 0.45;
      const rgb = blades[pick]!.map((c) => Math.min(255, c * t));
      dot(Math.round(x + Math.cos(a) * k), Math.round(y + Math.sin(a) * k), rgb, (k / long) * 0.014);
    }
  }
  for (let i = 0; i < 130; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    for (const [dx, dy] of [
      [-2, 0],
      [2, 0],
      [0, 2],
    ] as const)
      for (let ox = -1; ox <= 1; ox++)
        for (let oy = -1; oy <= 1; oy++) dot(x + dx + ox, y + dy + oy, [92, 138, 60], 0.016);
  }
  return {
    map: texture(data, size, size, true),
    normal: normals(height, null, size, size, GRASS_M / size),
  };
}

/**
 * Usura su 64 × 64 m attorno al centro. Rosso: lucido dove si cammina. Verde: sporco e macchie.
 * Blu: variazione di tono larga, che si ripete senza cuciture.
 */
function wearMap(): DataTexture {
  const size = SIZE / 2;
  const data = new Uint8Array(size * size * 4);
  const wide = noise(61, 16);
  const mid = noise(62, 48);
  const small = noise(63, 160);

  // Percorsi: da dove, a dove, mezza larghezza e intensità.
  const walks: [number, number, number, number, number, number][] = [
    [-0.4, 24, -0.4, -18, 0.8, 0.9],
    [0.7, 24, 0.7, -18, 0.6, 0.7],
    [0, -17.5, 0, -19.5, 1.8, 1],
    [0, -2, -4.6, -5, 0.8, 0.8],
    [0, 4, 5.4, 2.4, 0.8, 0.8],
    [0, 12, -9, 9.5, 0.9, 0.85],
    [1, -16, 14, -13, 1, 0.6],
    [-1, -16, -13, -12, 1, 0.6],
  ];
  // Dove ci si ferma o si accumula: centro e raggio.
  const [lx, lz] = layout.lounge.center;
  const stains: [number, number, number][] = [
    ...layout.benches.map(([x, z]): [number, number, number] => [x, z, 1.6]),
    ...layout.planters.map(([x, z, w]): [number, number, number] => [x, z, w * 0.55]),
    ...layout.tables.map(([x, z]): [number, number, number] => [lx + x, lz + z, 1.3]),
    ...layout.posts.map(([x, z]): [number, number, number] => [x, z, 0.7]),
  ];
  const rand = random(67);
  for (let i = 0; i < 120; i++) stains.push([rand() * 36 - 19, rand() * 44 - 20, 0.08 + rand() * 0.35]);
  const grime = new Float32Array(size * size);
  const pixel = (metres: number) => Math.min(size - 1, Math.max(0, Math.floor(((metres + 32) / 64) * size)));
  for (const [sx, sz, r] of stains)
    for (let py = pixel(sz - r * 1.5); py <= pixel(sz + r * 1.5); py++)
      for (let px = pixel(sx - r * 1.5); px <= pixel(sx + r * 1.5); px++) {
        const far = Math.hypot((px / size) * 64 - 32 - sx, (py / size) * 64 - 32 - sz) / r;
        const fine = small(px / size, py / size);
        const mark = far < 1.5 ? clamp(1.4 - far - fine * 0.7) * (r < 0.5 ? 1 : 0.8) : 0;
        grime[py * size + px] = Math.max(grime[py * size + px]!, mark);
      }

  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const [u, v] = [px / size, py / size];
      const x = u * 64 - 32;
      const z = v * 64 - 32;
      const patchy = mid(u, v);
      const fine = small(u, v);
      let polish = 0;
      for (const [x0, z0, x1, z1, half, force] of walks) {
        const [dx, dz] = [x1 - x0, z1 - z0];
        const t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz));
        const far = Math.hypot(x - x0 - dx * t, z - z0 - dz * t) / half;
        if (far < 2) polish = Math.max(polish, Math.exp(-far * far) * force);
      }
      // L'anello attorno alla fontana, dove si sosta a guardare.
      const around = Math.hypot(x - layout.fountain[0], z - layout.fountain[1]);
      polish = Math.max(polish, Math.exp(-(((around - 4.1) / 0.7) ** 2)) * 0.6);
      let dirt = grime[py * size + px]!;
      // Polvere lungo i bordi della piazza.
      const border = Math.min(x + 20.2, 17.2 - x, 24 - z);
      if (border > 0 && border < 1.6) dirt = Math.max(dirt, (1 - border / 1.6) * patchy);
      data.set(
        [
          255 * clamp(polish * (0.45 + patchy * 1.1)),
          255 * dirt,
          255 * clamp(wide(u, v) * 0.6 + patchy * 0.3 + fine * 0.1),
          255,
        ],
        (py * size + px) * 4,
      );
    }
  return texture(data, size, size);
}
