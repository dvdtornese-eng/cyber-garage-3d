// Superfici vere (CC0, Poly Haven) su geometrie colorate nei vertici: rilievo, lucentezza e venature
// arrivano da un solo foglio di texture, il colore resta quello dei vertici. Una mesh può mescolarle
// tutte e costare un solo disegno.
//
//   surfaced(geometry, 'wood')                                    prima di unire i pezzi
//   withSurfaces(new MeshStandardMaterial({ vertexColors: true }))   il materiale della mesh unita

import {
  BufferAttribute,
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import sheetUrl from '../assets/textures/superfici.webp?url';

const SIZE = 512;

/**
 * Nell'ordine del foglio. `tile`: metri coperti da una ripetizione. `detail`: contrasto del disegno.
 * `relief`: forza del rilievo. `rough`: moltiplica la ruvidità della foto. `metal`: 1 per il metallo nudo.
 */
const SURFACES = {
  paint: { tile: 1.4, detail: 0.5, relief: 0.5, rough: 0.75, metal: 0 },
  plaster: { tile: 2.6, detail: 1, relief: 1.4, rough: 1, metal: 0 },
  concrete: { tile: 3, detail: 0.65, relief: 1, rough: 0.95, metal: 0 },
  paving: { tile: 4.8, detail: 0.9, relief: 1.2, rough: 0.9, metal: 0 },
  stone: { tile: 1.6, detail: 0.8, relief: 1.2, rough: 1, metal: 0 },
  wood: { tile: 1.1, detail: 1.1, relief: 1.2, rough: 0.95, metal: 0 },
  metal: { tile: 0.8, detail: 0.8, relief: 0.8, rough: 0.8, metal: 0.9 },
  fabric: { tile: 0.45, detail: 1, relief: 1, rough: 1.05, metal: 0 },
  grass: { tile: 2.2, detail: 1, relief: 0.9, rough: 1.3, metal: 0 },
  bark: { tile: 1.2, detail: 0.9, relief: 1, rough: 1.15, metal: 0 },
  brick: { tile: 2.4, detail: 0.7, relief: 1.1, rough: 0.9, metal: 0 },
} as const;

export type SurfaceKind = keyof typeof SURFACES;
const KINDS = Object.keys(SURFACES) as SurfaceKind[];
/** Venature e spazzolatura seguono il lato lungo del pezzo. */
const GRAINED = new Set<SurfaceKind>(['wood', 'metal', 'bark']);

let pieces = 0;

/**
 * Prepara un pezzo non indicizzato: coordinate in metri faccia per faccia e superficie di ogni vertice.
 * Va chiamata prima di ruotare e spostare il pezzo, così «alto» e «lungo» sono i suoi.
 */
export function surfaced(geometry: BufferGeometry, kind: SurfaceKind): BufferGeometry {
  const position = geometry.getAttribute('position');
  const { tile } = SURFACES[kind];
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const extent = [max.x - min.x, max.y - min.y, max.z - min.z];
  const along = GRAINED.has(kind);
  // Ogni asse parte da un punto diverso: due tavole vicine non hanno le stesse venature.
  const shift = along ? (pieces++ * 0.618) % 1 : 0;
  const uv = new Float32Array(position.count * 2);
  const at = [0, 1, 2].map((i) => [position.getX(i), position.getY(i), position.getZ(i)]);
  for (let i = 0; i < position.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      at[k]![0] = position.getX(i + k);
      at[k]![1] = position.getY(i + k);
      at[k]![2] = position.getZ(i + k);
    }
    const [a, b, c] = at as [number[], number[], number[]];
    let face = 0;
    let widest = -1;
    for (let axis = 0; axis < 3; axis++) {
      const p = (axis + 1) % 3;
      const q = (axis + 2) % 3;
      const area = Math.abs((b[p]! - a[p]!) * (c[q]! - a[q]!) - (b[q]! - a[q]!) * (c[p]! - a[p]!));
      if (area > widest) [face, widest] = [axis, area];
    }
    let u = face === 0 ? 2 : 0;
    let v = face === 1 ? 2 : 1;
    if (along && extent[u]! > extent[v]!) [u, v] = [v, u];
    for (let k = 0; k < 3; k++) {
      uv[(i + k) * 2] = at[k]![u]! / tile + shift;
      uv[(i + k) * 2 + 1] = at[k]![v]! / tile + shift * 3;
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setAttribute(
    'surface',
    new BufferAttribute(new Float32Array(position.count).fill(KINDS.indexOf(kind)), 1),
  );
  return geometry;
}

const sheet: { value: DataArrayTexture | null } = { value: null };
let loading: Promise<void> | null = null;

/** Il foglio resta in memoria per tutto il gioco: lo usano tutte le aree. */
export const loadSurfaces = (): Promise<void> => (loading ??= load());

async function load(): Promise<void> {
  const image = new Image();
  image.src = sheetUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * 4;
  canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(SIZE * SIZE * 4 * KINDS.length);
  for (let layer = 0; layer < KINDS.length; layer++) {
    context.drawImage(image, 0, layer * SIZE, SIZE * 4, SIZE, 0, 0, SIZE * 4, SIZE);
    const source = context.getImageData(0, 0, SIZE * 4, SIZE).data;
    let to = layer * SIZE * SIZE * 4;
    // La prima riga dell'immagine è in alto, quella della texture in basso.
    for (let y = SIZE - 1; y >= 0; y--)
      for (let x = 0; x < SIZE; x++)
        for (let channel = 0; channel < 4; channel++)
          data[to++] = source[(y * SIZE * 4 + channel * SIZE + x) * 4]!;
  }
  const texture = new DataArrayTexture(data, SIZE, SIZE, KINDS.length);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  sheet.value = texture;
}

const vec4 = ({ detail, relief, rough, metal }: (typeof SURFACES)[SurfaceKind]) =>
  `vec4(${[detail, relief, rough, metal].map((n) => n.toFixed(3)).join()})`;

const DECLARE = /* glsl */ `
uniform highp sampler2DArray surfaceSheet;
varying vec2 vSurfaceUv;
flat varying int vSurface;
const vec4 SURFACE[${KINDS.length}] = vec4[](${KINDS.map((kind) => vec4(SURFACES[kind])).join()});
`;

/** Dà a un materiale le superfici dei pezzi preparati con `surfaced`. */
export function withSurfaces<T extends MeshStandardMaterial>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.surfaceSheet = sheet;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float surface;\nvarying vec2 vSurfaceUv;\nflat varying int vSurface;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSurfaceUv = uv;\nvSurface = int(surface + 0.5);',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECLARE}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec4 surfaceTexel = texture(surfaceSheet, vec3(vSurfaceUv, float(vSurface)));
        vec4 surfaceLook = SURFACE[vSurface];
        // Lo stesso disegno, molto più largo: rompe la ripetizione sulle superfici grandi.
        float surfaceWide = texture(surfaceSheet, vec3(vSurfaceUv * 0.13, 2.0)).r * 2.0;
        float surfaceTone = surfaceTexel.r * surfaceTexel.r * 4.0;
        surfaceTone = pow(surfaceTone, surfaceLook.x) * mix(1.0, surfaceWide * surfaceWide, 0.35);
        // Il chiaro tende al freddo e lo scuro al caldo, come nella luce vera.
        diffuseColor.rgb *= pow(vec3(surfaceTone), vec3(0.94, 1.0, 1.08));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * surfaceTexel.g * surfaceLook.z, 0.06, 1.0);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, surfaceLook.w);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 tilt = (surfaceTexel.ba * 2.0 - 1.0) * surfaceLook.y;
          vec3 q0 = dFdx(vViewPosition), q1 = dFdy(vViewPosition);
          vec2 st0 = dFdx(vSurfaceUv), st1 = dFdy(vSurfaceUv);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float size = max(dot(T, T), dot(B, B));
          // vViewPosition va verso la camera: il verso di T e B si inverte.
          if (size > 0.0) normal = normalize(normal - (T * tilt.x + B * tilt.y) * inversesqrt(size));
        }`,
      );
  };
  material.customProgramCacheKey = () => 'surfaces';
  return material;
}
